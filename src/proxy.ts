import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

// Runs before every page and API route:
//  1. issues a per-request CSP nonce (scripts only run if Next.js stamped them with it),
//  2. refreshes the Supabase session cookie (HTTP-only, rotated by Supabase),
//  3. sends signed-out visitors to /login for private pages.
const PUBLIC_PATHS = ['/login', '/auth', '/legal', '/offline', '/api/worker/tick', '/manifest.webmanifest'];

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  const supa = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const supaWs = supa.replace(/^https:/, 'wss:');
  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Inline style attributes are used by the interface; scripts stay nonce-locked.
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' blob: data:`,
    `font-src 'self'`,
    `connect-src 'self' ${supa} ${supaWs}`,
    `worker-src 'self'`,
    `manifest-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    `upgrade-insecure-requests`,
  ].join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(supa, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '', {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, { ...options, httpOnly: true, secure: true, sameSite: 'lax' }),
        );
      },
    },
  });
  // getUser() validates the token with Supabase Auth (getSession() alone would trust the cookie).
  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const isPublic = path === '/' ? false : PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + '/'));

  if (!data.user && !isPublic) {
    if (path.startsWith('/api/')) {
      return NextResponse.json({ error: 'Sign in required' }, { status: 401, headers: { 'Content-Security-Policy': csp } });
    }
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    if (path !== '/') url.searchParams.set('next', path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  // Signed in with a password but the authenticator code is still owed: only the code page is reachable.
  if (data.user && !isPublic) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
      if (path.startsWith('/api/')) return NextResponse.json({ error: 'Enter your authenticator code' }, { status: 401, headers: { 'Content-Security-Policy': csp } });
      const url = request.nextUrl.clone(); url.pathname = '/login/mfa'; url.search = ''; url.searchParams.set('next', path);
      return NextResponse.redirect(url);
    }
  }

  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons/|fonts/|sw.js|offline.html|app/runtime.js|app/people.js|app/glance.js|app/hyro-ui.js).*)'],
};
