import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => ({}) }));
import { provider } from '@/lib/ai/gateway';

describe('AI provider choice', () => {
  it('uses the Vercel AI Gateway unless an Anthropic key is configured', () => {
    delete process.env.ANTHROPIC_API_KEY; expect(provider()).toBe('gateway');
    process.env.ANTHROPIC_API_KEY = 'test-only'; expect(provider()).toBe('anthropic'); delete process.env.ANTHROPIC_API_KEY;
  });
});
