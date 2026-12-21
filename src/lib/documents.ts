import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const MAX_BYTES = 10 * 1024 * 1024;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export type Sniffed = 'application/pdf' | typeof DOCX | 'image/png' | 'image/jpeg';

/** Identify a file by its bytes, never by its name or the browser's claim. */
export function sniff(buf: Buffer): Sniffed | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50) {
    const z = zipInfo(buf);
    if (z && z.names.includes('[Content_Types].xml') && z.names.includes('word/document.xml')) return DOCX;
  }
  return null;
}

/** Reads the ZIP central directory without inflating anything: entry names and declared sizes. */
export function zipInfo(buf: Buffer): { names: string[]; totalUncompressed: number; entries: number; macros: boolean } | null {
  const min = Math.max(0, buf.length - 65557);
  let eocd = -1;
  for (let i = buf.length - 22; i >= min; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  const entries = buf.readUInt16LE(eocd + 10); let off = buf.readUInt32LE(eocd + 16);
  const names: string[] = []; let total = 0;
  for (let n = 0; n < entries && off + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) return null;
    const usize = buf.readUInt32LE(off + 24), nlen = buf.readUInt16LE(off + 28), xlen = buf.readUInt16LE(off + 30), clen = buf.readUInt16LE(off + 32);
    names.push(buf.subarray(off + 46, off + 46 + nlen).toString('utf8')); total += usize; off += 46 + nlen + xlen + clen;
  }
  return { names, totalUncompressed: total, entries, macros: names.some((x) => /vbaProject\.bin$/i.test(x)) };
}

export type Intake = { id: string; status: string; mime: Sniffed; textChars: number; warning?: string };

/**
 * Stores an upload privately in quarantine, then extracts plain text only.
 * Hyro has no malware scanner yet, so files are never marked "clean": they stay `text_extracted`
 * (text was read; the file itself is only ever downloaded back to its owner, as an attachment).
 */
export async function intake(userId: string, kind: string, name: string, buf: Buffer): Promise<Intake> {
  if (!buf.length || buf.length > MAX_BYTES) throw Object.assign(new Error('Files must be under 10 MB'), { status: 413 });
  const mime = sniff(buf);
  if (!mime) throw Object.assign(new Error('Upload a PDF, a Word (.docx) file, or a PNG/JPEG image'), { status: 415 });
  const a = supabaseAdmin(); const id = randomUUID(); const path = `${userId}/${id}`;
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const up = await a.storage.from('documents').upload(path, buf, { contentType: mime, upsert: false });
  if (up.error) throw new Error('Could not store the file');
  const ins = await a.from('documents').insert({ id, user_id: userId, kind, storage_path: path, original_name: name.slice(0, 255), mime, size_bytes: buf.length, sha256, status: 'processing', scan_status: 'not_scanned' } as never);
  if (ins.error) { await a.storage.from('documents').remove([path]); throw new Error('Could not record the file'); }

  let text = ''; let status = 'text_extracted'; let warning: string | undefined;
  try {
    if (mime === DOCX) {
      const z = zipInfo(buf)!;
      if (z.entries > 2000 || z.totalUncompressed > 60 * 1024 * 1024) throw new Error('This Word file expands to an unsafe size');
      if (z.macros) warning = 'The file contains macros; they were ignored.';
      const mammoth = await import('mammoth');
      text = (await mammoth.extractRawText({ buffer: buf })).value;
    } else if (mime === 'application/pdf') {
      const { extractText, getDocumentProxy } = await import('unpdf');
      const pdf = await getDocumentProxy(new Uint8Array(buf), { isEvalSupported: false, disableFontFace: true } as never);
      if (pdf.numPages > 30) throw new Error('PDFs over 30 pages are not accepted');
      text = (await extractText(pdf, { mergePages: true })).text as string;
    }
    text = text.replace(/\u0000/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').slice(0, 60000);
  } catch (e) {
    status = 'rejected'; warning = (e as Error).message || 'Could not read this file';
  }
  await a.from('documents').update({ status, extracted_text: text || null } as never).eq('id', id).eq('user_id', userId);
  return { id, status, mime, textChars: text.length, warning };
}

export async function documentText(userId: string, id: string) {
  const { data } = await supabaseAdmin().from('documents').select('extracted_text,status').eq('id', id).eq('user_id', userId).maybeSingle();
  const d = data as { extracted_text: string | null; status: string } | null;
  if (!d || d.status !== 'text_extracted') return null;
  return d.extracted_text;
}

/** A 60-second link that downloads (never renders inline) the owner's own file. */
export async function signedDownload(userId: string, id: string) {
  const a = supabaseAdmin();
  const { data } = await a.from('documents').select('storage_path,original_name,status').eq('id', id).eq('user_id', userId).maybeSingle();
  const d = data as { storage_path: string; original_name: string; status: string } | null;
  if (!d || d.status === 'deleted') return null;
  const s = await a.storage.from('documents').createSignedUrl(d.storage_path, 60, { download: d.original_name || 'document' });
  return s.data?.signedUrl ?? null;
}

export async function removeDocument(userId: string, id: string) {
  const a = supabaseAdmin();
  const { data } = await a.from('documents').select('storage_path').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!data) return false;
  await a.storage.from('documents').remove([(data as { storage_path: string }).storage_path]);
  await a.from('documents').update({ status: 'deleted', extracted_text: null, deleted_at: new Date().toISOString() } as never).eq('id', id).eq('user_id', userId);
  return true;
}
