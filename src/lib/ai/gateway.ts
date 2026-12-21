import 'server-only';
import { getVercelOidcToken } from '@vercel/oidc';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { HttpError } from '@/lib/http';

// USD per token, from the Vercel AI Gateway catalogue (Dec 2026). Web search: $10 per 1,000.
const PRICES: Record<string, { in: number; out: number }> = {
  'anthropic/claude-sonnet-5.5': { in: 2e-6, out: 10e-6 },
  'anthropic/claude-haiku-5.5': { in: 0.1e-6, out: 0.5e-6 },
};
const SEARCH_USD = 0.01;

export type Block = { type: 'text'; text: string } | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } };
export type Msg = { role: 'user' | 'assistant'; content: string | Block[] };

/**
 * Cost routing: only the writing that ends up in front of an employer uses the stronger model.
 * Reading, scoring, research, search, extraction and prep use the fast model (about 20x cheaper).
 */
const STRONG = new Set(['write', 'revise']);
export const modelFor = (purpose: string) => (STRONG.has(purpose) ? env.modelDefault() : env.modelFast());

export class BudgetError extends HttpError { constructor(msg: string) { super(402, msg); } }

/** Refuses the call when the user's monthly AI budget or the app-wide cap is used up. */
export async function assertBudget(userId: string) {
  const admin = supabaseAdmin();
  const [{ data: spent }, { data: ent }] = await Promise.all([
    admin.rpc('ai_spend_this_month' as never, { p_user: userId } as never),
    admin.from('entitlements').select('monthly_ai_budget_usd').eq('user_id', userId).maybeSingle(),
  ]);
  const cap = Number((ent as { monthly_ai_budget_usd?: number } | null)?.monthly_ai_budget_usd ?? 3);
  if (Number(spent ?? 0) >= cap) throw new BudgetError(`You've used this month's AI budget ($${cap}). It resets on the 1st.`);
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const { data: all } = await admin.from('usage_records').select('cost_usd').gte('at', monthStart.toISOString()).gt('cost_usd', 0).limit(20000);
  const total = (all as { cost_usd: number }[] | null ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
  if (total >= env.globalMonthlyCapUsd()) throw new BudgetError('Hyro has reached its monthly AI spending cap. It resets on the 1st.');
}

/**
 * Where Claude calls go.
 * - ANTHROPIC_API_KEY set: straight to Anthropic, billed to that Console organization
 *   (for example the monthly API credit that Claude Max and Team plans include).
 * - Otherwise: the Vercel AI Gateway, authenticated with the deployment's OIDC token or AI_GATEWAY_API_KEY.
 */
export const provider = () => (process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'gateway');
const anthropicModel = (m: string) => m.replace(/^anthropic\//, '').replace(/(\d)\.(\d)/g, '$1-$2');

async function endpoint(): Promise<{ url: string; headers: Record<string, string>; model: (m: string) => string }> {
  if (process.env.ANTHROPIC_API_KEY) {
    return { url: 'https://api.anthropic.com/v1/messages', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY }, model: anthropicModel };
  }
  const token = process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken());
  return { url: 'https://ai-gateway.vercel.sh/v1/messages', headers: { authorization: `Bearer ${token}` }, model: (m) => m };
}

/**
 * One Claude call through the Vercel AI Gateway (Anthropic Messages API).
 * The prompt is always built on the server from the caller's own records; the browser
 * never supplies instructions. Usage and cost are recorded per user.
 */
export async function claude(opts: {
  userId: string; purpose: string; system: string; messages: Msg[];
  model?: string; maxTokens?: number; webSearch?: boolean; maxSearches?: number; timeoutMs?: number;
}) {
  await assertBudget(opts.userId);
  const model = opts.model ?? modelFor(opts.purpose);
  const ep = await endpoint();
  const body: Record<string, unknown> = {
    model: ep.model(model), max_tokens: opts.maxTokens ?? 4000, system: opts.system, messages: opts.messages,
  };
  if (opts.webSearch) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: opts.maxSearches ?? 1 }];
  const res = await fetch(ep.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', ...ep.headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 150_000),
  });
  if (res.status === 402) throw new BudgetError('Hyro has reached its monthly AI spending cap. It resets on the 1st.');
  if (res.status === 429) throw new HttpError(429, 'The AI service is busy. Hyro will retry shortly.');
  if (!res.ok) {
    // Keep the provider's own reason (it never contains our prompt or user data), so failures are diagnosable.
    let why = ''; try { const j = await res.json() as { error?: { message?: string; type?: string } }; why = [j.error?.type, j.error?.message].filter(Boolean).join(': '); } catch { /* no body */ }
    throw new Error(`AI provider ${provider()} answered ${res.status}${why ? ' (' + why.slice(0, 240) + ')' : ''}`);
  }
  const data = await res.json() as {
    content: { type: string; text?: string }[];
    usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; server_tool_use?: { web_search_requests?: number } };
  };
  const text = data.content.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
  const u = data.usage ?? {};
  const price = PRICES[model] ?? PRICES['anthropic/claude-sonnet-5.5'];
  const searches = u.server_tool_use?.web_search_requests ?? 0;
  const cost = (u.input_tokens ?? 0) * price.in + (u.output_tokens ?? 0) * price.out + searches * SEARCH_USD;
  await supabaseAdmin().from('usage_records').insert({
    user_id: opts.userId, kind: 'ai_call', model, input_tokens: u.input_tokens ?? 0, output_tokens: u.output_tokens ?? 0,
    cost_usd: Number(cost.toFixed(5)), meta: { purpose: opts.purpose, searches, provider: provider() },
  } as never);
  return { text, cost, searches };
}

/** Like claude(), but expects one JSON object back and parses it (one repair attempt). */
export async function claudeJson<T = Record<string, unknown>>(opts: Parameters<typeof claude>[0]): Promise<T> {
  const first = await claude(opts);
  const parsed = parseJson<T>(first.text);
  if (parsed) return parsed;
  const retry = await claude({
    ...opts, webSearch: false, purpose: opts.purpose + ':repair', model: env.modelFast(),
    messages: [{ role: 'user', content: 'Return only the valid JSON object contained in this text, with no other words:\n\n' + first.text.slice(0, 30000) }],
  });
  const again = parseJson<T>(retry.text);
  if (!again) throw new Error('AI returned unreadable output');
  return again;
}

export function parseJson<T>(text: string): T | null {
  const s = text.indexOf('{'); const e = text.lastIndexOf('}');
  if (s < 0 || e <= s) return null;
  try { return JSON.parse(text.slice(s, e + 1)) as T; } catch { return null; }
}
