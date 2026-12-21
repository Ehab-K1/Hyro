import 'server-only';

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const env = {
  supabaseUrl: () => req('NEXT_PUBLIC_SUPABASE_URL'),
  supabaseAnon: () => req('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  serviceRole: () => req('SUPABASE_SERVICE_ROLE_KEY'),
  workerSecret: () => req('WORKER_SECRET'),
  appUrl: () => process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000'),
  modelDefault: () => process.env.AI_MODEL_DEFAULT || 'anthropic/claude-sonnet-5.5',
  modelFast: () => process.env.AI_MODEL_FAST || 'anthropic/claude-haiku-5.5',
  globalMonthlyCapUsd: () => Number(process.env.AI_GLOBAL_MONTHLY_CAP_USD || '10'),
};
