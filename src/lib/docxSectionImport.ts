/**
 * Word sections: section breaks, and each section's orientation, margins,
 * columns, header, footer and page numbering.
 *
 * Word keeps a section's settings (w:sectPr) in the last paragraph of the
 * section, and the last section's at the end of the body. Before conversion,
 * that paragraph gets a marker; afterwards a section break node takes its
 * place, holding the settings of the section after it.
 */
import { normalizeSectionSettings, type SectionBreakInfo, type SectionSettings, type SectionStart } from './sections';
import { wordPageLayout } from './pageLayout';
import { isPageNumberFormat } from './headerFooter';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MARK = (k: number) => `⁣KW-SECT:${k}⁣`;

const attr = (el: Element | null | undefined, name: string) => el?.getAttributeNS(W_NS, name) ?? el?.getAttribute(`w:${name}`) ?? null;
const childOf = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).find((c) => c.localName === local) ?? null : null);

/** A section's own settings, as read from its w:sectPr. */
export interface WordSection {
  start: SectionStart;
  settings: SectionSettings & { headerText?: string; footerText?: string };
}

/** Header or footer text, with page-number fields as {page} and {pages}. */
export function headerFooterText(xml: string): string {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const lines: string[] = [];
  for (const p of Array.from(doc.getElementsByTagNameNS(W_NS, 'p'))) {
    if (p.parentElement && p.parentElement.localName !== 'hdr' && p.parentElement.localName !== 'ftr') continue;
    let line = '';
    let instr = '';
    let skipping = false;
    const field = (code: string) => (/^\s*(NUMPAGES|SECTIONPAGES)\b/i.test(code) ? '{pages}' : /^\s*PAGE\b/i.test(code) ? '{page}' : /^\s*TITLE\b/i.test(code) ? '{title}' : /^\s*(DATE|CREATEDATE|SAVEDATE|PRINTDATE|TIME)\b/i.test(code) ? '{date}' : null);
    const walk = (el: Element) => {
      for (const c of Array.from(el.children)) {
        const n = c.localName;
        if (n === 'fldSimple') {
          const token = field(attr(c, 'instr') ?? '');
          if (token) line += token; else walk(c);
        } else if (n === 'fldChar') {
          const type = attr(c, 'fldCharType');
          if (type === 'begin') instr = '';
          else if (type === 'separate') { const token = field(instr); if (token) { line += token; skipping = true; } }
          else if (type === 'end') { if (!skipping) { const token = field(instr); if (token && !line.endsWith(token)) line += token; } skipping = false; instr = ''; }
        } else if (n === 'instrText') instr += c.textContent ?? '';
        else if (n === 't') { if (!skipping) line += c.textContent ?? ''; }
        else if (n === 'tab') { if (!skipping) line += '\t'; }
        else if (n !== 'pPr' && n !== 'rPr') walk(c);
      }
    };
    walk(p);
    // Centred or right-aligned text sits in the centre or right part (Word's header tab stops).
    const jc = attr(childOf(childOf(p, 'pPr'), 'jc'), 'val');
    const text = line.replace(/^ +| +$/g, '').replace(/[\t ]+$/, '');
    if (text.trim()) lines.push(text.includes('\t') ? text : jc === 'center' ? `\t${text}` : jc === 'right' || jc === 'end' ? `\t\t${text}` : text);
  }
  return lines.join('\n');
}

/** Each w:sectPr in order (paragraph ones, then the body's), and the document with section markers. */
export function readWordSections(documentXml: string, rels: string | undefined, parts: Map<string, string>): { sections: WordSection[]; xml: string | null } {
  const doc = new DOMParser().parseFromString(documentXml, 'application/xml');
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!body) return { sections: [], xml: null };
  const targets = new Map<string, string>();
  if (rels) {
    const r = new DOMParser().parseFromString(rels, 'application/xml');
    for (const rel of Array.from(r.getElementsByTagName('Relationship'))) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) targets.set(id, `word/${target.replace(/^\/?word\//, '').replace(/^\.\//, '')}`);
    }
  }
  const textOf = (ref: Element | undefined): string | undefined => {
    if (!ref) return undefined;
    const id = ref.getAttributeNS(R_NS, 'id') ?? ref.getAttribute('r:id');
    const xml = id ? parts.get(targets.get(id) ?? '') : undefined;
    if (xml === undefined) return undefined;
    try { return headerFooterText(xml); } catch { return undefined; }
  };
  const all = Array.from(doc.getElementsByTagNameNS(W_NS, 'sectPr')).filter((s) => {
    const parent = s.parentElement;
    return parent === body || (parent?.localName === 'pPr' && parent.parentElement?.parentElement === body);
  });
  const sections: WordSection[] = all.map((s) => {
    const size = childOf(s, 'pgSz');
    const width = Number(attr(size, 'w'));
    const height = Number(attr(size, 'h'));
    const settings: WordSection['settings'] = {};
    if (width && height) {
      const page = wordPageLayout(width, height, childOf(s, 'pgMar') ?? undefined);
      settings.pageSize = page.pageSize;
      settings.orientation = attr(size, 'orient') === 'landscape' || width > height ? 'Landscape' : 'Portrait';
      settings.margins = page.margins;
      if (page.customMargins) settings.customMargins = page.customMargins;
    }
    const cols = Number(attr(childOf(s, 'cols'), 'num'));
    settings.columns = cols >= 2 ? Math.min(3, cols) : 1;
    const refs = (kind: string) => Array.from(s.children).filter((c) => c.localName === kind);
    const header = textOf(refs('headerReference').find((r) => (attr(r, 'type') ?? 'default') === 'default'));
    const footer = textOf(refs('footerReference').find((r) => (attr(r, 'type') ?? 'default') === 'default'));
    if (header !== undefined) settings.headerText = header;
    if (footer !== undefined) settings.footerText = footer;
    const titlePg = childOf(s, 'titlePg');
    if (titlePg && !/^(0|false|off)$/i.test(attr(titlePg, 'val') ?? '')) {
      settings.differentFirstPage = true;
      settings.firstHeaderText = textOf(refs('headerReference').find((r) => attr(r, 'type') === 'first')) ?? '';
      settings.firstFooterText = textOf(refs('footerReference').find((r) => attr(r, 'type') === 'first')) ?? '';
    }
    const evenHeader = textOf(refs('headerReference').find((r) => attr(r, 'type') === 'even'));
    const evenFooter = textOf(refs('footerReference').find((r) => attr(r, 'type') === 'even'));
    if (evenHeader !== undefined) settings.evenHeaderText = evenHeader;
    if (evenFooter !== undefined) settings.evenFooterText = evenFooter;
    const fmt = attr(childOf(s, 'pgNumType'), 'fmt');
    if (isPageNumberFormat(fmt) && fmt !== 'decimal') settings.pageNumberFormat = fmt;
    const start = Number(attr(childOf(s, 'pgNumType'), 'start'));
    if (attr(childOf(s, 'pgNumType'), 'start') !== null && Number.isInteger(start)) settings.pageNumberStart = start;
    return { start: attr(childOf(s, 'type'), 'val') === 'continuous' ? 'continuous' : 'nextPage', settings };
  });
  // Mark the last paragraph of every section but the last.
  let marked = 0;
  all.forEach((s) => {
    if (s.parentElement === body) return;
    const p = s.parentElement!.parentElement!;
    const r = doc.createElementNS(W_NS, 'w:r');
    const t = doc.createElementNS(W_NS, 'w:t');
    t.setAttribute('xml:space', 'preserve');
    t.textContent = MARK(marked++);
    r.appendChild(t);
    p.appendChild(r);
  });
  return { sections, xml: marked ? new XMLSerializer().serializeToString(doc) : null };
}

/** What each section break holds: how the next section starts and what it changes. */
export function sectionBreaks(sections: WordSection[]): SectionBreakInfo[] {
  const out: SectionBreakInfo[] = [];
  for (let k = 1; k < sections.length; k++) {
    const prev = sections[k - 1].settings;
    const cur = sections[k].settings;
    const changed: Record<string, unknown> = {};
    for (const key of ['pageSize', 'orientation', 'margins', 'columns'] as const) if (cur[key] !== undefined && cur[key] !== prev[key]) changed[key] = cur[key];
    if (cur.margins === 'Custom' && JSON.stringify(cur.customMargins) !== JSON.stringify(prev.customMargins)) { changed.margins = 'Custom'; changed.customMargins = cur.customMargins; }
    // A header left out is linked to the previous section's.
    if (cur.headerText !== undefined) changed.headerText = cur.headerText;
    if (cur.footerText !== undefined) changed.footerText = cur.footerText;
    if (cur.evenHeaderText !== undefined) changed.evenHeaderText = cur.evenHeaderText;
    if (cur.evenFooterText !== undefined) changed.evenFooterText = cur.evenFooterText;
    if (cur.pageNumberStart !== undefined) changed.pageNumberStart = cur.pageNumberStart;
    // A different first page and the number format are each section's own in Word.
    if (Boolean(cur.differentFirstPage) !== Boolean(prev.differentFirstPage)) changed.differentFirstPage = Boolean(cur.differentFirstPage);
    if (cur.differentFirstPage) { changed.firstHeaderText = cur.firstHeaderText ?? ''; changed.firstFooterText = cur.firstFooterText ?? ''; }
    if ((cur.pageNumberFormat ?? 'decimal') !== (prev.pageNumberFormat ?? 'decimal')) changed.pageNumberFormat = cur.pageNumberFormat ?? 'decimal';
    out.push({ start: sections[k].start, settings: normalizeSectionSettings(changed) });
  }
  return out;
}

interface JsonNode { type: string; text?: string; children?: JsonNode[]; [key: string]: unknown }

/** Swap the section markers in an editor state for section break nodes. */
export function applySectionMarkers(stateJson: string, breaks: SectionBreakInfo[]): string {
  if (!stateJson.includes('KW-SECT:')) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };
  const re = /⁣KW-SECT:(\d+)⁣/g;
  const take = (n: JsonNode): number[] => {
    const found: number[] = [];
    if (n.type === 'text' && typeof n.text === 'string' && n.text.includes('KW-SECT:')) {
      n.text = n.text.replace(re, (_, k) => { found.push(Number(k)); return ''; });
    }
    for (const c of n.children ?? []) found.push(...take(c));
    if (n.children) n.children = n.children.filter((c) => !(c.type === 'text' && c.text === ''));
    return found;
  };
  const out: JsonNode[] = [];
  for (const block of state.root.children ?? []) {
    const found = take(block);
    const emptyPara = block.type === 'paragraph' && !(block.children ?? []).length;
    if (!found.length || !emptyPara) out.push(block);
    for (const k of found) {
      const br = breaks[k];
      if (br) out.push({ type: 'sectionbreak', version: 1, start: br.start, settings: br.settings });
    }
  }
  state.root.children = out;
  return JSON.stringify(state);
}

/** Word's "Different Odd & Even Pages" is a document setting (w:evenAndOddHeaders in settings.xml). */
export function evenAndOddHeaders(settingsXml: string | undefined | null): boolean {
  if (!settingsXml) return false;
  const doc = new DOMParser().parseFromString(settingsXml, 'application/xml');
  const el = doc.getElementsByTagNameNS(W_NS, 'evenAndOddHeaders')[0];
  return Boolean(el) && !/^(0|false|off)$/i.test(attr(el, 'val') ?? '');
}
