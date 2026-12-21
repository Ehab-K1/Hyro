// Runs INSIDE an isolated Vercel Sandbox (or locally against a mock portal for tests).
// Input: data.json beside this file. Output: one JSON line on stdout.
// It never solves human checks, never ticks legal attestations it was not given an answer for,
// and only submits when data.submit is true and nothing required is missing.
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const data = JSON.parse(fs.readFileSync(new URL('./data.json', import.meta.url), 'utf8'));
const out = { ok: false, filled: [], missing: [], captcha: false, submitted: false, confirmation: '', finalUrl: '', screenshot: '', error: '' };
const norm = (s) => String(s || '').toLowerCase().replace(/\*/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const ATTEST = /(certif|attest|i agree|i acknowledge|consent|declare|authori[sz]e .* background|terms|privacy)/i;
const SENSITIVE = /(gender|race|ethnic|veteran|disabilit|sexual orientation|pronoun|criminal|convicted|citizenship|visa|sponsor|authori[sz]ed to work|legally (entitled|eligible)|security clearance|date of birth|social insurance|ssn|sin number)/i;

async function launch() {
  if (process.env.CHROME_PATH) return chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true, args: ['--no-sandbox'] });
  const sp = (await import('@sparticuz/chromium')).default;
  return chromium.launch({ executablePath: await sp.executablePath(), args: sp.args, headless: true });
}

const answerFor = (label) => {
  const n = norm(label);
  for (const [k, v] of Object.entries(data.answers || {})) if (norm(k) && (n === norm(k) || n.includes(norm(k)) || norm(k).includes(n))) return v;
  return undefined;
};

let browser;
try {
  browser = await launch();
  const ctx = await browser.newContext({ acceptDownloads: false, javaScriptEnabled: true, viewport: { width: 1280, height: 1600 } });
  // Hard stop for any request outside the allowed hosts (the sandbox network policy enforces this too).
  await ctx.route('**/*', (route) => {
    try { const h = new URL(route.request().url()).hostname; return data.allowedHosts.some((a) => h === a || h.endsWith('.' + a)) || h === 'localhost' || h === '127.0.0.1' ? route.continue() : route.abort(); }
    catch { return route.abort(); }
  });
  const page = await ctx.newPage();
  await page.goto(data.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const host = new URL(page.url()).hostname;
  if (!data.allowedHosts.some((a) => host === a || host.endsWith('.' + a)) && !['localhost', '127.0.0.1'].includes(host)) throw new Error('Redirected to an unexpected site: ' + host);

  // Some boards show the description first with an Apply button.
  const applyBtn = page.locator('a:has-text("Apply"), button:has-text("Apply for this job"), button:has-text("Apply")').first();
  if (await page.locator('form').count() === 0 && await applyBtn.count()) { await applyBtn.click().catch(() => {}); await page.waitForTimeout(1500); }

  out.captcha = (await page.locator('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], .g-recaptcha, .h-captcha, [data-sitekey], iframe[src*="challenges.cloudflare"]').count()) > 0;

  const std = { first_name: data.firstName, last_name: data.lastName, email: data.email, phone: data.phone, location: data.location };
  for (const [id, val] of Object.entries(std)) {
    if (!val) continue;
    const el = page.locator(`#${id}, input[name="${id}"], input[name="job_application[${id}]"]`).first();
    if (await el.count()) { await el.fill(String(val)); out.filled.push(id); }
  }
  const files = [['resume', data.resumePath], ['cover_letter', data.letterPath]];
  for (const [id, p] of files) {
    if (!p) continue;
    const el = page.locator(`input[type=file]#${id}, input[type=file][name*="${id}"], [data-field="${id}"] input[type=file]`).first();
    if (await el.count()) { await el.setInputFiles(p); out.filled.push(id); }
  }

  // Custom questions: every labelled control that is still empty.
  const labels = await page.locator('form label').all();
  for (const lab of labels) {
    const text = (await lab.innerText().catch(() => '')).trim();
    const forId = await lab.getAttribute('for');
    if (!text || ['first_name', 'last_name', 'email', 'phone', 'resume', 'cover_letter', 'location'].includes(forId || '')) continue;
    const ctl = forId ? page.locator(`[id="${forId.replace(/["\\]/g, '')}"]`).first() : lab.locator('input,select,textarea').first();
    if (!(await ctl.count())) continue;
    const required = /\*/.test(text) || (await ctl.getAttribute('required')) !== null || (await ctl.getAttribute('aria-required')) === 'true';
    const tag = (await ctl.evaluate((e) => e.tagName.toLowerCase())).toString();
    const type = (await ctl.getAttribute('type')) || '';
    if (type === 'file' || type === 'hidden') continue;
    const ans = answerFor(text);
    const isAttest = ATTEST.test(text) && (type === 'checkbox');
    if (ans === undefined || ans === null || ans === '') { if (required) out.missing.push({ label: text, sensitive: SENSITIVE.test(text), attestation: isAttest }); continue; }
    if (tag === 'select') { const ok = await ctl.selectOption({ label: String(ans) }).catch(() => null) || await ctl.selectOption(String(ans)).catch(() => null); if (ok) out.filled.push(text); else if (required) out.missing.push({ label: text, sensitive: SENSITIVE.test(text) }); }
    else if (type === 'checkbox') { if (ans === true || /^(yes|true|i agree)$/i.test(String(ans))) { await ctl.check(); out.filled.push(text); } }
    else if (type === 'radio') { const r = page.locator(`input[type=radio][name="${await ctl.getAttribute('name')}"][value="${String(ans)}"]`); if (await r.count()) { await r.check(); out.filled.push(text); } else if (required) out.missing.push({ label: text }); }
    else { await ctl.fill(String(ans)); out.filled.push(text); }
  }

  out.screenshot = (await page.screenshot({ fullPage: true, type: 'jpeg', quality: 60 })).toString('base64');

  if (data.submit) {
    if (out.captcha) throw new Error('HUMAN_CHECK');
    if (out.missing.length) throw new Error('MISSING_ANSWERS');
    const btn = page.locator('#submit_app, button[type=submit], input[type=submit]').first();
    await btn.click();
    await page.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const body = (await page.locator('body').innerText().catch(() => '')).slice(0, 2000);
    out.finalUrl = page.url();
    out.confirmation = body.replace(/\s+/g, ' ').slice(0, 600);
    out.submitted = /thank you for applying|application (has been )?(received|submitted)|we('ve| have) received your application|successfully submitted/i.test(body);
    out.screenshot = (await page.screenshot({ fullPage: false, type: 'jpeg', quality: 60 })).toString('base64');
  }
  out.ok = true;
} catch (e) {
  out.error = String(e?.message || e).slice(0, 300);
} finally {
  if (browser) await browser.close().catch(() => {});
  process.stdout.write('\n@@RESULT@@' + JSON.stringify(out) + '\n');
}
