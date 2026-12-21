/* Network logic: who to reach, how you are connected, and what to say.
   Pure functions with no DOM access and no personal data, so they can be unit tested. */
(() => {
  const plain = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const first = (n) => String(n ?? '').trim().split(/\s+/)[0] || 'there';
  const initials = (n) => String(n ?? '?').trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] || '').join('').toUpperCase();
  const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
  const hue = (s) => { let h = 7; for (const c of plain(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 6; };

  /* Where a relationship stands. Stored statuses stay the same, so older data keeps working. */
  const STATE = {
    'To send': { step: 0, label: '' }, 'Next batch': { step: 0, label: '' }, 'Not now': { step: 0, label: 'Paused' },
    'Request sent': { step: 1, label: 'Requested' }, 'No reply': { step: 1, label: 'No reply' },
    Connected: { step: 2, label: 'Connected' }, Messaged: { step: 3, label: 'Messaged' }, Replied: { step: 3, label: 'Talking' },
    'Referral asked': { step: 3, label: 'Referral asked' }, Referred: { step: 4, label: 'Referred you' },
  };
  const STEPS = ['Found', 'Requested', 'Connected', 'Talking', 'Referred you'];
  const state = (c) => STATE[c.status] || STATE['To send'];
  const KIND = { manager: 'Runs the team', recruiter: 'Recruiter', peer: 'On the team', leader: 'Senior leader', alumni: 'Shared background', other: 'Contact' };

  /* The one thing to do next with this person. */
  function nextAction(c) {
    switch (c.status) {
      case 'Request sent': return { label: 'They accepted', act: 'cset', arg: 'Connected' };
      case 'Connected': return { label: 'Message', act: 'compose', arg: 'message' };
      case 'Messaged': return { label: 'They replied', act: 'cset', arg: 'Replied' };
      case 'Replied': return { label: 'Ask for a referral', act: 'compose', arg: 'referral' };
      case 'Referral asked': return { label: 'They referred me', act: 'cset', arg: 'Referred' };
      case 'Referred': return (c.history ?? []).some((h) => h.text === 'You said thank you') ? { label: 'Message', act: 'compose', arg: 'message' } : { label: 'Say thank you', act: 'compose', arg: 'thanks' };
      case 'No reply': return { label: 'Follow up', act: 'compose', arg: 'nudge' };
      default: return { label: 'Connect', act: 'compose', arg: 'connect' };
    }
  }

  /* Shared employers and schools, from the signed-in user's own background. */
  function names(org) { // "Tern (The Depot)" counts as both Tern and The Depot
    return String(org ?? '').split(/[()\/|]/).map(plain).filter((x) => x.length > 2);
  }
  const same = (a, b) => a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ');
  function inCommon(c, background) {
    const out = []; const seen = new Set();
    const add = (kind, name) => { const k = kind + plain(name); if (!seen.has(k)) { seen.add(k); out.push({ kind, name }); } };
    for (const x of c.profile?.experience ?? []) for (const mine of background?.orgs ?? [])
      if (names(x.org).some((a) => names(mine).some((b) => same(a, b)))) add('work', x.org);
    for (const x of c.profile?.education ?? []) for (const mine of background?.schools ?? [])
      if (names(x.school).some((a) => names(mine).some((b) => same(a, b)))) add('school', x.school);
    return out;
  }
  const commonText = (x) => (x.kind === 'school' ? 'You both went to ' : 'You both worked at ') + x.name;

  /* People you already know who know someone you want to meet. */
  function connectors(contacts) {
    const m = new Map();
    for (const c of contacts) for (const n of c.mutuals ?? []) {
      const k = plain(n); if (!k) continue;
      const e = m.get(k) ?? { name: n, knows: [] };
      e.knows.push(c); m.set(k, e);
    }
    for (const e of m.values()) {
      const asks = e.knows.flatMap((c) => (c.history ?? []).filter((h) => h.kind === 'intro' && plain(h.via) === plain(e.name)).map((h) => h.at));
      e.askedAt = asks.sort().at(-1) || '';
      e.open = e.knows.filter((c) => state(c).step < 2 && c.status !== 'Not now');
    }
    return [...m.values()].sort((a, b) => !!a.askedAt - !!b.askedAt || b.open.length - a.open.length || b.knows.length - a.knows.length || a.name.localeCompare(b.name));
  }

  /* One entry per company you are applying to, plus any company where you know someone. */
  const APPLYING = ['preparing', 'review', 'ready', 'submitted', 'verify', 'screening', 'interviewing', 'final', 'offer', 'accepted'];
  function companies(jobs, contacts) {
    const m = new Map();
    const get = (n) => { const k = plain(n); if (!m.has(k)) m.set(k, { name: n, key: k, jobs: [], people: [] }); return m.get(k); };
    for (const j of jobs) if (j.company && APPLYING.includes(j.stage)) get(j.company).jobs.push(j);
    for (const c of contacts) if (c.company) get(c.company).people.push(c);
    const inside = (e) => e.people.filter((c) => state(c).step >= 2).length;
    return [...m.values()].map((e) => ({ ...e, inside: inside(e) }))
      .sort((a, b) => !!b.people.length - !!a.people.length || b.people.length - a.people.length || !!b.jobs.length - !!a.jobs.length
        || Math.max(0, ...b.jobs.map((j) => j.score?.total ?? 0)) - Math.max(0, ...a.jobs.map((j) => j.score?.total ?? 0)) || a.name.localeCompare(b.name));
  }

  function rank(c, jobs, background, today) {
    let s = { manager: 30, recruiter: 28, alumni: 26, peer: 18, leader: 14 }[c.kind] ?? 10;
    s += Math.min(16, (c.mutuals?.length ?? 0) * 8) || Math.min(9, (c.mutualCount ?? 0) * 3);
    if (inCommon(c, background).length) s += 15;
    if (c.note) s += 5;
    if (c.linkedin) s += 4;
    if (!c.verified) s -= 6;
    if (jobs.some((j) => (c.jobIds ?? []).includes(j.id) && ['review', 'ready'].includes(j.stage))) s += 10;
    if (c.status === 'Next batch') s -= 8;
    if (c.status === 'Not now') s -= 100;
    if (c.status === 'Replied') s += 80;
    if (c.status === 'Connected') s += 50;
    if (['Request sent', 'Messaged', 'Referral asked'].includes(c.status)) s += c.nextDate && c.nextDate <= today ? 60 : -40;
    if (c.status === 'Referred') s -= 30;
    return s;
  }

  /* At most three suggestions, each a different kind of move, so there is always one obvious next step. */
  function moves(jobs, contacts, background, today) {
    const ranked = contacts.filter((c) => c.status !== 'Not now').map((c) => [rank(c, jobs, background, today), c]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    const out = [];
    const person = ranked[0];
    const due = person && ['Request sent', 'Messaged', 'Referral asked'].includes(person.status);
    if (person && person.status !== 'Referred' && !(due && !(person.nextDate && person.nextDate <= today))) {
      const f = first(person.name), a = nextAction(person);
      const title = { 'Request sent': `Did ${f} accept your request?`, Connected: `Say hello to ${person.name}`, Messaged: `Did ${f} write back?`, Replied: `${f} wrote back. Ask for a referral`, 'Referral asked': `Did ${f} refer you?`, 'No reply': `Follow up with ${person.name}` }[person.status] ?? `Connect with ${person.name}`;
      out.push({ type: 'person', person, title, why: [person.title, person.company].filter(Boolean).join(' at ') + (person.why ? `. ${person.why}.` : ''), label: a.label, act: a.act, arg: a.arg, wait: due });
    }
    const via = connectors(contacts).find((e) => !e.askedAt && e.open.length);
    if (via) out.push({ type: 'intro', via, title: `Ask ${via.name} for an introduction`, why: `Knows ${list(via.open.slice(0, 3).map((c) => c.name))} at ${list([...new Set(via.open.map((c) => c.company))])}.` });
    const gap = companies(jobs, contacts).find((e) => !e.people.length && e.jobs.some((j) => ['review', 'ready', 'submitted'].includes(j.stage)));
    if (gap) { const j = gap.jobs[0]; out.push({ type: 'gap', company: gap, title: `Find someone at ${gap.name}`, why: `Your ${shortRole(j.title)} application is ${{ submitted: 'in', ready: 'ready to submit' }[j.stage] ?? 'nearly ready'} and you have no one there yet.` }); }
    return out;
  }

  const shortRole = (t) => String(t ?? '').split(/\s[|–—]\s|,| - |\(/)[0].trim().slice(0, 60);
  const LIMIT = 200; // LinkedIn's limit for a connection note on a free account

  /* Starting points only: every draft is shown in an editable box, and the person sends it themselves. */
  function draft(kind, c, job, background) {
    const f = first(c.name), co = c.company || 'your company', role = c.forRole && !c.forRole.includes(',') ? c.forRole : shortRole(job?.title) || c.forRole;
    const forRole = role ? `the ${role} role at ${co}` : `a role at ${co}`;
    const o = job?.outreach ?? {};
    if (kind === 'connect') {
      if (c.note) return c.note;
      const shared = inCommon(c, background)[0];
      const opts = shared
        ? [`Hi ${f}, ${shared.kind === 'school' ? 'we both went to' : 'we both worked at'} ${shared.name}. I'm applying for ${forRole} and would love to connect and hear how you find it there.`]
        : c.kind === 'manager' ? [`Hi ${f}, I'm applying for ${forRole} and saw you lead the team. I'd love to connect and hear what you look for.`]
        : c.kind === 'recruiter' ? [`Hi ${f}, I'm applying for ${forRole}. I'd love to connect in case you're hiring for it.`]
        : c.kind === 'leader' ? [`Hi ${f}, I'm applying for ${forRole}. I'd love to connect and follow what your team is working on.`]
        : [`Hi ${f}, I'm applying for ${forRole} and saw you're on the team. I'd love to connect and hear what the work is really like.`];
      return [...opts, `Hi ${f}, I'm applying to ${co} and would love to connect.`].find((t) => t.length <= LIMIT) ?? opts[0];
    }
    if (kind === 'message') return (c.kind === 'manager' ? o.managerAfter : o.peerAsk) || `Thanks for connecting, ${f}. I'm applying for ${forRole}. What does the team look for that the posting doesn't say?`;
    if (kind === 'referral') return `Hi ${f}, thanks again for your help. ${['submitted', 'verify'].includes(job?.stage) ? `I've applied for ${forRole}` : `I'm about to apply for ${forRole}`}. Would you be comfortable referring me? If not, no problem at all.`;
    if (kind === 'nudge') return o.followUp || `Hi ${f}, following up on my note about ${forRole}. Even a one-line answer would help, and no rush if it's a busy week.`;
    if (kind === 'thanks') return `Thank you for referring me, ${f}. I appreciate it, and I'll let you know how it goes.`;
    return '';
  }
  function introDraft(e, job) {
    const co = list([...new Set(e.open.map((c) => c.company))]), role = shortRole(job?.title);
    return `Hi ${first(e.name)}, I'm applying ${role ? `for the ${role} role at` : 'to'} ${co} and saw you know ${list(e.open.slice(0, 3).map((c) => c.name))}. Would you be open to introducing us? I can send you a short note to forward.`;
  }

  /* Search across names, titles, companies, career history, schools and people in common. */
  function match(c, q) {
    const words = plain(q).split(' ').filter(Boolean); if (!words.length) return { hit: true, why: '' };
    const main = plain([c.name, c.title, c.company, c.forRole, KIND[c.kind]].join(' '));
    const past = (c.profile?.experience ?? []).map((x) => [plain([x.title, x.org].join(' ')), `${x.title ? x.title + ' at ' : 'Worked at '}${x.org}${x.dates ? ', ' + x.dates : ''}`]);
    const school = (c.profile?.education ?? []).map((x) => [plain([x.school, x.credential].join(' ')), `Studied at ${x.school}`]);
    const mut = (c.mutuals ?? []).map((n) => [plain(n), `Knows ${n}`]);
    const has = (t, w) => (' ' + t).includes(' ' + w);
    const extra = [...past, ...school, ...mut];
    if (!words.every((w) => has(main, w) || extra.some(([t]) => has(t, w)))) return { hit: false, why: '' };
    const need = words.filter((w) => !has(main, w));
    return { hit: true, why: need.length ? extra.find(([t]) => need.some((w) => has(t, w)))?.[1] ?? '' : '' };
  }

  /* LinkedIn searches that open in the person's own account. Nothing is read or sent automatically. */
  const linkedin = (words, firstDegree) => 'https://www.linkedin.com/search/results/people/?keywords=' + encodeURIComponent(words.trim()) + (firstDegree ? '&network=' + encodeURIComponent('["F"]') : '');
  function shortcuts(company, jobs, background) {
    const role = shortRole(jobs?.[0]?.title);
    const sales = /sales|business development|account exec|sdr|bdr/i.test(role);
    return [
      ['Recruiters', `${company} recruiter`], [sales ? 'Sales managers' : 'Team managers', sales ? `${company} sales development manager` : `${company} ${role} manager`],
      ...(role ? [[`People in the same role`, `${company} ${role}`]] : []),
      ...(background?.schools ?? []).slice(0, 1).map((s) => [`${s} alumni`, `${company} ${s}`]),
      ...(background?.orgs ?? []).flatMap((o) => String(o).split(/[()]/).map((x) => x.trim()).filter(Boolean).slice(0, 1)).slice(0, 4).map((o) => [`Used to work at ${o}`, `${company} ${o}`]),
    ].map(([label, words]) => ({ label, url: linkedin(words) }));
  }
  function nameFromLink(url) {
    const m = String(url ?? '').match(/linkedin\.com\/in\/([^/?#]+)/i); if (!m) return '';
    let s; try { s = decodeURIComponent(m[1]); } catch { return ''; }
    return s.split('-').filter((w) => w && !/\d/.test(w)).slice(0, 4).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  }

  /* Career history from text the person pastes: either the Experience section of a profile, or "Title, Company, Years" lines. */
  const DATES = /^((?:[A-Z][a-z]{2,8}\.?\s)?\d{4}\s*[-–—]\s*(?:Present|(?:[A-Z][a-z]{2,8}\.?\s)?\d{4}))(?:\s*[·•].*)?$/;
  const SPAN = /^(?:(?:Full-time|Part-time|Contract|Internship|Freelance|Self-employed|Permanent|Seasonal|Apprenticeship)\s*[·•]\s*)?\d+\s+(?:yrs?|mos?)(?:\s+\d+\s+mos?)?$/i;
  const TYPE = /\s*[·•]\s*(Full-time|Part-time|Contract|Internship|Freelance|Self-employed|Permanent|Seasonal|Apprenticeship).*$/i;
  function parseHistory(text) {
    const L = []; for (const raw of String(text ?? '').split(/\r?\n/)) { const t = raw.replace(/\s+/g, ' ').trim(); if (t && t !== L.at(-1)) L.push(t); }
    const out = [];
    if (L.some((l) => DATES.test(l))) {
      let group = '';
      L.forEach((l, i) => {
        if (SPAN.test(l) && i) { group = L[i - 1]; return; }
        const d = l.match(DATES); if (!d || !i) return;
        const above = L[i - 1];
        const typed = TYPE.test(above);
        if (typed && L[i - 2]) { group = ''; out.push({ title: L[i - 2], org: above.replace(TYPE, ''), dates: d[1] }); }
        else if (group) out.push({ title: above.replace(TYPE, ''), org: group, dates: d[1] });
        else if (L[i - 2]) out.push({ title: L[i - 2], org: above, dates: d[1] });
      });
      if (out.length) return out.slice(0, 15);
    }
    for (const l of L) {
      const p = l.split(/\s*[,|\t]\s*|\s+at\s+/).filter(Boolean); if (p.length < 2) continue;
      const when = /\d{4}/.test(p.at(-1)) && p.length > 2 ? p.pop() : '';
      out.push({ title: p[0], org: p.slice(1).join(', '), dates: when });
    }
    return out.slice(0, 15);
  }

  globalThis.hyroPeople = { plain, first, initials, list, hue, state, STEPS, KIND, nextAction, inCommon, commonText, connectors, companies, rank, moves, shortRole, draft, introDraft, match, linkedin, shortcuts, nameFromLink, parseHistory, LIMIT };
})();
