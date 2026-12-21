import { Brand } from '@/components/Brand';

export default async function Mfa({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const next = q.next && q.next.startsWith('/') && !q.next.startsWith('//') ? q.next : '/app';
  return (
    <main className="gate"><div className="box">
      <Brand />
      <h1>Enter your code</h1>
      <p className="lede">Open your authenticator app and type the 6-digit code for Hyro.</p>
      {q.error && <p className="err" role="alert">That code didn’t work. Use the newest one.</p>}
      <form method="post" action="/auth/mfa/verify">
        <input type="hidden" name="next" value={next} />
        <input className="inp" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus aria-label="6-digit code" style={{ fontSize: 22, letterSpacing: '.3em', textAlign: 'center' }} />
        <button className="btn pri">Continue</button>
      </form>
      <form method="post" action="/auth/signout" style={{ marginTop: 14 }}><button className="btn ghost sm">Use a different account</button></form>
    </div></main>
  );
}
