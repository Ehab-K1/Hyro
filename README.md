# Hyro

A private, multi-user career agent: paste a job (or let it find them), and Hyro reads the posting, scores the fit, writes a tailored resume, cover letter, screening answers and outreach, fills supported application forms in a sealed cloud browser, and asks before anything is submitted.

**Status:** private beta, invite-only.

## Stack
- Next.js 16 (App Router, TypeScript) on Vercel, functions in Montréal (`yul1`)
- Supabase (Postgres + Auth + private Storage) in `ca-central-1`, Row Level Security on every table, MFA gate at the database layer
- AI through the Vercel AI Gateway (Anthropic Claude), with per-user and global monthly spend caps
- Form filling in single-use Vercel Sandbox microVMs (Playwright + Chromium), network locked to the employer's own site

## Layout
| Path | What |
| --- | --- |
| `supabase/migrations/` | Schema, RLS, storage buckets, MFA gate, hardening |
| `src/proxy.ts` | Session refresh, per-request CSP nonce, sign-in and MFA enforcement |
| `src/lib/` | Server logic: AI gateway, prompts, pipeline, queue, discovery, documents, importer, automation |
| `src/app/api/` | Authenticated API routes (every handler derives the user from the session) |
| `public/app/` | The interface, its data runtime and the network logic (`people.js`: who to reach, shared background, introductions, drafts) and `glance.js` (short versions of long pay, place and notes text). No prompts or personal data |
| `tests/` | `npm test` (unit) and `npm run test:db` (RLS isolation against a local Postgres) |
| `docs/` | Security model, operations, costs, and policy drafts |

## Develop
```bash
npm ci
cp .env.example .env.local   # fill in values; never commit real ones
npm run dev
npm test && npm run typecheck
```
Secrets live only in Vercel environment variables. Never commit credentials, tokens or personal documents.
