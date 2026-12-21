import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => ({}) }));
import { provider } from '@/lib/ai/gateway';

describe('AI provider choice', () => {
  it('uses the Vercel AI Gateway unless an Anthropic key is configured', () => {
    delete process.env.ANTHROPIC_API_KEY; expect(provider()).toBe('gateway');
    process.env.ANTHROPIC_API_KEY = 'test-only'; expect(provider()).toBe('anthropic'); delete process.env.ANTHROPIC_API_KEY;
  });
});

import { modelFor } from '@/lib/ai/gateway';
describe('cost routing', () => {
  it('uses the strong model only for documents employers see', () => {
    expect(modelFor('write')).toBe('anthropic/claude-sonnet-5.5'); expect(modelFor('revise')).toBe('anthropic/claude-sonnet-5.5');
    for (const p of ['evaluate', 'research', 'discover', 'find_posting', 'extract_resume', 'prep', 'image']) expect(modelFor(p)).toBe('anthropic/claude-haiku-5.5');
  });
});
