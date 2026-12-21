import { route, body, HttpError, rateLimit, UUID } from '@/lib/http';
import { documentText } from '@/lib/documents';
import { claudeJson } from '@/lib/ai/gateway';
import { SYSTEM_RECRUITER, resumeExtractPrompt } from '@/lib/ai/prompts';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const maxDuration = 120;

/** Reads the user's own resume into a draft profile. Nothing is saved until they review and confirm it. */
export const POST = route(async ({ user, req }) => {
  const b = await body<{ documentId?: string; text?: string }>(req, 120_000);
  await rateLimit(user.id, 'ui:extract', 10, 3600);
  let text = '';
  if (b.documentId && UUID.test(b.documentId)) text = (await documentText(user.id, b.documentId)) ?? '';
  else text = String(b.text ?? '');
  text = text.trim();
  if (text.length < 200) throw new HttpError(400, "Hyro couldn't read enough text. Try a .docx or paste the resume text.");
  // Consent to AI processing is recorded before the first AI call on the user's documents.
  await supabaseAdmin().from('consents').insert({ user_id: user.id, kind: 'ai_processing', version: '2026-12-21', granted: true, details: { purpose: 'resume_extraction' } } as never);
  const draft = await claudeJson<Record<string, unknown>>({ userId: user.id, purpose: 'extract_resume', system: SYSTEM_RECRUITER, messages: [{ role: 'user', content: resumeExtractPrompt(text) }], maxTokens: 7000, timeoutMs: 110_000 });
  return { draft };
});
