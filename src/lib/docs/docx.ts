import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, LevelFormat, Packer, Paragraph, ShadingType, Tab, Table, TableCell, TableRow,
  TabStopType, TextRun, VerticalAlign, WidthType,
} from 'docx';

// Same layout as Hyro V1's resume and letter builder (ported unchanged).
type Stat = [string, string];
export type Content = {
  label: string;
  candidate: { name: string; signature: string; fileName: string; contact: { text: string; link?: string }[] };
  resume: { headline: string; stats: Stat[]; summary: string; roles: { title: string; org: string; dates: string; desc?: string; bullets: string[] }[]; projects?: { title: string; org: string; dates: string; bullets: string[] }[]; education: { degree: string; school: string; location?: string; detail?: string } | null; skills: [string, string][] };
  letter: { date: string; recipient: string[]; re: string; greeting: string; hook: string[] | null; stats: Stat[]; paragraphs: string[]; closing?: string };
};

const ACC = '1F4E79', INK = '1A1A1A', GRAY = '595959', RULE = 'C9D3DE', BAND = 'EEF3F8', FONT = 'Calibri', PAGE = { width: 12240, height: 15840 };
const ty = (s: unknown) => String(s ?? '').replace(/'/g, '’');
const run = (t: unknown, o: { size?: number; bold?: boolean; italics?: boolean; color?: string; spacing?: number } = {}) =>
  new TextRun({ text: ty(t), font: FONT, size: o.size ?? 21, bold: o.bold, italics: o.italics, color: o.color ?? INK, characterSpacing: o.spacing });

export function buildDocument(c: Content, kind: 'resume' | 'letter') {
  const cand = c.candidate;
  const contactRuns = (size: number) => {
    const k: (TextRun | ExternalHyperlink)[] = [];
    (cand.contact ?? []).forEach((p, i) => {
      if (i) k.push(run('   |   ', { size, color: 'A6A6A6' }));
      const r = run(p.text, { size, color: GRAY });
      k.push(p.link && /^(https|mailto):/.test(p.link) ? new ExternalHyperlink({ link: p.link, children: [r] }) : r);
    });
    return k;
  };
  const rule = { bottom: { style: BorderStyle.SINGLE, size: 8, color: ACC, space: 8 } };
  const head = (h: string | null) => {
    const o = [
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 30 }, children: [run(String(cand.name).toUpperCase(), { size: 40, bold: true, spacing: 40 })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: h ? 50 : 0 }, border: h ? undefined : rule, children: contactRuns(18) }),
    ];
    if (h) o.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, border: rule, children: [run(h, { size: 21, bold: true, color: ACC })] }));
    return o;
  };
  const band = (stats: Stat[], tw: number, o: { pad?: number; num?: number; label?: number } = {}) => {
    const n = stats.length, w = Math.floor(tw / n), none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, gap = { style: BorderStyle.SINGLE, size: 18, color: 'FFFFFF' };
    return new Table({
      width: { size: w * n, type: WidthType.DXA }, columnWidths: Array(n).fill(w),
      borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: gap },
      rows: [new TableRow({ children: stats.map(([num, l]) => new TableCell({
        width: { size: w, type: WidthType.DXA }, shading: { fill: BAND, type: ShadingType.CLEAR, color: 'auto' },
        margins: { top: o.pad ?? 70, bottom: o.pad ?? 70, left: 80, right: 80 }, verticalAlign: VerticalAlign.CENTER,
        children: [
          new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: [run(num, { size: o.num ?? 28, bold: true, color: ACC })] }),
          new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0, line: 228 }, children: [run(l, { size: o.label ?? 16, color: GRAY })] }),
        ],
      })) })],
    });
  };
  const styles = { default: { document: { run: { font: FONT, size: 21, color: INK } } } };

  if (kind === 'resume') {
    const r = c.resume, M = 806, TW = PAGE.width - 2 * M;
    const sec = (t: string) => new Paragraph({ spacing: { before: 150, after: 60 }, keepNext: true, border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: RULE, space: 2 } }, children: [run(t.toUpperCase(), { size: 22, bold: true, color: ACC, spacing: 20 })] });
    const rt = (left: TextRun[], right: string, o: { before?: number } = {}) => new Paragraph({ spacing: { before: o.before ?? 100, after: 10 }, keepNext: true, tabStops: [{ type: TabStopType.RIGHT, position: TW }], children: [...left, new TextRun({ children: [new Tab(), ty(right)], font: FONT, size: 20, italics: true, color: GRAY })] });
    const sep = () => run('   |   ', { size: 22, color: 'A6A6A6' });
    const body = (t: string, o: { after?: number; line?: number; keepNext?: boolean; size?: number; italics?: boolean; color?: string } = {}) => new Paragraph({ spacing: { after: o.after ?? 40, line: o.line ?? 250 }, keepNext: o.keepNext, children: [run(t, { size: o.size ?? 21, italics: o.italics, color: o.color })] });
    const bl = (t: string) => new Paragraph({ numbering: { reference: 'dots', level: 0 }, spacing: { after: 24, line: 248 }, children: [run(t, { size: 21 })] });
    const k: (Paragraph | Table)[] = [...head(r.headline), new Paragraph({ spacing: { after: 40 }, children: [] })];
    if (r.stats?.length) k.push(band(r.stats, TW));
    k.push(sec('Summary'), body(r.summary, { after: 0 }), sec('Experience'));
    r.roles.forEach((x) => { k.push(rt([run(x.title, { bold: true, size: 22 }), sep(), run(x.org, { size: 22, bold: true, color: ACC })], x.dates)); if (x.desc) k.push(body(x.desc, { size: 20, italics: true, color: GRAY, after: 30, keepNext: true })); x.bullets.forEach((b) => k.push(bl(b))); });
    if (r.projects?.length) { k.push(sec('Projects')); r.projects.forEach((x) => { k.push(rt([run(x.title, { bold: true, size: 22 }), sep(), run(x.org, { size: 22, bold: true, color: ACC })], x.dates || '')); x.bullets.forEach((b) => k.push(bl(b))); }); }
    const ed = r.education;
    if (ed) { k.push(sec('Education'), rt([run(ed.degree, { bold: true, size: 22 }), sep(), run(ed.school, { bold: true, size: 22, color: ACC })], ed.location || '', { before: 30 })); if (ed.detail) k.push(body(ed.detail, { size: 20, italics: true, color: GRAY, after: 0 })); }
    if (r.skills?.length) { k.push(sec('Skills')); r.skills.forEach(([l, t]) => k.push(new Paragraph({ spacing: { after: 24, line: 248 }, children: [run(l + ': ', { bold: true, size: 21 }), run(t, { size: 21 })] }))); }
    const numbering = { config: [{ reference: 'dots', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 290, hanging: 200 } }, run: { color: ACC } } }] }] };
    return new Document({ creator: cand.signature, title: `${cand.fileName} Resume - ${c.label}`, styles, numbering, sections: [{ properties: { page: { size: PAGE, margin: { top: 680, bottom: 680, left: M, right: M } } }, children: k }] });
  }
  const l = c.letter, M = 1224, TW = PAGE.width - 2 * M;
  const p = (t: string, o: { before?: number; after?: number; line?: number; bold?: boolean } = {}) => new Paragraph({ spacing: { before: o.before ?? 0, after: o.after ?? 170, line: o.line ?? 276 }, children: [run(t, { size: 22, bold: o.bold })] });
  const k: (Paragraph | Table)[] = [...head(null), p(l.date, { before: 260, after: 200 })];
  (l.recipient || []).forEach((x, i, a) => k.push(p(x, { after: i === a.length - 1 ? 200 : 0, line: 264 })));
  k.push(p('Re: ' + l.re, { bold: true, after: 200 }), p(l.greeting));
  if (l.hook) k.push(new Paragraph({ spacing: { before: 40, after: 200, line: 288 }, indent: { left: 220 }, border: { left: { style: BorderStyle.SINGLE, size: 30, color: ACC, space: 12 } }, children: [run(l.hook[0], { size: 23, bold: true, color: ACC }), run(' ' + (l.hook[1] || ''), { size: 23 })] }));
  if (l.stats?.length) { k.push(band(l.stats, TW, { num: 26, label: 16, pad: 60 })); k.push(p('', { after: 40, line: 200 })); }
  l.paragraphs.forEach((t) => k.push(p(t)));
  k.push(p(l.closing || 'Sincerely,', { after: 380 }), p(cand.signature, { bold: true, after: 0 }));
  return new Document({ creator: cand.signature, title: `${cand.fileName} Cover Letter - ${c.label}`, styles, sections: [{ properties: { page: { size: PAGE, margin: { top: 1008, bottom: 864, left: M, right: M } } }, children: k }] });
}

export const docxBuffer = (c: Content, kind: 'resume' | 'letter') => Packer.toBuffer(buildDocument(c, kind));
export const docxName = (c: Content, kind: 'resume' | 'letter') => `${c.candidate.fileName} ${kind === 'resume' ? 'Resume' : 'Cover Letter'} - ${c.label}.docx`.replace(/[^\w .\-]+/g, '').replace(/\s+/g, ' ');
