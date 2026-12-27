/**
 * KaiNotes Share: the file format KaiNotes uses to pass selected notes to other KaiHub apps, for
 * example to KaiPresent to turn meeting or research notes into a slide outline.
 *
 * A file is plain JSON, made on the person's device from the notes they chose and opened by them
 * in another app, so nothing is uploaded to a shared server and nothing else leaves KaiNotes.
 * Readers must check every file with `parseNotesFile` before using it: the file comes from outside.
 *
 * No dependencies, no network, no DOM.
 */

export const KAINOTES_FORMAT = 'kaihub-notes';
export const KAINOTES_VERSION = 1;
export const KAINOTES_EXTENSION = '.kainotes.json';
export const MAX_FILE_CHARS = 1_000_000;
export const MAX_NOTES = 50;
export const MAX_NOTE_CHARS = 40_000;

export interface SharedNote { id: string; title: string; /** Plain text or Markdown. */ text: string; tags: string[]; updatedAt: number }
export interface NotesFile { format: typeof KAINOTES_FORMAT; version: number; createdAt: number; createdBy: string; notes: SharedNote[] }

export function cleanText(v: unknown, max: number, multiline = false): string {
  if (typeof v !== 'string') return '';
  const s = multiline ? v.replace(/\r\n?/g, '\n').replace(/\p{Cc}/gu, (ch) => (ch === '\n' || ch === '\t' ? ch : '')) : v.replace(/\p{Cc}/gu, ' ');
  return s.replace(/<[^>]*>/g, '').replace(/[<>]/g, '').trim().slice(0, max);
}

/** Checks a KaiNotes Share file (text or parsed JSON). Throws a plain message when it is not one. */
export function parseNotesFile(input: unknown): { file: NotesFile; warnings: string[] } {
  let v = input;
  if (typeof v === 'string') {
    if (v.length > MAX_FILE_CHARS) throw new Error('This file is too large to be a KaiNotes Share file.');
    try { v = JSON.parse(v); } catch { throw new Error('This file is not a KaiNotes Share file (it is not readable JSON).'); }
  }
  if (!v || typeof v !== 'object' || (v as Record<string, unknown>).format !== KAINOTES_FORMAT) throw new Error('This file is not a KaiNotes Share file.');
  const o = v as Record<string, unknown>;
  const version = Number(o.version);
  if (!Number.isInteger(version) || version < 1) throw new Error('This KaiNotes Share file has no valid version.');
  if (version > KAINOTES_VERSION) throw new Error('This KaiNotes Share file was made by a newer app. Update this app to open it.');
  const warnings: string[] = [];
  const raw = Array.isArray(o.notes) ? o.notes : [];
  if (raw.length > MAX_NOTES) warnings.push(`Only the first ${MAX_NOTES} notes were read.`);
  const notes: SharedNote[] = [];
  raw.slice(0, MAX_NOTES).forEach((n, i) => {
    if (!n || typeof n !== 'object') return;
    const r = n as Record<string, unknown>;
    const text = cleanText(r.text, MAX_NOTE_CHARS, true);
    if (typeof r.text === 'string' && r.text.length > MAX_NOTE_CHARS) warnings.push(`Note ${i + 1} is long; only its first ${MAX_NOTE_CHARS.toLocaleString('en-GB')} characters were read.`);
    const title = cleanText(r.title, 160) || text.split('\n')[0].replace(/^#+\s*/, '').slice(0, 80) || `Note ${i + 1}`;
    if (!text && !cleanText(r.title, 160)) return;
    notes.push({
      id: cleanText(r.id, 64) || `n${i + 1}`, title, text,
      tags: Array.isArray(r.tags) ? r.tags.map((t) => cleanText(t, 40)).filter(Boolean).slice(0, 20) : [],
      updatedAt: typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : 0,
    });
  });
  if (!notes.length) throw new Error('This KaiNotes Share file has no notes in it.');
  return { file: { format: KAINOTES_FORMAT, version, createdAt: typeof o.createdAt === 'number' ? o.createdAt : 0, createdBy: cleanText(o.createdBy, 80), notes }, warnings };
}

export type TextBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[]; tasks: boolean[] }
  | { kind: 'table'; rows: string[][] }
  | { kind: 'quote'; text: string };

const inline = (s: string) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|\*|_|`|~~)(.+?)\1/g, '$2').trim();

/**
 * Plain text or Markdown as blocks: headings (#), bullet and numbered lists (with [ ] / [x] tasks
 * noted), tables (| a | b |), quotations (>) and paragraphs. A line ending in ":" followed by a
 * list is treated as a heading, as people often write notes that way.
 */
export function textBlocks(text: string): TextBlock[] {
  const out: TextBlock[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let para: string[] = [];
  const flush = () => { if (para.length) { const t = inline(para.join(' ')); if (t) out.push({ kind: 'paragraph', text: t }); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) { flush(); continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { flush(); out.push({ kind: 'heading', level: h[1].length, text: inline(h[2]) }); continue; }
    if (/^\|.*\|$/.test(line)) {
      flush();
      const rows: string[][] = [];
      for (; i < lines.length && /^\|.*\|$/.test(lines[i].trim()); i++) {
        const cells = lines[i].trim().slice(1, -1).split('|').map((c) => inline(c));
        if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
        rows.push(cells);
      }
      i--;
      if (rows.length) out.push({ kind: 'table', rows });
      continue;
    }
    if (/^>\s?/.test(line)) { flush(); out.push({ kind: 'quote', text: inline(line.replace(/^>\s?/, '')) }); continue; }
    const li = /^(?:[-*•+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      flush();
      const prev = out[out.length - 1];
      const task = /^\[( |x|X)\]\s*/.exec(li[1]);
      const item = inline(task ? li[1].slice(task[0].length) : li[1]);
      if (prev && prev.kind === 'list') { prev.items.push(item); prev.tasks.push(Boolean(task)); }
      else out.push({ kind: 'list', items: [item], tasks: [Boolean(task)] });
      continue;
    }
    if (/:$/.test(line) && line.length <= 80 && /^(?:[-*•+]|\d+[.)])\s/.test(lines[i + 1]?.trim() ?? '')) { flush(); out.push({ kind: 'heading', level: 3, text: inline(line.slice(0, -1)) }); continue; }
    para.push(line);
  }
  flush();
  return out;
}
