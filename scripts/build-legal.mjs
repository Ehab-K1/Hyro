// Turns docs/legal/*.md into src/legal/content.ts (the pages served at /legal/<name>).
import fs from 'node:fs';
import path from 'node:path';
const dir = path.resolve('docs/legal');
const out = {};
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.md')).sort()) {
  const md = fs.readFileSync(path.join(dir, f), 'utf8');
  out[f.replace(/\.md$/, '')] = { title: (md.match(/^# (.+)$/m) || [, f])[1], md };
}
fs.writeFileSync('src/legal/content.ts', '// Generated from docs/legal/*.md by scripts/build-legal.mjs. Edit the Markdown, then run `npm run legal`.\nexport const LEGAL: Record<string, { title: string; md: string }> = ' + JSON.stringify(out, null, 1) + ';\n');
console.log('legal pages:', Object.keys(out).join(', '));
