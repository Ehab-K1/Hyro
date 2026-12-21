'use client';
import { cloneElement, isValidElement, useState } from 'react';

type Exp = { kind: string; title: string; organization: string; location: string; dates: string; description: string; facts: string };
type Metric = { value: string; label: string; context: string };
type Edu = { credential: string; institution: string; location: string; status: 'completed' | 'in_progress' | 'incomplete'; expected: string; detail: string };
type Form = {
  fullName: string; displayName: string; headline: string; contact: string; city: string; region: string; country: string; currency: string;
  careerStage: string; industries: string; experiences: Exp[]; metrics: Metric[]; education: Edu[]; skills: string; certifications: string; projects: string; notOnRecord: string; voice: string;
  targets: string; excluded: string; floor: string; target: string; minBase: string; commission: string; modes: string[]; locations: string; commute: string; types: string[]; start: string;
  auth: '' | 'yes' | 'no'; sponsor: '' | 'yes' | 'no'; eeo: 'decline' | 'ask'; exp: 'focus' | 'standard' | 'advanced'; pages: '1' | '2'; mode: 'assisted' | 'manual';
  terms: boolean; privacy: boolean; ai: boolean;
};
const STAGES = [['student', 'Student'], ['new_grad', 'New graduate'], ['entry', 'Early career'], ['experienced', 'Experienced'], ['career_changer', 'Changing careers'], ['manager', 'Manager'], ['executive', 'Executive'], ['returning', 'Returning to work'], ['freelancer', 'Freelance / contract']];
const COUNTRY: Record<string, string> = { CA: 'Canada', US: 'the United States', GB: 'the United Kingdom', AU: 'Australia', IN: 'India', PK: 'Pakistan', AE: 'the UAE', DE: 'Germany', FR: 'France', IE: 'Ireland', NZ: 'New Zealand', SG: 'Singapore' };
const blank: Form = {
  fullName: '', displayName: '', headline: '', contact: '', city: '', region: '', country: 'CA', currency: 'CAD', careerStage: '', industries: '', experiences: [], metrics: [], education: [], skills: '', certifications: '', projects: '', notOnRecord: '', voice: '',
  targets: '', excluded: '', floor: '', target: '', minBase: '', commission: 'fine', modes: ['hybrid', 'remote'], locations: '', commute: '60', types: ['full-time'], start: '',
  auth: '', sponsor: '', eeo: 'decline', exp: 'standard', pages: '2', mode: 'assisted', terms: false, privacy: false, ai: false,
};
const lines = (s: string) => s.split('\n').map((x) => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const num = (s: string) => (s.trim() ? Math.max(0, Number(s.replace(/[^\d.]/g, ''))) || null : null);

async function call(path: string, body?: unknown, raw?: BodyInit) {
  const r = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: raw ? undefined : { 'content-type': 'application/json' }, body: raw ?? JSON.stringify(body ?? {}) });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = '/login?next=/onboarding'; throw new Error('Signed out'); }
  if (!r.ok) throw new Error(d.error || 'Something went wrong');
  return d;
}

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [f, setF] = useState<Form>(blank);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState('');
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (k: 'modes' | 'types', v: string) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));

  function fromDraft(d: Record<string, any>) {
    const contact = (d.contact ?? []).filter((c: any) => c?.text && c.kind !== 'location').map((c: any) => c.text).join('\n');
    setF((x) => ({
      ...x, fullName: d.name ?? '', displayName: d.firstName ?? '', headline: d.headline ?? '', contact,
      city: d.location?.city ?? '', region: d.location?.region ?? '', country: (d.location?.country || x.country || 'CA').toUpperCase().slice(0, 2),
      careerStage: d.careerStage ?? '', industries: (d.industries ?? []).join(', '),
      experiences: (d.experiences ?? []).slice(0, 15).map((e: any) => ({ kind: e.kind || 'employment', title: e.title || '', organization: e.organization || '', location: e.location || '', dates: e.dates || '', description: '', facts: (e.bullets ?? []).join('\n') })),
      metrics: (d.metrics ?? []).slice(0, 12).map((m: any) => ({ value: m.value || '', label: m.label || '', context: m.context || '' })),
      education: (d.education ?? []).slice(0, 6).map((e: any) => ({ credential: e.credential || '', institution: e.institution || '', location: e.location || '', status: ['completed', 'in_progress', 'incomplete'].includes(e.status) ? e.status : 'completed', expected: e.expected || '', detail: e.detail || '' })),
      skills: (d.skills ?? []).map((g: any) => `${g.category || 'Skills'}: ${(g.items ?? []).join(', ')}`).join('\n'),
      certifications: (d.certifications ?? []).map((c: any) => [c.name, c.issuer, c.dates].filter(Boolean).join(' | ')).join('\n'),
      projects: (d.projects ?? []).map((p: any) => [p.title, p.organization, p.dates, p.description].filter(Boolean).join(' | ')).join('\n'),
    }));
  }

  async function upload(file: File) {
    setErr(''); setBusy('Reading your resume…');
    try {
      const fd = new FormData(); fd.append('file', file); fd.append('kind', 'resume');
      const doc = await call('/api/documents', undefined, fd);
      if (doc.status !== 'text_extracted') throw new Error(doc.warning || 'Hyro couldn’t read that file. Try a .docx or paste the text.');
      setBusy('Pulling out your experience, numbers and skills…');
      const { draft } = await call('/api/onboarding/extract', { documentId: doc.id });
      fromDraft(draft); setStep(2);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  }
  async function fromText() {
    setErr(''); setBusy('Pulling out your experience, numbers and skills…');
    try { const { draft } = await call('/api/onboarding/extract', { text }); fromDraft(draft); setStep(2); } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  }
  async function importFile(file: File) {
    setErr(''); setBusy('Importing your backup into this account…');
    try { const data = JSON.parse(await file.text()); const r = await call('/api/import', data); if (r.profile) { location.href = '/app'; return; } setErr(`Imported ${r.jobs} jobs and ${r.contacts} contacts. Now add your resume so Hyro knows your experience.`); }
    catch (e) { setErr((e as Error).message || 'That is not a Hyro backup file'); } finally { setBusy(''); }
  }

  async function finish() {
    setErr('');
    if (!f.terms || !f.privacy || !f.ai) { setErr('Tick the three boxes to continue.'); return; }
    const auth: Record<string, { entitled: boolean | null; sponsorship: boolean | null }> = {};
    if (f.auth || f.sponsor) auth[f.country] = { entitled: f.auth ? f.auth === 'yes' : null, sponsorship: f.sponsor ? f.sponsor === 'yes' : null };
    const input = {
      profile: {
        displayName: f.displayName || f.fullName.split(' ')[0] || '', fullName: f.fullName, headline: f.headline,
        contact: lines(f.contact).map((t) => ({ text: t, link: /^https:\/\//.test(t) ? t : /linkedin\.com/i.test(t) ? 'https://' + t.replace(/^https?:\/\//, '') : /@/.test(t) ? 'mailto:' + t : undefined })),
        country: f.country, region: f.region, city: f.city, currency: f.currency, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Toronto', locale: navigator.language || 'en-CA',
        careerStage: f.careerStage || undefined, industries: list(f.industries), experienceMode: f.exp, voiceNotes: f.voice, documentRules: { resumePages: Number(f.pages) },
      },
      prefs: {
        roleFamilies: list(f.targets).slice(0, 8), targetRoles: [], excludedRoles: [], industries: list(f.industries), excludedEmployers: list(f.excluded),
        minTotalComp: num(f.floor), targetTotalComp: num(f.target), minBase: num(f.minBase), compCurrency: f.currency, compPeriod: 'year', commissionPreference: f.commission || null,
        workModes: f.modes, locations: list(f.locations).map((label) => ({ label })), maxCommuteMin: num(f.commute), employmentTypes: f.types, workAuthorization: auth,
        startAvailability: f.start, eeoPolicy: f.eeo, toolExperience: {}, languages: [], notes: '',
      },
      experiences: f.experiences.filter((e) => e.title && e.organization).map((e) => ({ ...e, facts: lines(e.facts) })),
      metrics: f.metrics.filter((m) => m.value && m.label).map((m) => ({ ...m, experience: null })),
      facts: [], notOnRecord: lines(f.notOnRecord), education: f.education.filter((e) => e.credential && e.institution),
      skills: lines(f.skills).map((l) => { const [c, ...r] = l.split(':'); return r.length ? { category: c.trim(), items: list(r.join(':')) } : { category: 'Skills', items: list(l) }; }),
      certifications: lines(f.certifications).map((l) => { const [name, issuer = '', dates = ''] = l.split('|').map((x) => x.trim()); return { name, issuer, dates, regulated: false }; }),
      projects: lines(f.projects).map((l) => { const [title, organization = '', dates = '', description = ''] = l.split('|').map((x) => x.trim()); return { title, organization, dates, description, bullets: [] }; }),
    };
    setBusy('Saving…');
    try { await call('/api/onboarding/complete', { input, accept: { terms: f.terms, privacy: f.privacy, ai: f.ai }, mode: f.mode }); location.href = '/app'; }
    catch (e) { setErr((e as Error).message); setBusy(''); }
  }

  const chip = (on: boolean, label: string, onClick: () => void) => <button type="button" className="chip" aria-pressed={on} onClick={onClick}>{label}</button>;
  const one = <K extends keyof Form>(k: K, opts: [Form[K], string][]) => <div className="chips">{opts.map(([v, l]) => <span key={String(v)}>{chip(f[k] === v, l, () => set(k, v))}</span>)}</div>;
  const field = (label: string, el: React.ReactNode, hint?: string) => <div className="field" role="group" aria-label={label}>
    <div className="lab">{label}</div>
    {hint && <p className="hint">{hint}</p>}
    {isValidElement<{ 'aria-label'?: string }>(el) && ['input', 'textarea', 'select'].includes(String(el.type))
      ? cloneElement(el, { 'aria-label': label }) : el}
  </div>;
  const inp = (k: keyof Form, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input className="inp" value={String(f[k] ?? '')} onChange={(e) => set(k, e.target.value as never)} {...props} />;
  const ta = (k: keyof Form, props: React.TextareaHTMLAttributes<HTMLTextAreaElement> = {}) => <textarea className="inp" value={String(f[k] ?? '')} onChange={(e) => set(k, e.target.value as never)} {...props} />;
  const updExp = (i: number, k: keyof Exp, v: string) => setF((x) => ({ ...x, experiences: x.experiences.map((e, j) => (j === i ? { ...e, [k]: v } : e)) }));
  const updEdu = (i: number, k: keyof Edu, v: string) => setF((x) => ({ ...x, education: x.education.map((e, j) => (j === i ? { ...e, [k]: v } : e)) as Edu[] }));
  const updMet = (i: number, k: keyof Metric, v: string) => setF((x) => ({ ...x, metrics: x.metrics.map((e, j) => (j === i ? { ...e, [k]: v } : e)) }));
  const cname = COUNTRY[f.country] ?? f.country;

  return (
    <div className="box wide">
      <div className="eyebrow" aria-live="polite">Set up Hyro · Step {step} of 4</div>
      <div className="ob-steps" aria-hidden="true">{[1, 2, 3, 4].map((n) => <i key={n} className={n <= step ? 'on' : ''} />)}</div>
      {err && <p className="err" role="alert">{err}</p>}
      {busy && <p className="okmsg" role="status">{busy}</p>}

      {step === 1 && <>
        <h1>Start with your resume</h1>
        <p className="lede">Upload once, then check the details. Nothing goes to employers during setup.</p>
        <label className="btn pri" style={{ display: 'inline-flex' }}>Upload resume (PDF or Word)<input type="file" className="visuallyHidden" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} disabled={!!busy} /></label>
        <p className="hint" style={{ marginTop: 10 }}>Stored privately in your account, never shared. Files are not malware-scanned yet, so Hyro only reads their text.</p>
        <div className="or">or</div>
        {paste ? <>{field('Paste your resume text', <textarea className="inp" style={{ minHeight: 200 }} value={text} onChange={(e) => setText(e.target.value)} />)}<button className="btn" onClick={fromText} disabled={!!busy || text.length < 200}>Read it</button></> : <button className="btn" onClick={() => setPaste(true)}>Paste text instead</button>}
        <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn ghost" onClick={() => { setF((x) => ({ ...x, experiences: [{ kind: 'employment', title: '', organization: '', location: '', dates: '', description: '', facts: '' }] })); setStep(2); }}>No resume yet: type it in</button>
          <label className="btn ghost">Import a Hyro backup<input type="file" className="visuallyHidden" accept="application/json,.json" onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} /></label>
        </div>
      </>}

      {step === 2 && <>
        <h1>Check what Hyro read</h1>
        <p className="lede">Hyro only ever uses what’s here. Fix anything wrong; delete anything you’d rather not claim.</p>
        <div className="two">{field('Full name (as on documents)', inp('fullName', { autoComplete: 'name' }))}{field('What should Hyro call you?', inp('displayName'))}</div>
        {field('Contact details for documents (one per line)', ta('contact', { rows: 3 }), 'Email, phone, LinkedIn. Shown only on your documents; after this setup step Hyro leaves them out of AI prompts.')}
        <div className="two">{field('City', inp('city'))}{field('Province / state', inp('region'))}</div>
        <div className="two">{field('Country', <select className="inp" value={f.country} onChange={(e) => set('country', e.target.value)}>{Object.entries(COUNTRY).map(([k, v]) => <option key={k} value={k}>{v.replace(/^the /, '')}</option>)}</select>)}{field('Where you are in your career', <select className="inp" value={f.careerStage} onChange={(e) => set('careerStage', e.target.value)}><option value="">Choose…</option>{STAGES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>)}</div>
        <h3 style={{ marginTop: 22 }}>Experience</h3>
        {f.experiences.map((e, i) => <div className="ob-card" key={i}>
          <div className="two">{field('Title', <input className="inp" value={e.title} onChange={(x) => updExp(i, 'title', x.target.value)} />)}{field('Organization', <input className="inp" value={e.organization} onChange={(x) => updExp(i, 'organization', x.target.value)} />)}</div>
          <div className="two">{field('Dates (exactly as you want them shown)', <input className="inp" value={e.dates} onChange={(x) => updExp(i, 'dates', x.target.value)} />)}{field('Location', <input className="inp" value={e.location} onChange={(x) => updExp(i, 'location', x.target.value)} />)}</div>
          {field('What you did and achieved (one fact per line)', <textarea className="inp" rows={5} value={e.facts} onChange={(x) => updExp(i, 'facts', x.target.value)} />)}
          <button className="btn sm ghost" onClick={() => setF((x) => ({ ...x, experiences: x.experiences.filter((_, j) => j !== i) }))}>Remove</button>
        </div>)}
        <button className="btn sm" onClick={() => setF((x) => ({ ...x, experiences: [...x.experiences, { kind: 'employment', title: '', organization: '', location: '', dates: '', description: '', facts: '' }] }))}>Add a role</button>
        <h3 style={{ marginTop: 22 }}>Numbers Hyro may quote</h3>
        <p className="hint">Only these figures ever appear in your documents.</p>
        {f.metrics.map((m, i) => <div className="row" key={i} style={{ display: 'flex', gap: 8, margin: '6px 0' }}><input className="inp" style={{ maxWidth: 120 }} value={m.value} placeholder="183%" onChange={(x) => updMet(i, 'value', x.target.value)} aria-label="Number" /><input className="inp" value={m.label} placeholder="of target" onChange={(x) => updMet(i, 'label', x.target.value)} aria-label="What it measures" /><button className="btn sm ghost" onClick={() => setF((x) => ({ ...x, metrics: x.metrics.filter((_, j) => j !== i) }))} aria-label="Remove">✕</button></div>)}
        <button className="btn sm" onClick={() => setF((x) => ({ ...x, metrics: [...x.metrics, { value: '', label: '', context: '' }] }))}>Add a number</button>
        <h3 style={{ marginTop: 22 }}>Education</h3>
        {f.education.map((e, i) => <div className="ob-card" key={i}>
          <div className="two">{field('Credential (exact wording)', <input className="inp" value={e.credential} onChange={(x) => updEdu(i, 'credential', x.target.value)} />)}{field('School', <input className="inp" value={e.institution} onChange={(x) => updEdu(i, 'institution', x.target.value)} />)}</div>
          {field('Status', <div className="chips">{(['completed', 'in_progress', 'incomplete'] as const).map((s) => <span key={s}>{chip(e.status === s, { completed: 'Completed', in_progress: 'In progress', incomplete: 'Not completed' }[s], () => updEdu(i, 'status', s))}</span>)}</div>, 'Hyro never presents study in progress as finished.')}
        </div>)}
        <button className="btn sm" onClick={() => setF((x) => ({ ...x, education: [...x.education, { credential: '', institution: '', location: '', status: 'completed', expected: '', detail: '' }] }))}>Add education</button>
        {field('Skills (one group per line, e.g. “Tools: Excel, HubSpot”)', ta('skills', { rows: 4 }))}
        {field('Licences and certifications (name | issuer | dates)', ta('certifications', { rows: 2 }), 'Hyro treats licences as unverified until you confirm them, and won’t claim one a job legally requires without your OK.')}
        {field('Projects (title | organization | dates | what it was)', ta('projects', { rows: 2 }))}
        {field('Things Hyro must never claim (optional)', ta('notOnRecord', { rows: 2, placeholder: 'e.g. Salesforce, French' }))}
        <div className="cta"><button className="btn pri" onClick={() => setStep(3)}>Looks right</button><button className="btn ghost" onClick={() => setStep(1)}>Back</button></div>
      </>}

      {step === 3 && <>
        <h1>Which roles fit?</h1>
        <p className="lede">Hyro hunts and scores jobs against this. Change it any time.</p>
        {field('Roles to target', ta('targets', { rows: 2, placeholder: 'e.g. Registered nurse, Clinical educator' }), 'Comma-separated. Any field, any level.')}
        {field('Industries you like (optional)', inp('industries'))}
        <div className="two">{field(`Lowest total pay you’d accept (${f.currency}/year)`, inp('floor', { inputMode: 'numeric', placeholder: 'e.g. 60000' }))}{field('Pay you’re aiming for', inp('target', { inputMode: 'numeric' }))}</div>
        <div className="two">{field('Currency', <select className="inp" value={f.currency} onChange={(e) => set('currency', e.target.value)}>{['CAD', 'USD', 'GBP', 'EUR', 'AUD', 'INR', 'PKR', 'AED', 'SGD', 'NZD'].map((c) => <option key={c}>{c}</option>)}</select>)}{field('Lowest guaranteed base (optional)', inp('minBase', { inputMode: 'numeric' }))}</div>
        {field('Work arrangements', <div className="chips">{[['onsite', 'On-site'], ['hybrid', 'Hybrid'], ['remote', 'Remote']].map(([k, l]) => <span key={k}>{chip(f.modes.includes(k), l, () => toggle('modes', k))}</span>)}</div>)}
        <div className="two">{field('Where (cities or regions)', inp('locations', { placeholder: f.city || 'e.g. Toronto, Remote in Canada' }))}{field('Longest commute (minutes)', inp('commute', { inputMode: 'numeric' }))}</div>
        {field('Employment type', <div className="chips">{['full-time', 'part-time', 'contract', 'internship'].map((k) => <span key={k}>{chip(f.types.includes(k), k[0].toUpperCase() + k.slice(1), () => toggle('types', k))}</span>)}</div>)}
        <div className="two">{field('When can you start?', inp('start', { placeholder: 'e.g. Immediately, 2 weeks' }))}{field('Employers to skip (optional)', inp('excluded'))}</div>
        <div className="cta"><button className="btn pri" onClick={() => setStep(4)}>Next</button><button className="btn ghost" onClick={() => setStep(2)}>Back</button></div>
      </>}

      {step === 4 && <>
        <h1>Confirm your preferences</h1>
        <p className="lede">Hyro never guesses them. Leave any unanswered and Hyro will ask when a form needs it.</p>
        {field(`Are you legally entitled to work in ${cname}?`, one('auth', [['yes', 'Yes'], ['no', 'No'], ['', 'Ask me each time']]))}
        {field('Will you need visa sponsorship?', one('sponsor', [['no', 'No'], ['yes', 'Yes'], ['', 'Ask me each time']]))}
        {field('Voluntary diversity questions on forms', one('eeo', [['decline', 'Answer “Prefer not to say”'], ['ask', 'Leave them for me']]))}
        {field('How should Hyro feel to use?', one('exp', [['focus', 'Focus: one thing at a time, fewer choices'], ['standard', 'Standard'], ['advanced', 'Advanced: everything visible']]))}
        {field('Resume length', one('pages', [['2', 'Up to two pages'], ['1', 'Strict one page']]))}
        {field('How hands-on do you want to be?', one('mode', [['assisted', 'Assisted: Hyro fills forms, you approve each Submit'], ['manual', 'Manual: Hyro prepares, you submit']]))}
        <div className="ob-card">
          <label style={{ display: 'flex', gap: 8 }}><input type="checkbox" checked={f.terms} onChange={(e) => set('terms', e.target.checked)} /> <span>I agree to the <a href="/legal/terms" target="_blank">terms</a>.</span></label>
          <label style={{ display: 'flex', gap: 8, marginTop: 6 }}><input type="checkbox" checked={f.privacy} onChange={(e) => set('privacy', e.target.checked)} /> <span>I’ve read the <a href="/legal/privacy" target="_blank">privacy notice</a>.</span></label>
          <label style={{ display: 'flex', gap: 8, marginTop: 6 }}><input type="checkbox" checked={f.ai} onChange={(e) => set('ai', e.target.checked)} /> <span>Hyro may send my profile and job postings to an AI model (Anthropic Claude, via Vercel) to write and score applications. <a href="/legal/ai" target="_blank">How</a></span></label>
        </div>
        <div className="cta"><button className="btn pri" onClick={finish} disabled={!!busy}>Save and start</button><button className="btn ghost" onClick={() => setStep(3)}>Back</button></div>
      </>}
    </div>
  );
}
