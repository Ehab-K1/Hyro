import type { NextConfig } from 'next';

// Security headers for every response. The Content-Security-Policy itself is set per
// request in src/proxy.ts because it carries a fresh nonce.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ['unpdf', 'mammoth', '@vercel/sandbox'],
  // The browser-worker script is read from disk and copied into each sandbox.
  outputFileTracingIncludes: { '/api/**': ['./src/lib/automation/fill-script.mjs'] },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Authenticated API responses must never be cached by browsers or service workers.
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store, max-age=0' }] },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }, { key: 'Service-Worker-Allowed', value: '/' }] },
    ];
  },
};

export default config;
