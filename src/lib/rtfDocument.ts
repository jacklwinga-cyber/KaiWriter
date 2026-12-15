/**
 * RTF (Rich Text Format) import and export.
 *
 * Export walks the document's HTML (the same HTML as the web-page export) and writes RTF that
 * Word, LibreOffice, TextEdit and WordPad open: paragraphs and headings (as Word's heading
 * styles), bold, italic, underline, strikethrough, superscript and subscript, alignment,
 * bulleted and numbered lists, tables, links, PNG and JPEG pictures, footnotes, endnotes, page
 * breaks and quotes. A table of contents is written as a Word TOC field.
 *
 * Import reads the same features from RTF written by KaiWriter, Word, LibreOffice or TextEdit
 * and turns them into HTML for htmlToEditorState. Fonts, colours, page layout, comments and
 * pictures in other formats (EMF, WMF) are left out.
 */

// ───────────────────────── Export ─────────────────────────

const PAGE_TEXT_WIDTH = 9638; // twips: A4 with 2.54 cm margins
const PX_TO_TWIPS = 15;
const HEADING_SIZE = [32, 26, 24, 22, 22, 22]; // half-points

export const CP1252: Record<number, number> = { 0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x2c6, 0x89: 0x2030, 0x8a: 0x160, 0x8b: 0x2039, 0x8c: 0x152, 0x8e: 0x17d, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x2dc, 0x99: 0x2122, 0x9a: 0x161, 0x9b: 0x203a, 0x9c: 0x153, 0x9e: 0x17e, 0x9f: 0x178 };
/** Characters the Windows-1252 code page holds, as their byte. */
const TO_CP1252 = new Map<number, number>([
  ...Array.from({ length: 0x60 }, (_, k) => [0xa0 + k, 0xa0 + k] as [number, number]),
  ...Object.entries(CP1252).map(([byte, code]) => [code, Number(byte)] as [number, number]),
]);

/** Text as RTF: escapes, tabs, Windows-1252 characters as \'hh, others as \uN with a "?" fallback. */
export function rtfText(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (ch === '\\' || ch === '{' || ch === '}') out += `\\${ch}`;
    else if (ch === '\t') out += '\\tab ';
    else if (ch === '\n') out += '\\line ';
    else if (code < 0x80) out += ch;
    else if (TO_CP1252.has(code)) out += `\\'${TO_CP1252.get(code)!.toString(16).padStart(2, '0')}`;
    // Anything else as Unicode with a "?" fallback, written as \'3f: Word's own form, which every reader skips correctly.
    else if (code < 0x10000) out += `\\u${code > 32767 ? code - 65536 : code}\\'3f`;
    else {
      const hi = Math.floor((code - 0x10000) / 0x400) + 0xd800;
      const lo = ((code - 0x10000) % 0x400) + 0xdc00;
      out += `\\u${hi - 65536}\\'3f\\u${lo - 65536}\\'3f`;
    }
  }
  return out;
}

interface Fmt { b?: boolean; i?: boolean; u?: boolean; s?: boolean; sup?: boolean; sub?: boolean }

function listTable(): string {
  const level = (kind: 'bullet' | 'number', l: number) => kind === 'bullet'
    ? `{\\listlevel\\levelnfc23\\levelnfcn23\\leveljc0\\levelfollow0\\levelstartat1{\\leveltext\\'01\\u8226 ?;}{\\levelnumbers;}\\fi-360\\li${720 * (l + 1)}}`
    : `{\\listlevel\\levelnfc0\\levelnfcn0\\leveljc0\\levelfollow0\\levelstartat1{\\leveltext\\'02\\'0${l}.;}{\\levelnumbers\\'01;}\\fi-360\\li${720 * (l + 1)}}`;
  const list = (kind: 'bullet' | 'number', id: number) => `{\\list\\listtemplateid${id}${Array.from({ length: 9 }, (_, l) => level(kind, l)).join('')}\\listid${id}}`;
  return `{\\*\\listtable${list('bullet', 1)}${list('number', 2)}}{\\*\\listoverridetable{\\listoverride\\listid1\\listoverridecount0\\ls1}{\\listoverride\\listid2\\listoverridecount0\\ls2}}`;
}

const STYLESHEET = '{\\stylesheet{\\s0\\fs22 Normal;}'
  + HEADING_SIZE.map((size, i) => `{\\s${i + 1}\\sbasedon0\\snext0\\outlinelevel${i}\\b\\fs${size} heading ${i + 1};}`).join('')
  + '{\\s7\\sbasedon0\\snext0\\li720\\ri720\\i\\fs22 Quote;}}';

class RtfWriter {
  out: string[] = [];
  skippedPictures = 0;
  private listCounters: number[] = [];

  block(el: Element, quote = false) {
    const tag = el.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) return this.paragraph(el, { heading: Number(tag[1]) });
    if (tag === 'p') return this.paragraph(el, { quote });
    if (tag === 'blockquote') return this.container(el, true, true);
    if (tag === 'ul' || tag === 'ol') return this.list(el, 0);
    if (tag === 'table') return this.table(el);
    if (tag === 'nav' && el.hasAttribute('data-toc')) return this.toc(el);
    if (tag === 'section' && el.hasAttribute('data-notes')) return; // notes are written as real notes
    if (el.getAttribute('data-page-break') === 'true') { this.out.push('\\page\n'); return; }
    if (tag === 'hr') { this.out.push('\\pard\\plain\\s0\\brdrb\\brdrs\\brdrw10\\brsp20\\fs22\\par\n'); return; }
    return this.container(el, quote, false);
  }

  /** A wrapper: blocks inside are written in turn; loose inline content becomes a paragraph. */
  private container(el: Element, quote: boolean, asQuote: boolean) {
    const hasBlocks = Array.from(el.children).some((c) => isBlock(c));
    if (!hasBlocks) { if (el.textContent?.trim() || el.querySelector('img')) this.paragraph(el, { quote: quote || asQuote }); return; }
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === 1 && isBlock(child as Element)) this.block(child as Element, quote || asQuote);
      else if (child.textContent?.trim()) { const p = el.ownerDocument.createElement('p'); p.append(child.cloneNode(true)); this.paragraph(p, { quote: quote || asQuote }); }
    }
  }

  private paraStart(el: Element, o: { heading?: number; quote?: boolean; inTable?: boolean; list?: { kind: 'bullet' | 'number'; level: number } }): string {
    let s = '\\pard\\plain';
    if (o.heading) s += `\\s${o.heading}\\outlinelevel${o.heading - 1}\\b\\fs${HEADING_SIZE[o.heading - 1]}`;
    else if (o.quote) s += '\\s7\\li720\\ri720\\i\\fs22';
    else s += '\\s0\\fs22';
    if (o.inTable) s += '\\intbl';
    const align = alignmentOf(el);
    if (align) s += align;
    if (o.list) s += `\\ls${o.list.kind === 'bullet' ? 1 : 2}\\ilvl${o.list.level}\\fi-360\\li${720 * (o.list.level + 1)}`;
    return s + ' ';
  }

  private paragraph(el: Element, o: { heading?: number; quote?: boolean; inTable?: boolean; end?: string }) {
    // A trailing line break is the editor's placeholder in an empty paragraph, and invisible otherwise.
    this.out.push(this.paraStart(el, o) + this.inline(el, {}).replace(/(\\line )+$/, '') + (o.end ?? '\\par') + '\n');
  }

  private list(el: Element, level: number) {
    const kind = el.tagName.toLowerCase() === 'ol' ? 'number' : 'bullet';
    this.listCounters[level] = 0;
    for (const li of Array.from(el.children)) {
      if (li.tagName.toLowerCase() !== 'li') continue;
      const nested = Array.from(li.children).filter((c) => /^(ul|ol)$/i.test(c.tagName));
      const own = li.cloneNode(true) as Element;
      for (const n of Array.from(own.children)) if (/^(ul|ol)$/i.test(n.tagName)) n.remove();
      if (own.textContent?.trim() || own.querySelector('img')) {
        this.listCounters[level] = (this.listCounters[level] ?? 0) + 1;
        const label = kind === 'bullet' ? "\\'95" : `${this.listCounters[level]}.`;
        this.out.push(this.paraStart(li, { list: { kind, level } }) + `{\\listtext\\pard\\plain ${label}\\tab}` + this.inline(own, {}) + '\\par\n');
      }
      for (const n of nested) this.list(n, Math.min(8, level + 1));
    }
  }

  private table(el: Element) {
    const cols = Array.from(el.querySelectorAll(':scope > colgroup > col')).map((c) => parseFloat((c as HTMLElement).style.width) || 0);
    for (const row of Array.from(el.querySelectorAll(':scope > tbody > tr, :scope > thead > tr, :scope > tr'))) {
      const cells = Array.from(row.children).filter((c) => /^(td|th)$/i.test(c.tagName));
      if (!cells.length) continue;
      let def = '\\trowd\\trgaph108\\trleft0';
      let x = 0, col = 0;
      const total = cols.reduce((a, b) => a + b, 0);
      for (const cell of cells) {
        const span = Math.max(1, Number(cell.getAttribute('colspan')) || 1);
        let width = 0;
        for (let k = 0; k < span; k += 1) width += total > 0 && cols[col + k] ? cols[col + k] * PX_TO_TWIPS : 0;
        if (!width) width = Math.round((PAGE_TEXT_WIDTH * span) / Math.max(cells.length, cols.length || 1));
        col += span; x += Math.round(width);
        def += `\\clbrdrt\\brdrs\\brdrw10\\clbrdrl\\brdrs\\brdrw10\\clbrdrb\\brdrs\\brdrw10\\clbrdrr\\brdrs\\brdrw10\\cellx${x}`;
      }
      this.out.push(def + '\n');
      for (const cell of cells) {
        const paras = Array.from(cell.children).filter((c) => isBlock(c));
        const blocks = paras.length ? paras : [cell];
        blocks.forEach((p, k) => this.paragraph(p, { inTable: true, end: k === blocks.length - 1 ? '\\cell' : '\\par' }));
      }
      this.out.push('\\row\n');
    }
  }

  /** A table of contents as Word's TOC field; KaiWriter's own settings ride along in a hidden group. */
  private toc(el: Element) {
    const levels = Number(el.getAttribute('data-toc')) || 3;
    const entries = Array.from(el.querySelectorAll('p')).map((p) => {
      const [text, page = ''] = (p.textContent ?? '').split('\t');
      return { level: Number(p.getAttribute('data-level')) || 1, text, anchor: p.getAttribute('data-anchor') || null, page };
    });
    const data = rtfText(JSON.stringify({ levels, entries }));
    const lines = entries.map((e, k) => `\\pard\\plain\\s0\\fs22\\li${360 * (e.level - 1)} ${rtfText(e.text)}\\tab ${rtfText(e.page)}${k === entries.length - 1 ? '' : '\\par'}`).join('\n');
    this.out.push(`{\\field{\\*\\fldinst TOC \\\\o "1-${levels}" \\\\h {\\*\\kwtoc ${data}}}{\\fldrslt ${lines}}}\\par\n`);
  }

  inline(node: Node, fmt: Fmt): string {
    let out = '';
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) { const t = child.textContent ?? ''; if (t) out += run(t, fmt); continue; }
      if (child.nodeType !== 1) continue;
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (isBlock(el)) { out += this.inline(el, fmt); continue; }
      if (tag === 'br') { out += '\\line '; continue; }
      if (tag === 'img') { out += this.picture(el); continue; }
      if (tag === 'sup' && el.hasAttribute('data-note')) {
        const endnote = el.getAttribute('data-note') === 'endnote';
        out += `{\\super\\chftn}{\\footnote${endnote ? '\\ftnalt' : ''}\\pard\\plain\\s0\\fs20{\\super\\chftn} ${rtfText(el.getAttribute('title') ?? '')}}`;
        continue;
      }
      if (tag === 'a') {
        const href = el.getAttribute('href') ?? '';
        const inner = this.inline(el, fmt);
        out += /^(https?:|mailto:|#)/i.test(href)
          ? `{\\field{\\*\\fldinst{HYPERLINK ${href.startsWith('#') ? `\\\\l "${rtfText(href.slice(1).replace(/"/g, ''))}"` : `"${rtfText(href.replace(/"/g, '%22'))}"`}}}{\\fldrslt{${inner}}}}`
          : inner;
        continue;
      }
      const style = el.getAttribute('style') ?? '';
      const next: Fmt = { ...fmt };
      if (tag === 'b' || tag === 'strong' || /font-weight:\s*(bold|[6-9]00)/.test(style)) next.b = true;
      if (tag === 'i' || tag === 'em' || /font-style:\s*italic/.test(style)) next.i = true;
      if (tag === 'u' || /text-decoration[^;]*underline/.test(style)) next.u = true;
      if (tag === 's' || tag === 'strike' || tag === 'del' || /text-decoration[^;]*line-through/.test(style)) next.s = true;
      if (tag === 'sup') next.sup = true;
      if (tag === 'sub') next.sub = true;
      out += this.inline(el, next);
    }
    return out;
  }

  private picture(img: Element): string {
    const m = /^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=\s]+)$/i.exec(img.getAttribute('src') ?? '');
    if (!m) { this.skippedPictures += 1; return ''; }
    const bytes = atob(m[2].replace(/\s+/g, ''));
    let hex = '';
    for (let k = 0; k < bytes.length; k += 1) { hex += bytes.charCodeAt(k).toString(16).padStart(2, '0'); if (k % 64 === 63) hex += '\n'; }
    const w = Math.max(1, Math.round(Number(img.getAttribute('width')) || 300));
    const h = Math.max(1, Math.round(Number(img.getAttribute('height')) || 200));
    return `{\\pict${m[1].toLowerCase() === 'png' ? '\\pngblip' : '\\jpegblip'}\\picw${w}\\pich${h}\\picwgoal${w * PX_TO_TWIPS}\\pichgoal${h * PX_TO_TWIPS}\n${hex}}`;
  }
}

function run(text: string, fmt: Fmt): string {
  const marks = `${fmt.b ? '\\b' : ''}${fmt.i ? '\\i' : ''}${fmt.u ? '\\ul' : ''}${fmt.s ? '\\strike' : ''}${fmt.sup ? '\\super' : ''}${fmt.sub ? '\\sub' : ''}`;
  return marks ? `{${marks} ${rtfText(text)}}` : rtfText(text);
}

const BLOCK_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'table', 'blockquote', 'nav', 'section', 'div', 'figure', 'hr', 'li']);
function isBlock(el: Element): boolean { return BLOCK_TAGS.has(el.tagName.toLowerCase()); }

function alignmentOf(el: Element): string {
  const a = /text-align:\s*(center|right|justify|end)/.exec(el.getAttribute('style') ?? '')?.[1];
  return a === 'center' ? '\\qc' : a === 'right' || a === 'end' ? '\\qr' : a === 'justify' ? '\\qj' : '';
}

/** RTF for a document's body HTML. */
export function htmlToRtf(bodyHtml: string): { rtf: string; skippedPictures: number } {
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${bodyHtml}</body>`, 'text/html');
  const w = new RtfWriter();
  for (const child of Array.from(doc.body.childNodes)) {
    if (child.nodeType === 1) w.block(child as Element);
    else if (child.textContent?.trim()) { const p = doc.createElement('p'); p.textContent = child.textContent; w.block(p); }
  }
  const header = `{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1{\\fonttbl{\\f0\\fswiss\\fcharset0 Calibri;}}{\\colortbl;\\red0\\green0\\blue0;}${STYLESHEET}${listTable()}\n{\\*\\generator KaiWriter;}\\paperw11906\\paperh16838\\margl1440\\margr1440\\margt1440\\margb1440\\viewkind4\n`;
  return { rtf: `${header}${w.out.join('')}}`, skippedPictures: w.skippedPictures };
}

/** RTF for a document (a serialized editor state), read as if all tracked changes were accepted. */
export async function editorStateToRtf(stateJson: unknown): Promise<{ rtf: string; skippedPictures: number }> {
  const { editorStateToHtml } = await import('./markdownDocument');
  const page = editorStateToHtml(stateJson, 'document');
  const body = /<body>([\s\S]*)<\/body>/.exec(page)?.[1] ?? '';
  return htmlToRtf(body);
}

// ───────────────────────── Import ─────────────────────────

const SYMBOLS: Record<string, string> = { emdash: '\u2014', endash: '\u2013', bullet: '\u2022', lquote: '\u2018', rquote: '\u2019', ldblquote: '\u201c', rdblquote: '\u201d', enspace: '\u2002', emspace: '\u2003', qmspace: '\u2005', tab: '\t' };
/** Destinations whose text is not part of the document. */
const SKIP = new Set(['fonttbl', 'colortbl', 'info', 'header', 'headerl', 'headerr', 'headerf', 'footer', 'footerl', 'footerr', 'footerf', 'listtable', 'listoverridetable', 'revtbl', 'rsidtbl', 'generator', 'xmlnstbl', 'themedata', 'colorschememapping', 'latentstyles', 'datastore', 'filetbl', 'pgdsctbl', 'nonshppict', 'objdata', 'pn', 'bkmkstart', 'bkmkend', 'annotation', 'atnid', 'atnauthor', 'mmathPr', 'stylesheet', 'listtext', 'pntext', 'shpinst', 'sp', 'template', 'object', 'macpict', 'wmetafile', 'blipuid']);

interface Field { inst: string; href: string | null; toc: { levels: number; entries: string[]; current: string } | null; kwtoc: string }
interface Note { kind: 'footnote' | 'endnote'; text: string }
interface Pict { type: string; hex: string; w: number; h: number; sx: number; sy: number }
interface State {
  skip: boolean; dest: string; b: boolean; i: boolean; u: boolean; s: boolean; sup: boolean; sub: boolean; uc: number;
  field: Field | null; inInst: boolean; inKwtoc: boolean; href: string | null; toc: Field['toc']; note: Note | null; pict: Pict | null;
  styleDef: { index: number; name: string } | null; listText: { text: string } | null;
}
type Run = { kind: 'text'; text: string; b: boolean; i: boolean; u: boolean; s: boolean; sup: boolean; sub: boolean; href: string | null } | { kind: 'br' } | { kind: 'img'; src: string; w: number; h: number } | { kind: 'note'; note: Note };
interface Para { style: number; outline: number; align: string; inTable: boolean; ls: number; ilvl: number; listText: string; runs: Run[] }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

class RtfReader {
  blocks: string[] = [];
  styles = new Map<number, string>();
  unsupportedPictures = 0;
  para: Para = this.newPara();
  private table: { rows: string[][]; cells: string[]; cellParas: string[] } | null = null;
  private listItems: { ordered: boolean; level: number; html: string }[] = [];

  newPara(): Para { return { style: 0, outline: -1, align: '', inTable: false, ls: 0, ilvl: 0, listText: '', runs: [] }; }

  text(state: State, t: string) {
    if (!t) return;
    if (state.inKwtoc && state.field) { state.field.kwtoc += t; return; }
    if (state.inInst && state.field) { state.field.inst += t; return; }
    if (state.listText) { state.listText.text += t; return; }
    if (state.styleDef) { state.styleDef.name += t; return; }
    if (state.skip) return;
    if (state.note) { state.note.text += t; return; }
    if (state.toc) { state.toc.current += t; return; }
    const last = this.para.runs.at(-1);
    const run = { kind: 'text' as const, text: t, b: state.b, i: state.i, u: state.u, s: state.s, sup: state.sup, sub: state.sub, href: state.href };
    if (last && last.kind === 'text' && last.b === run.b && last.i === run.i && last.u === run.u && last.s === run.s && last.sup === run.sup && last.sub === run.sub && last.href === run.href) last.text += t;
    else this.para.runs.push(run);
  }

  runsHtml(runs: Run[]): string {
    let html = '';
    let k = 0;
    while (k < runs.length) {
      const r = runs[k];
      if (r.kind === 'text' && r.href) {
        let inner = '';
        while (k < runs.length) { const x = runs[k]; if (x.kind !== 'text' || x.href !== r.href) break; inner += this.textHtml(x); k += 1; }
        html += `<a href="${esc(r.href)}">${inner}</a>`;
        continue;
      }
      if (r.kind === 'text') html += this.textHtml(r);
      else if (r.kind === 'br') html += '<br>';
      else if (r.kind === 'img') html += `<img src="${r.src}" width="${r.w}" height="${r.h}" alt="">`;
      else html += `<sup data-note="${r.note.kind}" title="${esc(r.note.text.trim())}">*</sup>`;
      k += 1;
    }
    return html;
  }

  private textHtml(r: Extract<Run, { kind: 'text' }>): string {
    let h = esc(r.text);
    if (r.sup) h = `<sup>${h}</sup>`;
    if (r.sub) h = `<sub>${h}</sub>`;
    if (r.s) h = `<s>${h}</s>`;
    if (r.u) h = `<u>${h}</u>`;
    if (r.i) h = `<i>${h}</i>`;
    if (r.b) h = `<b>${h}</b>`;
    return h;
  }

  /** End of a paragraph (\par, \cell or the end of the file). */
  endPara(state: State | null, kind: 'par' | 'cell') {
    if (state?.toc) { state.toc.entries.push(state.toc.current); state.toc.current = ''; this.para = this.newPara(); return; }
    if (state?.note) { state.note.text += ' '; return; }
    const p = this.para;
    this.para = { ...this.newPara(), style: p.style, outline: p.outline, align: p.align, inTable: p.inTable, ls: p.ls, ilvl: p.ilvl };
    const name = (this.styles.get(p.style) ?? '').toLowerCase();
    const heading = p.outline >= 0 && p.outline < 6 ? p.outline + 1 : Number(/^heading\s*([1-6])$/.exec(name)?.[1] ?? 0) || (name === 'title' ? 1 : 0);
    const isQuote = !heading && /quote/.test(name);
    // Bold headings and italic quotes are the style's look, written out for programs that ignore styles.
    const texts = p.runs.filter((x): x is Extract<Run, { kind: 'text' }> => x.kind === 'text');
    if (heading && !p.inTable && texts.length && texts.every((x) => x.b)) for (const x of texts) x.b = false;
    if (isQuote && !p.inTable && texts.length && texts.every((x) => x.i)) for (const x of texts) x.i = false;
    const content = this.runsHtml(p.runs);
    const style = p.align ? ` style="text-align: ${p.align}"` : '';
    if (p.inTable || kind === 'cell') {
      this.flushList();
      if (!this.table) this.table = { rows: [], cells: [], cellParas: [] };
      this.table.cellParas.push(`<p${style}>${content}</p>`);
      if (kind === 'cell') { this.table.cells.push(this.table.cellParas.join('')); this.table.cellParas = []; }
      return;
    }
    this.flushTable();
    if (p.ls > 0 || p.listText) {
      const ordered = /[0-9a-z]+[.)]/i.test(p.listText.trim()) && !/^[\u2022\u00b7o\u25aa\u25cf\u2013-]$/.test(p.listText.trim());
      this.listItems.push({ ordered, level: p.ilvl, html: content });
      return;
    }
    this.flushList();
    if (heading) this.blocks.push(`<h${heading}${style}>${content}</h${heading}>`);
    else if (isQuote) this.blocks.push(`<blockquote><p${style}>${content}</p></blockquote>`);
    else this.blocks.push(`<p${style}>${content}</p>`);
  }

  endRow() {
    if (!this.table) return;
    if (this.table.cellParas.length) { this.table.cells.push(this.table.cellParas.join('')); this.table.cellParas = []; }
    if (this.table.cells.length) this.table.rows.push(this.table.cells);
    this.table.cells = [];
  }

  flushTable() {
    if (!this.table) return;
    this.endRow();
    const t = this.table;
    this.table = null;
    if (t.rows.length) this.blocks.push(`<table><tbody>${t.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
  }

  flushList() {
    if (!this.listItems.length) return;
    const items = this.listItems;
    this.listItems = [];
    let html = '';
    const open: string[] = [];
    for (const item of items) {
      const level = Math.min(item.level, open.length);
      while (open.length > level + 1) html += `</li></${open.pop()}>`;
      if (open.length === level + 1) {
        const tag = item.ordered ? 'ol' : 'ul';
        if (open[level] !== tag) { html += `</li></${open.pop()}><${tag}>`; open.push(tag); } else html += '</li>';
      } else { const tag = item.ordered ? 'ol' : 'ul'; html += `<${tag}>`; open.push(tag); }
      html += `<li>${item.html}`;
    }
    while (open.length) html += `</li></${open.pop()}>`;
    this.blocks.push(html);
  }

  pageBreak() { this.blocks.push('<div data-page-break="true"></div>'); }

  picture(p: Pict) {
    if (p.type !== 'png' && p.type !== 'jpeg') { this.unsupportedPictures += 1; return; }
    const hex = p.hex.replace(/[^0-9a-f]/gi, '');
    let bin = '';
    for (let k = 0; k + 1 < hex.length; k += 2) bin += String.fromCharCode(parseInt(hex.slice(k, k + 2), 16));
    const w = Math.max(1, Math.round((p.w / PX_TO_TWIPS) * (p.sx / 100)));
    const h = Math.max(1, Math.round((p.h / PX_TO_TWIPS) * (p.sy / 100)));
    this.para.runs.push({ kind: 'img', src: `data:image/${p.type};base64,${btoa(bin)}`, w, h });
  }

  finishToc(field: Field) {
    const toc = field.toc!;
    if (toc.current.trim()) toc.entries.push(toc.current);
    toc.current = '';
    let entries: { level: number; text: string; anchor: string | null; page: string }[] = [];
    let levels = toc.levels;
    try {
      const data = JSON.parse(field.kwtoc) as { levels?: number; entries?: typeof entries };
      if (Array.isArray(data.entries)) entries = data.entries;
      if (data.levels) levels = data.levels;
    } catch {
      entries = toc.entries.filter((e) => e.trim()).map((e) => { const [text, page = ''] = e.split('\t'); return { level: 1, text: text.trim(), anchor: null, page: page.trim() }; });
    }
    this.flushTable();
    this.flushList();
    this.blocks.push(`<nav data-toc="${levels}">${entries.map((e) => `<p data-level="${Number(e.level) || 1}"${e.anchor ? ` data-anchor="${esc(String(e.anchor))}"` : ''}>${esc(`${e.text}\t${e.page}`)}</p>`).join('')}</nav>`);
  }

  finish(): string {
    if (this.para.runs.length) this.endPara(null, 'par');
    this.flushTable();
    this.flushList();
    return this.blocks.join('');
  }
}

/** HTML for an RTF file's body, for htmlToEditorState. */
export function rtfToHtml(rtf: string): { html: string; unsupportedPictures: number } {
  if (!/^\s*\{\\rtf/.test(rtf)) throw new Error('This file is not an RTF document.');
  const r = new RtfReader();
  const base: State = { skip: false, dest: '', b: false, i: false, u: false, s: false, sup: false, sub: false, uc: 1, field: null, inInst: false, inKwtoc: false, href: null, toc: null, note: null, pict: null, styleDef: null, listText: null };
  const stack: State[] = [];
  let state: State = { ...base };
  let starred = false;
  let skipChars = 0;
  let pendingHigh = 0;
  let k = 0;
  const n = rtf.length;
  const emit = (t: string) => {
    if (state.pict) { if (!state.skip) state.pict.hex += t; return; }
    if (skipChars > 0) { const drop = Math.min(skipChars, t.length); skipChars -= drop; t = t.slice(drop); }
    r.text(state, t);
  };
  while (k < n) {
    const ch = rtf[k];
    if (ch === '{') { stack.push(state); state = { ...state }; starred = false; k += 1; continue; }
    if (ch === '}') {
      const ended = state;
      state = stack.pop() ?? { ...base };
      if (ended.pict && ended.pict !== state.pict) r.picture(ended.pict);
      if (ended.styleDef && ended.styleDef !== state.styleDef) r.styles.set(ended.styleDef.index, ended.styleDef.name.replace(/;\s*$/, '').trim());
      if (ended.listText && ended.listText !== state.listText) r.para.listText += ended.listText.text;
      if (ended.inInst && !state.inInst && ended.field) {
        const inst = ended.field.inst.trim();
        const link = /^HYPERLINK\s+(?:\\l\s+)?"([^"]*)"/i.exec(inst);
        if (link) ended.field.href = /\\l\s/.test(inst) ? `#${link[1]}` : link[1];
        if (/^TOC\b/i.test(inst)) ended.field.toc = { levels: Number(/\\o\s+"1-(\d)"/.exec(inst)?.[1]) || 3, entries: [], current: '' };
      }
      if (ended.note && ended.note !== state.note) r.para.runs.push({ kind: 'note', note: ended.note });
      if (ended.field && ended.field !== state.field && ended.field.toc) r.finishToc(ended.field);
      k += 1;
      continue;
    }
    if (ch === '\\') {
      const next = rtf[k + 1];
      if (next === undefined) break;
      if (/[a-zA-Z]/.test(next)) {
        let j = k + 1;
        while (j < n && /[a-zA-Z]/.test(rtf[j])) j += 1;
        const word = rtf.slice(k + 1, j);
        let numText = '';
        if (rtf[j] === '-' || /[0-9]/.test(rtf[j] ?? '')) { const m = /^-?\d+/.exec(rtf.slice(j, j + 12)); numText = m?.[0] ?? ''; j += numText.length; }
        if (rtf[j] === ' ') j += 1;
        k = j;
        const param = numText === '' ? null : Number(numText);
        control(word, param);
        continue;
      }
      // Control symbols.
      k += 2;
      if (next === "'") {
        const code = parseInt(rtf.slice(k, k + 2), 16);
        k += 2;
        if (state.pict) continue;
        if (skipChars > 0) { skipChars -= 1; continue; }
        if (!Number.isNaN(code)) r.text(state, String.fromCodePoint(CP1252[code] ?? code));
      } else if (next === '*') starred = true;
      else if (next === '~') emit('\u00a0');
      else if (next === '_') emit('\u2011');
      else if (next === '-') { /* optional hyphen */ }
      else if (next === '\\' || next === '{' || next === '}') emit(next);
      else if (next === '\n' || next === '\r') { if (!state.skip) r.endPara(state, 'par'); }
      continue;
    }
    if (ch === '\r' || ch === '\n') { k += 1; continue; }
    // Plain text up to the next special character.
    let j = k;
    while (j < n && rtf[j] !== '\\' && rtf[j] !== '{' && rtf[j] !== '}' && rtf[j] !== '\r' && rtf[j] !== '\n') j += 1;
    emit(rtf.slice(k, j));
    k = j;
  }
  return { html: r.finish(), unsupportedPictures: r.unsupportedPictures };

  function control(word: string, param: number | null) {
    const wasStarred = starred;
    starred = false;
    const para = r.para;
    switch (word) {
      case 'stylesheet': state.dest = 'stylesheet'; state.skip = true; return;
      case 'fldinst': state.inInst = true; state.skip = true; return;
      case 'fldrslt': state.inInst = false; state.skip = false; if (state.field?.href) state.href = state.field.href; if (state.field?.toc) state.toc = state.field.toc; return;
      case 'field': state.field = { inst: '', href: null, toc: null, kwtoc: '' }; return;
      case 'kwtoc': state.inKwtoc = true; return;
      case 'footnote': if (state.skip) return; state.note = { kind: 'footnote', text: '' }; state.toc = null; return;
      case 'ftnalt': if (state.note) state.note.kind = 'endnote'; return;
      case 'pict': if (state.skip) return; state.pict = { type: '', hex: '', w: 0, h: 0, sx: 100, sy: 100 }; return;
      case 'shppict': return; // Word's picture wrapper: read the \pict inside
      case 'listtext': case 'pntext': state.listText = { text: '' }; return;
    }
    if (state.pict) {
      // A picture's own property groups (LibreOffice writes {\\*\\picprop …}) are not picture data.
      if (wasStarred || SKIP.has(word) || word === 'picprop') { state.skip = true; return; }
      if (word === 'pngblip') state.pict.type = 'png';
      else if (word === 'jpegblip') state.pict.type = 'jpeg';
      else if (word === 'emfblip' || word === 'wmetafile' || word === 'macpict' || word === 'dibitmap' || word === 'wbitmap') state.pict.type = word;
      else if (word === 'picwgoal' && param) state.pict.w = param;
      else if (word === 'pichgoal' && param) state.pict.h = param;
      else if (word === 'picscalex' && param) state.pict.sx = param;
      else if (word === 'picscaley' && param) state.pict.sy = param;
      else if (word === 'bin' && param) k += param;
      return;
    }
    if (state.dest === 'stylesheet' && (word === 's' || word === 'cs' || word === 'ds' || word === 'ts')) {
      if (word === 's' && param !== null) { state.styleDef = { index: param, name: '' }; state.skip = true; }
      return;
    }
    if (wasStarred || SKIP.has(word)) {
      if (word !== 'listtext' && word !== 'pntext') { state.skip = true; state.dest = word; }
      return;
    }
    // Inside a list label or a skipped group, paragraph and character settings belong to that group only.
    if (state.listText || (state.skip && !state.note && !state.toc)) {
      if (state.listText && word in SYMBOLS) emit(SYMBOLS[word]);
      else if (state.listText && word === 'u' && param !== null) { emitCode(param < 0 ? param + 65536 : param); skipChars = state.uc; }
      return;
    }
    switch (word) {
      case 'par': if (!state.skip || state.note || state.toc) r.endPara(state, 'par'); return;
      case 'cell': if (!state.skip) r.endPara(state, 'cell'); return;
      case 'nestcell': if (!state.skip) r.text(state, ' '); return;
      case 'row': if (!state.skip) r.endRow(); return;
      case 'line': if (!state.skip && !state.note && !state.toc) para.runs.push({ kind: 'br' }); else emit(' '); return;
      case 'pagebb': if (!para.runs.length) { r.flushTable(); r.flushList(); r.pageBreak(); } return;
      case 'page': if (!state.skip) { if (para.runs.length) r.endPara(state, 'par'); r.flushTable(); r.flushList(); r.pageBreak(); } return;
      case 'pard': Object.assign(para, { style: 0, outline: -1, align: '', inTable: false, ls: 0, ilvl: 0 }); return;
      case 's': para.style = param ?? 0; return;
      case 'outlinelevel': para.outline = param ?? -1; return;
      case 'intbl': para.inTable = true; return;
      case 'ls': para.ls = param ?? 0; return;
      case 'ilvl': para.ilvl = param ?? 0; return;
      case 'qc': para.align = 'center'; return;
      case 'qr': para.align = 'right'; return;
      case 'qj': para.align = 'justify'; return;
      case 'ql': para.align = ''; return;
      case 'plain': Object.assign(state, { b: false, i: false, u: false, s: false, sup: false, sub: false }); return;
      case 'b': state.b = param !== 0; return;
      case 'i': state.i = param !== 0; return;
      case 'ul': case 'uld': case 'uldb': case 'ulw': case 'ulth': case 'uldash': case 'ulwave': state.u = param !== 0; return;
      case 'ulnone': state.u = false; return;
      case 'strike': case 'striked': state.s = param !== 0; return;
      case 'super': state.sup = true; state.sub = false; return;
      case 'sub': state.sub = true; state.sup = false; return;
      case 'nosupersub': state.sup = false; state.sub = false; return;
      case 'up': state.sup = (param ?? 6) > 0; return;
      case 'uc': state.uc = param ?? 1; return;
      case 'u': {
        if (param === null) return;
        const code = param < 0 ? param + 65536 : param;
        emitCode(code);
        skipChars = state.uc;
        return;
      }
      case 'chftn': return;
    }
    if (word in SYMBOLS) emit(SYMBOLS[word]);
  }

  function emitCode(code: number) {
    // Surrogate pairs arrive as two \u words.
    if (code >= 0xd800 && code < 0xdc00) { pendingHigh = code; return; }
    r.text(state, pendingHigh ? String.fromCharCode(pendingHigh, code) : String.fromCharCode(code));
    pendingHigh = 0;
  }
}
