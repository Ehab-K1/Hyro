import { Brand } from '@/components/Brand';

const ERR: Record<string, string> = {
  signin: 'That email and password don’t match. Try again, or use a sign-in link.',
  invite: 'Hyro is invite-only for now. Ask for an invitation to create an account.',
  signup: 'Could not create the account. Check the email address and try again.',
  weak: 'Use a password of at least 12 characters.',
  link: 'That link has expired or was already used. Ask for a new one.',
};
const SENT: Record<string, string> = {
  link: 'If that address has a Hyro account, a sign-in link is on its way.',
  confirm: 'Check your email to confirm your address, then sign in.',
  reset: 'If that address has a Hyro account, a reset link is on its way.',
};

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const next = q.next && q.next.startsWith('/') && !q.next.startsWith('//') ? q.next : '/app';
  const signup = q.mode === 'signup';
  return (
    <main className="gate">
      <div className="box">
        <Brand />
        <h1>{signup ? 'Create your account' : 'Sign in'}</h1>
        <p className="lede">{signup ? 'Hyro is invite-only while it’s in private beta.' : 'Your job search, handled. You approve what matters.'}</p>
        {q.error && ERR[q.error] && <p className="err" role="alert">{ERR[q.error]}</p>}
        {q.sent && SENT[q.sent] && <p className="okmsg" role="status">{SENT[q.sent]}</p>}
        {q.signedout && <p className="okmsg" role="status">You’re signed out.</p>}
        {signup ? (
          <form method="post" action="/auth/signup">
            <label htmlFor="e">Email</label><input className="inp" id="e" name="email" type="email" autoComplete="email" required />
            <label htmlFor="p">Password</label><input className="inp" id="p" name="password" type="password" autoComplete="new-password" minLength={12} required />
            <button className="btn pri">Create account</button>
            <p className="fine">By creating an account you agree to the <a href="/legal/terms">terms</a> and <a href="/legal/privacy">privacy notice</a>. <a href="/login">I already have an account</a></p>
          </form>
        ) : (
          <>
            <form method="post" action="/auth/login">
              <input type="hidden" name="next" value={next} />
              <label htmlFor="e">Email</label><input className="inp" id="e" name="email" type="email" autoComplete="username" required />
              <label htmlFor="p">Password</label><input className="inp" id="p" name="password" type="password" autoComplete="current-password" required />
              <button className="btn pri">Sign in</button>
            </form>
            <div className="or">or</div>
            <form method="post" action="/auth/magic">
              <input type="hidden" name="next" value={next} />
              <label htmlFor="m">Email me a sign-in link</label>
              <div style={{ display: 'flex', gap: 8 }}><input className="inp" id="m" name="email" type="email" autoComplete="email" required /><button className="btn">Send</button></div>
            </form>
            <details style={{ marginTop: 16 }}><summary>Forgot your password?</summary>
              <form method="post" action="/auth/reset" style={{ marginTop: 10 }}>
                <div style={{ display: 'flex', gap: 8 }}><input className="inp" name="email" type="email" placeholder="you@example.com" aria-label="Email" required /><button className="btn">Reset</button></div>
              </form>
            </details>
            <p className="fine">New here and invited? <a href="/login?mode=signup">Create your account</a> · <a href="/legal/privacy">Privacy</a> · <a href="/legal/terms">Terms</a></p>
          </>
        )}
      </div>
    </main>
  );
}
