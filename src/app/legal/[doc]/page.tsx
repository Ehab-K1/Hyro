import { notFound } from 'next/navigation';
import { LEGAL } from '@/legal/content';
import { Brand } from '@/components/Brand';

export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(LEGAL).map((doc) => ({ doc })); }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((\/[\w/-]*|https:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
/** Tiny Markdown subset for our own policy drafts: headings, paragraphs, bullet lists, bold, links. */
function render(md: string) {
  const out: string[] = []; let list = false;
  for (const raw of md.split('\n')) {
    const l = raw.trimEnd();
    if (/^- /.test(l)) { if (!list) { out.push('<ul>'); list = true; } out.push(`<li>${inline(l.slice(2))}</li>`); continue; }
    if (list) { out.push('</ul>'); list = false; }
    if (!l.trim()) continue;
    const h = l.match(/^(#{1,3}) (.*)$/);
    if (h) out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
    else if (l.startsWith('> ')) out.push(`<p class="draft">${inline(l.slice(2))}</p>`);
    else out.push(`<p>${inline(l)}</p>`);
  }
  if (list) out.push('</ul>');
  return out.join('\n');
}

export default async function Page({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const d = LEGAL[doc];
  if (!d) notFound();
  return <main className="legal"><a href="/app" style={{ textDecoration: 'none', color: 'inherit' }}><Brand /></a><article dangerouslySetInnerHTML={{ __html: render(d.md) }} /></main>;
}
