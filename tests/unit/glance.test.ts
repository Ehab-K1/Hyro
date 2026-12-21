import { describe, it, expect } from 'vitest';
import '../../public/app/glance.js';
const G = (globalThis as any).hyroGlance;

describe('pay at a glance', () => {
  it.each([
    ['$60K base + $40K commission = $100K OTE, uncapped, plus equity', '$100K OTE'], ['$90K–$100K OTE', '$90K–$100K OTE'], ['$95.2K–$110K OTE + equity', '$95.2K–$110K OTE'],
    ['$55,650 base, $94,166 OTE, uncapped', '$94.2K OTE'], ['$48K–$68K base + uncapped commission', '$48K–$68K base'], ['$57K–$60K base + commission or bonus (OTE not posted)', '$57K–$60K base'],
    ['$54,101–$83,847, incentive included', '$54.1K–$83.8K'], ['CAD 65,000–70,000 a year', '$65K–$70K'], ['$60,000–$65,000 CAD base (GTA)', '$60K–$65K base'], ['Base from $50K + commission', 'From $50K base'],
    ['US $53K–$75K USD base + incentive up to 100% of base; no Canada range posted', '$53K–$75K USD base'], ['$90K OTE (per a job board; earlier version $90K–$100K + equity)', '$90K OTE'], ['$32 an hour', '$32'], ['', ''],
  ])('%s', (long, short) => expect(G.pay(long)).toBe(short));
  it('never shows an estimate as if it were posted', () => {
    expect(G.pay('Not posted ("competitive" + equity). Estimate ~$60K–$75K base, ~$90K–$120K OTE')).toBe('Pay not posted'); expect(G.pay('Competitive')).toBe('Competitive');
  });
});
describe('place at a glance', () => {
  it.each([
    ['Toronto, 12 Any St E · hybrid Mon, Tue, Thu', 'Toronto, hybrid'], ['Toronto · hybrid, 2+ days in office', 'Toronto, hybrid'], ['Toronto, 1 Any St W · on-site 5 days', 'Toronto, on-site'], ['Toronto · on-site or hybrid (unconfirmed)', 'Toronto'],
    ['Remote, Canada (optional Toronto hub) · ideally Eastern Time', 'Remote'], ['Oakville, Toronto or Waterloo · hybrid (days shared later)', 'Oakville, Toronto or Waterloo, hybrid'], ['Toronto, ON', 'Toronto'], ['', ''],
  ])('%s', (long, short) => expect(G.place(long)).toBe(short));
});
describe('notes as points', () => {
  it('splits a paragraph and names its links', () => {
    expect(G.notes('Req R46. Not a sales role; confirm the range on the first call. Scripts and outreach (https://example.test/kit)\nOther links: https://www.jobs.test/1/')).toEqual({
      points: ['Req R46', 'Not a sales role; confirm the range on the first call'], links: [{ label: 'Scripts and outreach', url: 'https://example.test/kit' }, { label: 'jobs.test', url: 'https://www.jobs.test/1/' }] });
  });
  it('keeps the words around a link in the middle of a sentence', () => {
    const n = G.notes('Replies can be slow. Other options: Renewals Manager (https://a.test/1) (remote, not confirmed open) and BDR (https://a.test/2).');
    expect(n.points).toEqual(['Replies can be slow', 'Other options: Renewals Manager (remote, not confirmed open) and BDR']); expect(n.links.map((l: any) => l.label)).toEqual(['Renewals Manager', 'BDR']);
  });
  it('does not split on abbreviations, and loses nothing', () => {
    expect(G.notes('Meet at 5 King St. East. Bring ID, e.g. A passport.').points).toEqual(['Meet at 5 King St. East', 'Bring ID, e.g. A passport']); expect(G.notes('').points).toEqual([]); expect(G.first('One. Two.')).toBe('One');
  });
});
