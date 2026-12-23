import { describe, expect, it } from 'vitest';
import { applicationWarnings } from '../../src/lib/scoring';
const write = (bullet: string, letter = '') => ({ resume: { headline: '', summary: '', roles: [{ bullets: [bullet] }], projects: [] }, letter: { hook: null, paragraphs: [letter] } });
const OWN = 'Signed 55 new clients in his first year against a target of 30. five-star Google reviews 50+'; const AD = 'You will oversee 40 stores and a $2M budget. We serve 9,000 firms.';
describe('warnings on a finished application', () => {
  it('a number from the job ad is flagged when it is said about the person', () => {
    expect(applicationWarnings(write('Oversaw 40 stores and a $2M budget.'), OWN, AD)).toEqual(['“40” is in the job ad, not in your facts', '“$2M” is in the job ad, not in your facts']);
    expect(applicationWarnings(write('Signed 55 clients.', 'I ran 40 stores.'), OWN, AD)).toEqual(['“40” is in the job ad, not in your facts']);
  });
  it('the person’s own numbers and facts about the employer are left alone', () => {
    expect(applicationWarnings(write('Signed 55 clients against a target of 30 and earned 50+ reviews.', 'Your team serves 9,000 firms.'), OWN, AD)).toEqual([]);
  });
  it('an invented number is still flagged, once', () => { expect(applicationWarnings(write('Raised sales 38%.', 'I raised sales 38%.'), OWN, AD)).toEqual(['Unverified number: 38%']); });
});
