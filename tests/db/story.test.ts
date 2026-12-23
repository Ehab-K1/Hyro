import { beforeAll, describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS helper
import { as, client, fresh, read, user } from './pglite.mjs';

let db: any; let A: string; let B: string;
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => client(db) }));
const one = async (q: string, a: unknown[] = []) => (await db.query(q, a)).rows[0];
const all = async (q: string, a: unknown[] = []) => (await db.query(q, a)).rows;
const profile = (over: any = {}) => ({ profile: { displayName: 'Mei', fullName: 'Mei Tan', country: 'CA', ...over.profile }, prefs: {}, experiences: [{ kind: 'employment', title: 'Barista', organization: 'Corner Cup', dates: '2022 – present', location: 'Guelph, ON', facts: ['Made drinks and served customers', 'Opened the shop in the mornings'] }], metrics: [{ value: '120', label: 'drinks a shift', context: '', experience: 0 }], facts: [], notOnRecord: ['Salesforce'], education: [], skills: [{ category: 'Tools', items: ['Square'] }], certifications: [], projects: [], ...over });
const JOB = { requirements: [{ text: 'Plan social media campaigns', kind: 'must', status: 'gap' }, { text: 'Write posts and newsletters', kind: 'must', status: 'gap' }, { text: 'Basic budgeting', kind: 'nice', status: 'gap' }], jd: 'Marketing Assistant. You will manage 40 accounts and a $2M budget.' };
const newJob = async (u: string, co = 'Pixelwell') => (await one('insert into jobs(user_id,company,title,requirements,jd_text) values ($1,$2,$3,$4,$5) returning id', [u, co, 'Marketing Assistant', JSON.stringify(JOB.requirements), JOB.jd])).id as string;

beforeAll(async () => { db = await fresh(); A = await user(db, 'a@example.test'); B = await user(db, 'b@example.test'); });

describe('setup and restore', () => {
  it('first setup saves everything, linked to the right job', async () => {
    const { ProfileInput, writeProfile } = await import('../../src/lib/importer');
    const r = await writeProfile(A, ProfileInput.parse(profile()), 'onboarding'); expect(r.added).toBe(4);
    expect((await one('select count(*)::int n from facts f join experiences e on e.id=f.experience_id where f.user_id=$1', [A])).n).toBe(3); expect((await one('select location from experiences where user_id=$1', [A])).location).toBe('Guelph, ON');
  });
  it('running setup again deletes nothing and duplicates nothing', async () => {
    const { ProfileInput, writeProfile } = await import('../../src/lib/importer'); 
    await db.query("insert into facts(user_id,text,basis,source) values ($1,'I translate letters for neighbours','you','user')", [A]);
    const before = await all('select id,text from facts where user_id=$1 order by id', [A]);
    const r = await writeProfile(A, ProfileInput.parse(profile({ experiences: [{ kind: 'employment', title: 'Barista', organization: 'Corner Cup', dates: '2022 – present', facts: ['Made drinks and served customers', 'Trained one new barista'] }] })), 'onboarding');
    const after = await all('select id,text from facts where user_id=$1 order by id', [A]);
    expect(r.added).toBe(1); expect(after.length).toBe(before.length + 1); for (const f of before) expect(after.some((x: any) => x.id === f.id)).toBe(true);
    expect((await one('select count(*)::int n from experiences where user_id=$1', [A])).n).toBe(1); expect((await one('select count(*)::int n from skills where user_id=$1', [A])).n).toBe(1);
  });
  it('a correction survives an old backup, and a removed fact stays removed', async () => {
    const { ProfileInput, writeProfile } = await import('../../src/lib/importer'); const { changeOne, loadStory } = await import('../../src/lib/story/store');
    const s = await loadStory(A); const open = s.facts.find((f) => f.text.startsWith('Opened the shop'))!; const made = s.facts.find((f) => f.text.startsWith('Made drinks'))!;
    await changeOne(A, open.id, { edit: { text: 'Opened the shop two mornings a week' } }); await changeOne(A, made.id, { remove: true });
    const r = await writeProfile(A, ProfileInput.parse(profile()), 'import'); expect(r.stayedRemoved).toBe(1); expect(r.olderIgnored).toBe(1); expect(r.added).toBe(0);
    const live = (await loadStory(A)).facts.filter((f) => f.status === 'active').map((f) => f.text);
    expect(live).toContain('Opened the shop two mornings a week'); expect(live).not.toContain('Opened the shop in the mornings'); expect(live).not.toContain('Made drinks and served customers');
  });
  it('a failed setup changes nothing', async () => {
    const n = (await one('select count(*)::int n from facts where user_id=$1', [A])).n;
    await expect(db.query('select merge_story($1,$2)', [A, JSON.stringify({ facts: [{ id: '11111111-1111-4111-8111-111111111111', text: 'New thing' }, { id: 'not-a-uuid', text: 'Broken' }] })])).rejects.toThrow();
    expect((await one('select count(*)::int n from facts where user_id=$1', [A])).n).toBe(n);
  });
});

describe('contradictions and duplicates', () => {
  it('the person settles two versions, and only the one they chose is used', async () => {
    const { changeOne, loadStory } = await import('../../src/lib/story/store'); const { loadBundle } = await import('../../src/lib/profile');
    const h = (await one("insert into facts(user_id,text,basis,part) values ($1,'Planned the team budget','you','helped') returning id", [B])).id; const l = (await one("insert into facts(user_id,text,basis,part,status,conflicts_with) values ($1,'Planned the team budget','you','led','needs_answer',$2) returning id", [B, h])).id; await db.query('update facts set conflicts_with=$1 where id=$2', [l, h]);
    expect((await loadBundle(B)).facts.map((f) => f.part)).toEqual(['helped']);
    await changeOne(B, l, { settle: true }); expect((await loadStory(B)).facts.filter((x) => x.status === 'active').map((x) => x.part)).toEqual(['led']);
  });
  it('a private or removed fact never reaches the writer, and an edit does', async () => {
    const { changeOne, loadStory } = await import('../../src/lib/story/store'); const { loadBundle } = await import('../../src/lib/profile'); const u = await user(db, 'd@example.test');
    const id = async (t: string, k = 'fact', v: string | null = null) => (await one('insert into facts(user_id,text,kind,metric_value,metric_label) values ($1,$2,$3,$4,$2) returning id', [u, t, k, v])).id as string;
    const a = await id('Ran the coat check'); const b = await id('Sold flowers at a market'); const c = await id('Opened the till'); const m = await id('of target', 'metric', '90%');
    await changeOne(u, a, { edit: { use: 'private' } }); await changeOne(u, b, { remove: true }); await changeOne(u, c, { edit: { text: 'Opened the till on weekends' } }); await changeOne(u, m, { edit: { metricValue: '92%' } });
    expect((await loadBundle(u)).facts.map((f) => f.kind === 'metric' ? f.metric_value : f.text).sort()).toEqual(['92%', 'Opened the till on weekends']); expect(await changeOne(u, b, { edit: { text: 'Back again' } })).toBe(false);
    await changeOne(u, a, { edit: { use: 'applications' } }); expect((await loadBundle(u)).facts).toHaveLength(3); expect((await loadStory(u)).facts.find((f) => f.id === a)!.basis).toBe('resume');
  });
  it('the database refuses an exact live duplicate', async () => { await db.query("insert into facts(user_id,text,basis) values ($1,'Same words','you')", [B]); await expect(db.query("insert into facts(user_id,text,basis) values ($1,'same  words!','you')", [B])).rejects.toThrow(/duplicate/); });
});

describe('privacy between accounts', () => {
  it('nobody sees or touches another person’s facts', async () => {
    for (const t of ['facts']) { expect((await as(db, B, (tx: any) => tx.query(`select count(*)::int n from ${t} where user_id=$1`, [A]))).rows[0].n).toBe(0); }
    const f = (await one('select id from facts where user_id=$1 limit 1', [A])).id; const { changeOne } = await import('../../src/lib/story/store'); expect(await changeOne(B, f, { remove: true })).toBe(false);
    await expect(db.query('update facts set source_job=$1 where user_id=$2', [await newJob(A, 'Theirs'), B])).rejects.toThrow(/another account/);
  });
  it('signed-in people cannot call the merge function', async () => { await expect(as(db, A, (tx: any) => tx.query('select merge_story($1,$2)', [B, '{}']))).rejects.toThrow(/permission denied/); });
});

describe('undo', () => {
  it('goes up on old data, down, and up again, and old data comes back exactly', async () => {
    const d = await fresh({ upTo: '20261221999999' }); const u = await user(d, 'old@example.test');
    const e = (await d.query("insert into experiences(user_id,title,organization,display_dates) values ($1,'Clerk','Ash','2020 – 2022') returning id", [u])).rows[0].id;
    await d.query("insert into facts(user_id,experience_id,text) values ($1,$2,'Sold shoes'),($1,$2,'Sold shoes.'),($1,null,'Speaks Portuguese')", [u, e]); await d.query("insert into jobs(user_id,company,stage) values ($1,'Old Co','ready')", [u]);
    const snap = async () => JSON.stringify([(await d.query('select id,user_id,experience_id,kind,text,metric_value,metric_label,sort_order,verified,source,created_at from facts order by id')).rows, (await d.query('select id,user_id,kind,title,organization,display_dates,description,verified,source from experiences order by id')).rows, (await d.query('select id,company,stage from jobs')).rows]);
    const cols = async () => JSON.stringify((await d.query("select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' order by 1,2")).rows);
    const was = await snap(); const shape = await cols(); const up = read('supabase/migrations/20261222000001_lasting_facts.sql'); const down = read('supabase/rollbacks/20261222000001_lasting_facts.down.sql');
    await d.exec(up); expect((await d.query("select count(*)::int n from facts where status='duplicate'")).rows[0].n).toBe(1);
    await d.query("insert into facts(user_id,text,basis,status) values ($1,'Told later','you','active'),($1,'Taken back','you','revoked')", [u]);
    await d.exec(down); expect(await cols()).toBe(shape); const now = JSON.parse(await snap()); const then = JSON.parse(was);
    for (const f of then[0]) expect(now[0]).toContainEqual(f); expect(now[0].map((x: any) => x.text)).not.toContain('Taken back'); expect(now[1]).toEqual(then[1]); expect(now[2]).toEqual(then[2]);
    expect((await d.query('select count(*)::int n from private.story_rollback')).rows[0].n).toBe(2); await d.exec(up); expect((await d.query('select count(*)::int n from facts')).rows[0].n).toBe(4);
  });
});
