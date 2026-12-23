/**
 * Your story: what Hyro knows about a person, where each thing came from and what it may be used for.
 * Everything in src/lib/story is plain code with no server, database or AI calls, so the app, the tests
 * and the private prototype all run exactly the same rules.
 */

/** How do we know? Only the first three may ever reach an application. */
export type Basis = 'resume' | 'document' | 'you' | 'ai_suggestion';
/** Is it real and finished? */
export type State = 'done' | 'ongoing' | 'planned' | 'practice';
/** The person's own part in it. */
export type Part = 'led' | 'did' | 'helped' | 'took_part';
/** Where it may be used. */
export type Use = 'applications' | 'ask' | 'coaching' | 'private';
export type FactStatus = 'active' | 'needs_answer' | 'revoked' | 'duplicate';

export type Fact = {
  id: string;
  experienceId: string | null;
  kind: 'fact' | 'metric' | 'achievement' | 'leadership' | 'story' | 'not_on_record';
  text: string;
  basis: Basis;
  state?: State;
  part?: Part;
  use?: Use;
  status?: FactStatus;
  topic?: string | null;
  source?: string;          // resume, discovery, correction, box, interview, form, import
  sourceJob?: string | null;
  metricValue?: string | null;
  metricLabel?: string | null;
  confirmedAt?: string | null;
  oldKeys?: string[];              // wording this fact replaced, so an old backup can't bring it back
  conflictsWith?: string | null;   // the other half of a contradiction, until the person settles it
};

export type ExperienceKind = 'employment' | 'business' | 'volunteer' | 'internship' | 'contract' | 'freelance' | 'family' | 'project' | 'study' | 'club';
export type Experience = {
  id: string; kind: ExperienceKind; title: string; organization: string;
  start?: string | null; end?: string | null; dates?: string | null;
  description?: string | null; location?: string | null; onResume: boolean; alongside?: string | null; basis?: Basis;
};

export type Requirement = { text: string; kind?: 'must' | 'nice' };

/** Facts that may be used to write an application. */
export const usable = (f: Fact) =>
  (f.status ?? 'active') === 'active' && f.basis !== 'ai_suggestion' && f.kind !== 'not_on_record' && (f.use ?? 'applications') === 'applications';
/** Things the person ruled out. Never claimed, never asked about again. */
export const ruledOut = (f: Fact) => (f.status ?? 'active') === 'active' && f.kind === 'not_on_record';
