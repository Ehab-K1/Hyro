import { describe, it, expect } from 'vitest';
import '../../public/app/people.js';
import { cleanPerson, cleanProfile, cleanMutuals, cleanEvent, addEvent, linkedinUrl } from '@/lib/people-clean';
import { contactPatchFromV1, contactToV1 } from '@/lib/v1map';

const N = (globalThis as any).hyroPeople;
const c = (o: Record<string, unknown>) => ({ id: 'x', name: 'Ada Birch', company: 'Wrenfield', title: 'Specialist', kind: 'peer', status: 'To send', mutuals: [], history: [], jobIds: [], profile: {}, verified: true, ...o });
const me = { orgs: ['Tern (The Depot)', 'Maple'], schools: ['Lakeview University'] };

describe('network: how you are connected', () => {
  it('finds shared employers and schools, including names inside brackets', () => {
    const p = c({ profile: { experience: [{ title: 'Rep', org: 'The Depot' }, { title: 'Lead', org: 'Maple Inc.' }], education: [{ school: 'Lakeview University - Business' }] } });
    expect(N.inCommon(p, me).map((x: any) => x.name)).toEqual(['The Depot', 'Maple Inc.', 'Lakeview University - Business']);
  });
  it('does not match on part of a word', () => {
    expect(N.inCommon(c({ profile: { experience: [{ title: 'Buyer', org: 'Mapleton Foods' }, { title: 'x', org: 'Ternary Labs' }] } }), me)).toEqual([]);
  });
  it('ranks the person who opens the most doors first, and remembers who was asked', () => {
    const L = [c({ id: '1', mutuals: ['Noor H', 'Lee'] }), c({ id: '2', mutuals: ['noor h'], company: 'Fern' }), c({ id: '3', mutuals: ['Sam'], history: [{ kind: 'intro', via: 'Sam', at: '2026-12-20T00:00:00Z' }] })];
    const r = N.connectors(L); expect(r[0].name).toBe('Noor H'); expect(r[0].open).toHaveLength(2); expect(r.at(-1)).toMatchObject({ name: 'Sam', askedAt: '2026-12-20T00:00:00Z' });
  });
  it('lists companies you are applying to even when nobody is there yet', () => {
    const r = N.companies([{ id: 'j', company: 'Hearthline', title: 'BDR', stage: 'ready' }, { id: 'k', company: 'Old', title: 'x', stage: 'rejected' }], [c({})]);
    expect(r.map((x: any) => [x.name, x.people.length])).toEqual([['Wrenfield', 1], ['Hearthline', 0]]);
  });
});

describe('network: next moves and messages', () => {
  const jobs = [{ id: 'j', company: 'Wrenfield', title: 'Business Development Representative (Toronto)', stage: 'ready' }, { id: 'k', company: 'Hearthline', title: 'BDR, Inbound', stage: 'ready' }];
  it('offers one person, one introduction and one gap', () => {
    const m = N.moves(jobs, [c({ jobIds: ['j'], mutuals: ['Noor H'] })], me, '2026-12-21');
    expect(m.map((x: any) => x.type)).toEqual(['person', 'intro', 'gap']); expect(m[2].title).toBe('Find someone at Hearthline');
  });
  it('does not chase a request before its check-in date', () => {
    expect(N.moves([], [c({ status: 'Request sent', nextDate: '2026-12-25' })], me, '2026-12-21')).toEqual([]);
    expect(N.moves([], [c({ status: 'Request sent', nextDate: '2026-12-21' })], me, '2026-12-21')[0].title).toBe('Did Ada accept your request?');
  });
  it('keeps connection notes within the limit and uses a note already written', () => {
    for (const kind of ['manager', 'recruiter', 'peer', 'leader']) expect(N.draft('connect', c({ kind, name: 'Bartholomew Featherstonehaugh' }), { title: 'Intermediate Customer Onboarding Specialist, Growth' }, me).length).toBeLessThanOrEqual(N.LIMIT);
    expect(N.draft('connect', c({ note: 'Mine' }), null, me)).toBe('Mine');
  });
  it('searches names, past employers and people in common, and says why it matched', () => {
    const p = c({ profile: { experience: [{ title: 'Coordinator', org: 'Tern Health', dates: '2020 – 2023' }] }, mutuals: ['Noor H'] });
    expect(N.match(p, 'tern')).toEqual({ hit: true, why: 'Coordinator at Tern Health, 2020 – 2023' });
    expect(N.match(p, 'ada wren').hit).toBe(true); expect(N.match(p, 'noor').why).toBe('Knows Noor H'); expect(N.match(p, 'zed').hit).toBe(false);
  });
});

describe('network: career history the person pastes', () => {
  it('reads a copied Experience section, with doubled lines and grouped roles', () => {
    const t = `Senior BDR Manager\nSenior BDR Manager\nFernwork · Full-time\nFernwork · Full-time\nJan 2024 - Present · 3 yrs\nToronto\nTern Health\nFull-time · 4 yrs 2 mos\nTeam Lead\nMar 2022 - Dec 2023 · 1 yr 10 mos\nRep\nNov 2019 - Mar 2022 · 2 yrs 5 mos`;
    expect(N.parseHistory(t)).toEqual([
      { title: 'Senior BDR Manager', org: 'Fernwork', dates: 'Jan 2024 - Present' }, { title: 'Team Lead', org: 'Tern Health', dates: 'Mar 2022 - Dec 2023' }, { title: 'Rep', org: 'Tern Health', dates: 'Nov 2019 - Mar 2022' }]);
  });
  it('reads typed lines', () => {
    expect(N.parseHistory('Rep, Tern Health, 2020 – 2023\nLead at Fernwork')).toEqual([{ title: 'Rep', org: 'Tern Health', dates: '2020 – 2023' }, { title: 'Lead', org: 'Fernwork', dates: '' }]);
    expect(N.parseHistory('hello')).toEqual([]);
  });
  it('suggests a name from a profile link', () => { expect(N.nameFromLink('https://www.linkedin.com/in/ada-birch-8a21b3/')).toBe('Ada Birch'); });
});

describe('network: only professional fields are ever stored', () => {
  it('drops private details and unsafe links', () => {
    const p = cleanPerson({ name: ' Ada  Birch ', company: 'Wrenfield', email: 'a@b.co', phone: '416-555-0199', photo: 'https://x/y.jpg', why: 'Call 416 555 0199 or ada@b.co', profileUrl: 'https://ca.linkedin.com/in/ada?trk=1', sourceUrl: 'javascript:alert(1)', kind: 'boss', experience: [{ title: 'Rep', org: 'Tern', dates: '2019 - 2022' }, { title: 'no org' }] })!;
    expect(p).toMatchObject({ name: 'Ada Birch', linkedin: 'https://www.linkedin.com/in/ada/', source: '', kind: 'peer' });
    expect(JSON.stringify(p)).not.toMatch(/555|@|photo/); expect(p.profile.experience).toEqual([{ title: 'Rep', org: 'Tern', dates: '2019 - 2022' }]);
    expect(cleanPerson({ company: 'x' })).toBeNull(); expect(linkedinUrl('https://evil.test/linkedin.com/in/x')).toBe('');
  });
  it('contact edits stay on the allowlist; a profile edited in the browser is marked as yours', () => {
    const { out, rejected } = contactPatchFromV1({ mutuals: ['A B', 'a b', ''], profile: { experience: [{ org: 'Tern' }], ssn: 1, by: 'hyro' }, history: [1], verified: true, kind: 'boss' });
    expect(out).toEqual({ mutuals: ['A B'], profile: { experience: [{ title: '', org: 'Tern', dates: '' }], by: 'you' } }); expect(rejected).toEqual(['kind']);
    expect(cleanMutuals('x')).toBeUndefined(); expect(cleanProfile([])).toEqual({});
  });
  it('history uses the server clock and is capped', () => {
    const e = cleanEvent({ at: '1999-01-01', kind: 'odd', text: 'Hi' }, new Date('2026-12-21T00:00:00Z'))!;
    expect(e).toEqual({ at: '2026-12-21T00:00:00.000Z', kind: 'note', text: 'Hi' }); expect(addEvent(Array(100).fill(e), e)).toHaveLength(80); expect(cleanEvent({ text: ' ' })).toBeNull();
  });
  it('reads people in common from older notes before the database is updated', () => {
    expect(contactToV1({ notes: 'Mutuals: Noor H, Felix A' })).toMatchObject({ mutuals: ['Noor H', 'Felix A'], notes: '' });
    expect(contactToV1({ notes: '3 mutual connections' })).toMatchObject({ mutualCount: 3, mutuals: [] }); expect(contactToV1({ notes: 'Met at a fair' }).notes).toBe('Met at a fair');
  });
});
