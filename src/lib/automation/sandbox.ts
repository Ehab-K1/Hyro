import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';

export type FillInput = {
  url: string; allowedHosts: string[]; submit: boolean;
  firstName: string; lastName: string; email: string; phone: string; location: string;
  answers: Record<string, string | boolean>;
  files: { resume?: { name: string; data: Buffer }; letter?: { name: string; data: Buffer } };
};
export type FillResult = {
  ok: boolean; filled: string[]; missing: { label: string; sensitive?: boolean; attestation?: boolean }[];
  captcha: boolean; submitted: boolean; confirmation: string; finalUrl: string; screenshot: string; error: string;
};

const PKGS = ['playwright-core@1.66.1', '@sparticuz/chromium@158.0.1'];
const REGISTRY = ['registry.npmjs.org'];
// Never reachable from the browser worker, whatever the allowlist says.
const PRIVATE_SUBNETS = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '169.254.0.0/16', '127.0.0.0/8', '100.64.0.0/10', '0.0.0.0/8'];

/**
 * Runs one application form in a brand-new, single-use Vercel Sandbox (a Firecracker microVM).
 * Nothing is shared between users or runs: no browser profile, cookies or files survive `stop()`.
 * Network: first only the npm registry (to install the browser), then only the application's own hosts.
 */
export async function fillInSandbox(input: FillInput, signal?: AbortSignal): Promise<FillResult> {
  const { Sandbox } = await import('@vercel/sandbox');
  const sbx = await Sandbox.create({
    timeout: 8 * 60_000, resources: { vcpus: 2 },
    networkPolicy: { allow: REGISTRY, subnets: { deny: PRIVATE_SUBNETS } } as never,
  });
  try {
    const script = await fs.readFile(path.join(process.cwd(), 'src/lib/automation/fill-script.mjs'));
    await sbx.writeFiles([{ path: 'work/package.json', content: Buffer.from('{"type":"module"}') }, { path: 'work/fill.mjs', content: script }], { signal });
    const inst = await sbx.runCommand({ cmd: 'npm', args: ['install', '--no-audit', '--no-fund', ...PKGS], cwd: 'work', signal } as never);
    if ((inst as { exitCode: number }).exitCode !== 0) throw new Error('Browser install failed in the sandbox');

    // Lock the network down to the application's own site before any personal data enters the VM.
    await sbx.updateNetworkPolicy({ allow: input.allowedHosts, subnets: { deny: PRIVATE_SUBNETS } } as never);

    const writes: { path: string; content: Buffer }[] = [];
    const data: Record<string, unknown> = { ...input, files: undefined };
    if (input.files.resume) { writes.push({ path: `work/files/${safeName(input.files.resume.name)}`, content: input.files.resume.data }); data.resumePath = `files/${safeName(input.files.resume.name)}`; }
    if (input.files.letter) { writes.push({ path: `work/files/${safeName(input.files.letter.name)}`, content: input.files.letter.data }); data.letterPath = `files/${safeName(input.files.letter.name)}`; }
    writes.push({ path: 'work/data.json', content: Buffer.from(JSON.stringify(data)) });
    await sbx.writeFiles(writes, { signal });

    const run = await sbx.runCommand({ cmd: 'node', args: ['fill.mjs'], cwd: 'work', signal } as never) as unknown as { stdout: () => Promise<string> };
    return parseResult(await run.stdout());
  } finally {
    await sbx.stop().catch(() => {});
  }
}

export function parseResult(stdout: string): FillResult {
  const i = stdout.lastIndexOf('@@RESULT@@');
  if (i < 0) return { ok: false, filled: [], missing: [], captcha: false, submitted: false, confirmation: '', finalUrl: '', screenshot: '', error: 'No result from the browser worker' };
  return JSON.parse(stdout.slice(i + 10).trim().split('\n')[0]) as FillResult;
}

const safeName = (s: string) => s.replace(/[^\w.\- ]+/g, '').slice(0, 80) || 'file';
