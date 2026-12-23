/** Small, dependency-free English helpers shared by the truth check, duplicate detection and the question picker. */

const NUM: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const PER = /^(hour|day|week|month|quarter|year|shift|season)$/;
const PER_WORD: Record<string, string> = { hourly: 'hour', daily: 'day', weekly: 'week', monthly: 'month', quarterly: 'quarter', yearly: 'year', annual: 'year', annually: 'year' };

export type Num = { value: number; unit: 'money' | 'percent' | 'year' | 'plain'; per: string | null; noun: string | null; raw: string };

export const STOP = new Set(('a an the and or but if so as at by for from in into of off on onto out over per than that this these those to up with without within while when where which who whom whose what it its i me my mine we us our you your he she they them their his her is am are was were be been being do does did done have has had having will would can could should may might must not no nor yet also then there here about after before during between through each every all any both more most other some such only own same too very just because until against again once etc via including plus along alongside around across among under').split(' '));

/** A light stemmer: enough to match "ordered", "ordering" and "orders". */
export function stem(w: string): string {
  let s = w.toLowerCase().replace(/[’']s$/, '').replace(/[^a-z0-9+#]/g, '');
  if (IRREGULAR[s]) return IRREGULAR[s];
  if (s.length <= 3) return s;
  s = s.replace(/isation/, 'ization').replace(/is(e|ed|es|ing|er)$/, 'iz$1');
  if (/(ies|ied)$/.test(s) && s.length > 4) s = s.slice(0, -3) + 'y';
  else if (/(sses|shes|ches|xes)$/.test(s)) s = s.slice(0, -2);
  else if (/[^s]s$/.test(s) && !/(us|is)$/.test(s)) s = s.slice(0, -1);
  if (/(ing|ed)$/.test(s) && s.length > 5) {
    let t = s.replace(/(ing|ed)$/, '');
    if (/([b-df-hj-km-np-rtv-z])\1$/.test(t)) t = t.slice(0, -1);
    if (/[aeiouy]/.test(t)) s = t;
  }
  if (/(ation|ition)$/.test(s) && s.length > 7) s = s.slice(0, -3);
  if (s.length > 4 && s.endsWith('e')) s = s.slice(0, -1);
  return IRREGULAR[s] ?? s;
}
const IRREGULAR: Record<string, string> = {
  ran: 'run', run: 'run', running: 'run', runs: 'run', led: 'lead', leads: 'lead', leading: 'lead', kept: 'keep', keeps: 'keep', keeping: 'keep', taught: 'teach', sold: 'sell', bought: 'buy', built: 'build', wrote: 'writ', written: 'writ', writing: 'writ', write: 'writ', writes: 'writ',
  took: 'tak', taken: 'tak', take: 'tak', takes: 'tak', taking: 'tak', made: 'mak', make: 'mak', makes: 'mak', making: 'mak', drove: 'driv', driven: 'driv', drive: 'driv', drives: 'driv', driving: 'driv', driver: 'driver', went: 'go', gone: 'go', goes: 'go', going: 'go', dealt: 'deal', held: 'hold', spoke: 'speak', chose: 'choos', chosen: 'choos', choose: 'choos', found: 'find', gave: 'giv', given: 'giv', give: 'giv', rose: 'ris', rise: 'ris', risen: 'ris', grew: 'grow', grown: 'grow',
  people: 'people', person: 'people', children: 'child', men: 'man', women: 'woman', staff: 'staff', this: 'this', his: 'his', business: 'business', businesses: 'business', bus: 'bus', class: 'class', less: 'less', across: 'across', process: 'process', processes: 'process', access: 'access', app: 'app', apps: 'app', sql: 'sql', need: 'need', feed: 'feed', speed: 'speed', used: 'use', uses: 'use', using: 'use', use: 'use',
  care: 'care', cares: 'care', cared: 'care', caring: 'care',
  thing: 'thing', things: 'thing', during: 'during', morning: 'morning', evening: 'evening', spring: 'spring', string: 'string', wedding: 'wedding', building: 'build', red: 'red', bed: 'bed',
};

export function numbers(text: string): Num[] {
  const out: Num[] = [];
  const t = ' ' + text.toLowerCase().replace(/[–—]/g, '-').replace(/(\d),(\d{3})/g, '$1$2').replace(/(\d),(\d{3})/g, '$1$2') + ' ';
  const re = /(?<![a-z0-9.])(\$|c\$|£|€)?(\d+(?:\.\d+)?)\s?(%|percent|k\b|m\b|million|thousand)?(\+)?/g;
  const add = (value: number, unit: Num['unit'], raw: string, end: number) => {
    const after = t.slice(end, end + 40).replace(/[^a-z' ]/g, ' ').trim().split(/\s+/).filter(Boolean);
    let per: string | null = null; let noun: string | null = null;
    for (let i = 0; i < Math.min(after.length, 6); i++) {
      const w = after[i];
      if (PER_WORD[w]) { per = PER_WORD[w]; continue; }
      if (PER.test(w) && ['a', 'an', 'per', 'each', 'every', 'the'].includes(after[i - 1] ?? '')) { per = w; break; }
      if (!noun && !STOP.has(w)) noun = stem(w);
    }
    const before = t.slice(Math.max(0, end - raw.length - 24), end - raw.length);
    if (!per) for (const [k, v] of Object.entries(PER_WORD)) if (new RegExp(`\\b${k}\\b`).test(before)) per = v;
    out.push({ value, unit, per, noun, raw: raw.trim() });
  };
  for (const m of t.matchAll(re)) {
    const i = m.index ?? 0;
    let v = parseFloat(m[2]); const suf = m[3] ?? '';
    if (/^k|thousand/.test(suf)) v *= 1e3; if (/^m/.test(suf)) v *= 1e6;
    const unit: Num['unit'] = m[1] ? 'money' : /%|percent/.test(suf) ? 'percent' : !suf && /^(19|20)\d\d$/.test(m[2]) ? 'year' : 'plain';
    add(v, unit, m[0], i + m[0].length);
  }
  const words = [...t.matchAll(/[a-z]+/g)];
  for (let k = 0; k < words.length; k++) {
    const w = words[k][0]; if (!(w in NUM)) continue;
    let v = NUM[w]; let end = (words[k].index ?? 0) + w.length; let raw = w;
    const nx = words[k + 1]?.[0];
    if (v >= 20 && nx && nx in NUM && NUM[nx] < 10 && NUM[nx] > 0) { v += NUM[nx]; raw += ' ' + nx; end = (words[k + 1].index ?? 0) + nx.length; k++; }
    if (words[k + 1]?.[0] === 'hundred') { v *= 100; raw += ' hundred'; end = (words[k + 1].index ?? 0) + 7; k++; }
    if (words[k + 1]?.[0] === 'thousand') { v *= 1000; raw += ' thousand'; end = (words[k + 1].index ?? 0) + 8; k++; }
    if (w === 'one' && /^(of|another|day|time)$/.test(words[k + 1]?.[0] ?? '')) continue;
    add(v, 'plain', raw, end);
  }
  return out;
}

export const tokens = (text: string) => (text.replace(/[’]/g, "'").match(/[A-Za-z][A-Za-z+#']*|\d[\d,.]*/g) ?? []);
export const content = (text: string) => tokens(text).filter((w) => !/^\d/.test(w) && !STOP.has(w.toLowerCase()) && !(w.toLowerCase() in NUM)).map(stem).filter((w) => w.length > 1);

/** Same meaning for matching purposes: order, endings and small words don't count, numbers do. */
export function factKey(text: string): string {
  const n = numbers(text).map((x) => `${x.unit[0]}${x.value}`).sort();
  return [...new Set(content(text))].sort().join(' ') + (n.length ? ' #' + n.join(',') : '');
}
export function overlap(a: string, b: string): number {
  const A = new Set(content(a)); const B = new Set(content(b)); if (!A.size || !B.size) return 0;
  let k = 0; for (const x of A) if (B.has(x)) k++;
  return k / (A.size + B.size - k);
}
export const list = (xs: string[]) => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
export const lower1 = (s: string) => (/^(I\b|[A-Z]{2})/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
export const upper1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
