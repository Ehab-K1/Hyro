/* Short versions of long text, so a screen can be read at a glance. The full text always stays one tap away.
   Pure functions with no DOM access and no personal data, so they can be unit tested. */
(() => {
  const k = (n) => { const v = Number(String(n).replace(/[^\d.]/g, '')); const x = /k/i.test(n) ? v : v >= 1000 ? v / 1000 : v; return Math.round(x * 10) / 10 + (/k/i.test(n) || v >= 1000 ? 'K' : ''); };
  const NUM = '\\$?\\s?\\d[\\d,.]*\\d?\\s?[Kk]?', RANGE = `(?:~?\\$|(?:CAD|USD)\\s)\\s?\\d[\\d,.]*[Kk]?(?:\\s*[-–]\\s*~?${NUM})?`;

  /* "$60K base + $40K commission = $100K OTE, uncapped" becomes "$100K OTE". Estimates are never shown as posted pay. */
  function pay(text) {
    const t = String(text ?? '').trim(); if (!t) return '';
    if (/^(not posted|unknown|n\/a)/i.test(t)) return 'Pay not posted';
    const tidy = (m) => '$' + m.replace(/CAD|USD|~|\$/g, '').trim().split(/\s*[-–]\s*/).map((x) => k(x.replace(/[,.]$/, ''))).join('–$');
    const ote = [...t.matchAll(new RegExp(`(${RANGE})\\s*OTE`, 'g'))][0], any = t.match(new RegExp(RANGE));
    if (!ote && !any) return t.length > 32 ? t.slice(0, 30).trim() + '…' : t;
    const usd = /\bUSD?\b|US \$/.test(t) && !/CAD/.test(t) ? ' USD' : '';
    if (ote) return tidy(ote[1]) + usd + ' OTE';
    const after = t.slice(any.index + any[0].length, any.index + any[0].length + 14), before = t.slice(Math.max(0, any.index - 12), any.index);
    return (/from\s*$/i.test(before) ? 'From ' : '') + tidy(any[0]) + usd + (/^\s*(CAD|USD)?\s*base/i.test(after) || /base\s*(from)?\s*$/i.test(before) ? ' base' : '');
  }

  /* "Toronto, 26 Any St E · hybrid Mon, Tue, Thu" becomes "Toronto, hybrid". */
  function place(text) {
    const t = String(text ?? '').trim(); if (!t) return '';
    if (/^remote/i.test(t)) return 'Remote';
    const head = t.split(/[·(]/)[0].trim().replace(/,$/, ''), town = / or /.test(head) ? head : head.split(',')[0].trim();
    const modes = [...new Set((t.match(/hybrid|remote(?:-first)?|on-?site|in[- ]office/gi) || []).map((m) => (/hybrid/i.test(m) ? 'hybrid' : /remote/i.test(m) ? 'remote' : 'on-site')))];
    const mode = modes.includes('hybrid') && !/on-?site or hybrid|hybrid or on-?site/i.test(t) ? 'hybrid' : modes.length === 1 ? modes[0] : '';
    return town + (mode ? ', ' + mode : '');
  }

  const sentences = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
    .split(/(?<=[.!?])(?<!\b(?:St|vs|Inc|Sr|Jr|No|Mr|Ms|Dr|Ltd|Co|e\.g|i\.e)\.)\s+(?=["“$A-Z\d])/).map((x) => x.trim()).filter(Boolean);
  const clean = (s) => { const t = s.replace(/\s+/g, ' ').replace(/\s+([,.;:)])/g, '$1').replace(/[.;]\s*$/, '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'link'; } };

  /* A block of notes becomes separate points, with web addresses pulled out into named links. */
  function notes(text) {
    const points = [], links = [];
    const add = (label, url) => { if (/^https:\/\//i.test(url) && !links.some((l) => l.url === url)) links.push({ label, url }); };
    for (const line of String(text ?? '').split(/\n+/)) {
      const other = line.match(/^\s*Other links?:\s*(.*)$/i);
      if (other) { for (const u of other[1].match(/https?:\/\/\S+/g) || []) add(host(u), u); continue; }
      for (const raw of sentences(line.replace(/\(\s*(https?:\/\/[^\s)]+)\s*\)/g, '⟦$1⟧'))) {
        let s = raw, bare = false;
        s = s.replace(/([^⟦⟧]*)⟦([^⟧]+)⟧/g, (_, pre, u) => { const name = clean(pre.split(/[:;]|\)\s*(?:(?:and|or)\s)?/).at(-1)); add(name && name.length <= 48 ? name : host(u), u); bare = clean(pre) === name; return pre; });
        s = s.replace(/https?:\/\/\S+/g, (u) => { add(host(u), u.replace(/[.,)]+$/, '')); return ''; });
        const p = clean(s); if (p.length > 1 && !(bare && links.some((l) => l.label === p))) points.push(p);
      }
    }
    return { points, links };
  }
  const first = (text) => notes(text).points[0] ?? '';

  globalThis.hyroGlance = { pay, place, notes, first, sentences };
})();
