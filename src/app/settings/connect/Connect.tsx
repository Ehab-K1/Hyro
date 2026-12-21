'use client';
import { useEffect, useState } from 'react';

type C = { id: string; service: string; portal: string | null; domain: string; account_email: string | null; auth_method: string; status: string; created_at: string };
const SERVICES = [['workday', 'Workday'], ['icims', 'iCIMS'], ['taleo', 'Oracle Taleo'], ['successfactors', 'SAP SuccessFactors'], ['greenhouse', 'Greenhouse'], ['lever', 'Lever'], ['other', 'Other']];

export default function Connect({ policy }: { policy: string }) {
  const [list, setList] = useState<C[]>([]); const [err, setErr] = useState('');
  const [f, setF] = useState({ service: 'workday', portal: '', domain: '', accountEmail: '', method: 'password_manager' });
  const load = () => fetch('/api/connections', { credentials: 'same-origin' }).then((r) => r.json()).then((d) => setList(d.connections ?? []));
  useEffect(() => { load(); }, []);
  async function add() {
    setErr('');
    const r = await fetch('/api/connections', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({})); if (!r.ok) { setErr(d.error || 'Could not save'); return; }
    setF({ ...f, portal: '', domain: '', accountEmail: '' }); load();
  }
  return (
    <div className="box wide">
      <h1>Connected portals</h1>
      <p className="lede">Keep track of employer accounts and see where you’ll need to sign in.</p>
      <div className="note"><b>Hyro never stores your passwords.</b> When a portal needs a sign-in, you sign in yourself (ideally with your password manager). Hyro doesn’t solve CAPTCHAs, skip verification or create accounts without asking. Your current account-creation setting: <b>{policy === 'ask' ? 'ask me each time' : policy}</b>.</div>
      {err && <p className="err">{err}</p>}
      {list.length ? list.map((c) => <div className="strip" key={c.id}><div className="t"><b>{c.portal || c.domain}</b><span>{c.service} · {c.domain}{c.account_email ? ' · ' + c.account_email : ''} · sign-in: {c.auth_method.replace('_', ' ')}</span></div><button className="btn sm ghost" onClick={async () => { await fetch('/api/connections?id=' + c.id, { method: 'DELETE', credentials: 'same-origin' }); load(); }}>Remove</button></div>) : <p className="muted">No portals yet.</p>}
      <h3 style={{ marginTop: 22 }}>Add a portal you already use</h3>
      <div className="two">
        <div className="field"><div className="lab">Platform</div><select aria-label="Platform" className="inp" value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}>{SERVICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div className="field"><div className="lab">Employer</div><input aria-label="Employer" className="inp" value={f.portal} onChange={(e) => setF({ ...f, portal: e.target.value })} /></div>
      </div>
      <div className="two">
        <div className="field"><div className="lab">Portal address</div><input aria-label="Portal address" className="inp" value={f.domain} onChange={(e) => setF({ ...f, domain: e.target.value })} placeholder="company.wd3.myworkdayjobs.com" /></div>
        <div className="field"><div className="lab">Account email (optional)</div><input aria-label="Account email (optional)" className="inp" value={f.accountEmail} onChange={(e) => setF({ ...f, accountEmail: e.target.value })} /></div>
      </div>
      <div className="field"><div className="lab">How you sign in</div><div className="chips">{[['password_manager', 'Password manager'], ['user_assisted', 'I type it myself'], ['oauth', 'Google / LinkedIn sign-in']].map(([k, l]) => <button key={k} className="chip" aria-pressed={f.method === k} onClick={() => setF({ ...f, method: k })}>{l}</button>)}</div></div>
      <button className="btn pri" onClick={add}>Add</button>
      <p className="fine"><a href="/app">← Back to Hyro</a></p>
    </div>
  );
}
