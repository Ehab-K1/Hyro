'use client';
import { useEffect, useState } from 'react';

async function post(path: string, body: unknown) {
  const r = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong');
  return d;
}

export default function Security({ email, mfa, aal, factorId, reset, next }: { email: string; mfa: boolean; aal: string; factorId: string; reset: boolean; next: string }) {
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [enroll, setEnroll] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState(''); const [pw, setPw] = useState(''); const [del, setDel] = useState('');
  const [docs, setDocs] = useState<{ id: string; original_name: string; kind: string; status: string; created_at: string }[]>([]);
  useEffect(() => { fetch('/api/documents', { credentials: 'same-origin' }).then((r) => r.json()).then((d) => setDocs(d.documents ?? [])).catch(() => {}); }, []);
  const run = async (f: () => Promise<void>) => { setErr(''); setMsg(''); try { await f(); } catch (e) { setErr((e as Error).message); } };

  return (
    <div className="box wide">
      <h1>Security and account</h1>
      <p className="lede">{email}</p>
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="okmsg" role="status">{msg}</p>}
      {reset && <p className="okmsg">Choose a new password below.</p>}

      <h3>Authenticator app</h3>
      {mfa ? <>
        <p>On. Hyro asks for a code when you sign in and before sensitive actions (Autopilot, deleting your account, changing your password).</p>
        {aal !== 'aal2' && <div className="field"><div className="lab">Confirm it’s you</div><div style={{ display: 'flex', gap: 8 }}><input className="inp" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" aria-label="Code" /><button className="btn" onClick={() => run(async () => { await post('/auth/mfa/verify', { code, factorId }); if (next === 'autopilot') { location.href = '/app#home'; return; } location.reload(); })}>Confirm</button></div></div>}
        {aal === 'aal2' && <button className="btn ghost sm" onClick={() => run(async () => { if (!confirm('Turn off the authenticator? Your account will be protected by password only.')) return; await post('/auth/mfa/unenroll', { factorId }); location.reload(); })}>Turn off</button>}
      </> : enroll ? <>
        <p>Scan this with an authenticator app (1Password, Google Authenticator, Authy…), then type the 6-digit code.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={enroll.qr} alt="QR code for your authenticator app" width={180} height={180} style={{ background: '#fff', borderRadius: 12, padding: 8 }} />
        <p className="hint">Can’t scan? Enter this key: <code style={{ userSelect: 'all' }}>{enroll.secret}</code></p>
        <div style={{ display: 'flex', gap: 8 }}><input className="inp" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" aria-label="Code" /><button className="btn pri" onClick={() => run(async () => { await post('/auth/mfa/verify', { code, factorId: enroll.factorId }); location.reload(); })}>Turn on</button></div>
      </> : <>
        <p><b>Not set up.</b> Strongly recommended: it protects your documents even if your password leaks. Needed for Autopilot.</p>
        <button className="btn pri" onClick={() => run(async () => setEnroll(await post('/auth/mfa/enroll', {})))}>Set up an authenticator</button>
      </>}

      <h3 style={{ marginTop: 26 }}>Password</h3>
      <div style={{ display: 'flex', gap: 8 }}><input className="inp" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (12+ characters)" aria-label="New password" /><button className="btn" onClick={() => run(async () => { await post('/auth/password', { password: pw }); setPw(''); setMsg('Password changed.'); })}>Change</button></div>

      <h3 style={{ marginTop: 26 }}>Sessions</h3>
      <form method="post" action="/auth/signout?scope=global"><button className="btn">Sign out on every device</button></form>

      <h3 style={{ marginTop: 26 }}>Your documents</h3>
      {docs.length ? docs.map((d) => <div className="strip" key={d.id}><div className="t"><b>{d.original_name || d.kind}</b><span>{d.kind.replace('_', ' ')} · {d.status === 'text_extracted' ? 'text read · not malware-scanned' : d.status} · {new Date(d.created_at).toLocaleDateString()}</span></div><a className="btn sm ghost" href={`/api/documents/${d.id}`}>Download</a><button className="btn sm ghost" onClick={() => run(async () => { const r = await fetch(`/api/documents/${d.id}`, { method: 'DELETE', credentials: 'same-origin' }); if (!r.ok) throw new Error('Could not delete'); setDocs(docs.filter((x) => x.id !== d.id)); })}>Delete</button></div>) : <p className="muted">No uploaded documents.</p>}

      <h3 style={{ marginTop: 26 }}>Your data</h3>
      <a className="btn" href="/api/account/export">Download everything (JSON)</a>
      <div className="ob-card" style={{ marginTop: 16, borderColor: 'var(--bad)' }}>
        <b>Delete your account</b>
        <p className="small muted">Removes your profile, every application, contact and document, and your sign-in. This can’t be undone.</p>
        <div style={{ display: 'flex', gap: 8 }}><input className="inp" value={del} onChange={(e) => setDel(e.target.value)} placeholder="Type DELETE MY ACCOUNT" aria-label="Confirmation" /><button className="btn" disabled={del !== 'DELETE MY ACCOUNT'} onClick={() => run(async () => { await post('/api/account/delete', { confirm: del }); location.href = '/login?signedout=1'; })}>Delete</button></div>
      </div>
      <p className="fine"><a href="/app">← Back to Hyro</a></p>
    </div>
  );
}
