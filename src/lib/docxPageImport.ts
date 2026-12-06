/**
 * Page setup from a Word file: paper size, orientation, margins, headers and
 * footers (text, fields and tab-separated left/centre/right parts), different
 * first page, different odd and even pages, page number format and start.
 * mammoth reads none of this.
 */
import {
  PAPER_INCHES,
  normalizePageSetup,
  type HeaderFooterParts,
  type HeaderFooterSet,
  type HeaderFooters,
  type Margins,
  type PageNumberFormat,
  type PageSetup,
  type PageSizeName,
} from './pageSetup';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const attr = (el: Element | null | undefined, name: string, ns = W_NS) => el?.getAttributeNS(ns, name) ?? el?.getAttribute(`w:${name}`) ?? null;
const childOf = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).find((c) => c.localName === local) ?? null : null);
const childrenOf = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).filter((c) => c.localName === local) : []);
const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');

const PRESETS: Array<[Exclude<PageSetup['margins'], 'Custom'>, Margins]> = [
  ['Normal', { top: 1, right: 1, bottom: 1, left: 1 }],
  ['Narrow', { top: 0.5, right: 0.5, bottom: 0.5, left: 0.5 }],
  ['Moderate', { top: 1, right: 0.75, bottom: 1, left: 0.75 }],
  ['Wide', { top: 1.5, right: 1.5, bottom: 1.5, left: 1.5 }],
];

const FORMATS: Record<string, PageNumberFormat> = {
  decimal: 'decimal', lowerRoman: 'lowerRoman', upperRoman: 'upperRoman', lowerLetter: 'lowerLetter', upperLetter: 'upperLetter',
};

/** The paper size nearest to the given one (portrait inches). */
function nearestPaper(width: number, height: number): PageSizeName {
  let best: PageSizeName = 'Letter';
  let bestDiff = Infinity;
  for (const [name, size] of Object.entries(PAPER_INCHES) as Array<[PageSizeName, { width: number; height: number }]>) {
    const diff = Math.abs(size.width - width) + Math.abs(size.height - height);
    if (diff < bestDiff) { bestDiff = diff; best = name; }
  }
  return best;
}

/** Text of a header or footer part, with PAGE/NUMPAGES fields as {page}/{pages}, split at tabs. */
export function headerFooterPartsFromXml(xml: string): HeaderFooterParts | undefined {
  const doc = parse(xml);
  const lines: string[][] = [];
  const aligns: string[] = [];
  for (const p of Array.from(doc.getElementsByTagNameNS(W_NS, 'p'))) {
    const pieces: string[] = [''];
    let inField: string | null = null;
    let fieldShown = false;
    const walk = (el: Element) => {
      for (const node of Array.from(el.children)) {
        const name = node.localName;
        if (name === 'fldSimple') {
          const instr = (attr(node, 'instr') ?? '').trim().split(/\s+/)[0]?.toUpperCase();
          pieces[pieces.length - 1] += instr === 'PAGE' ? '{page}' : instr === 'NUMPAGES' || instr === 'SECTIONPAGES' ? '{pages}' : node.textContent ?? '';
          continue;
        }
        if (name === 'r') {
          for (const rc of Array.from(node.children)) {
            if (rc.localName === 'fldChar') {
              const type = attr(rc, 'fldCharType');
              if (type === 'begin') { inField = ''; fieldShown = false; }
              if (type === 'separate' && inField !== null) {
                const code = inField.trim().split(/\s+/)[0]?.toUpperCase();
                if (code === 'PAGE') { pieces[pieces.length - 1] += '{page}'; fieldShown = true; }
                if (code === 'NUMPAGES' || code === 'SECTIONPAGES') { pieces[pieces.length - 1] += '{pages}'; fieldShown = true; }
              }
              if (type === 'end') { inField = null; fieldShown = false; }
            } else if (rc.localName === 'instrText' && inField !== null) {
              inField += rc.textContent ?? '';
            } else if (rc.localName === 't') {
              // Text inside a field we replaced is the field's last result: skip it.
              if (!fieldShown) pieces[pieces.length - 1] += rc.textContent ?? '';
            } else if (rc.localName === 'tab' || rc.localName === 'ptab') {
              pieces.push('');
            }
          }
          continue;
        }
        if (name === 'hyperlink' || name === 'smartTag' || name === 'sdt' || name === 'sdtContent' || name === 'ins') walk(node);
      }
    };
    walk(p);
    if (pieces.some((t) => t.trim())) { lines.push(pieces); aligns.push(attr(childOf(childOf(p, 'pPr'), 'jc'), 'val') ?? 'left'); }
  }
  if (!lines.length) return undefined;
  // One line: tabs split it into left, centre and right. More lines: kept as one left part each.
  if (lines.length === 1) {
    const [a = '', b = ''] = lines[0];
    const pieces = lines[0];
    const parts: HeaderFooterParts = {};
    // A paragraph without tabs goes where it's aligned; with Word's Header style one tab
    // reaches the centre stop and two the right stop.
    if (pieces.length === 1) {
      const align = aligns[0];
      parts[align === 'center' ? 'center' : align === 'right' || align === 'end' ? 'right' : 'left'] = a.trim();
    } else if (pieces.length === 2) { if (a.trim()) parts.left = a.trim(); if (b.trim()) parts.center = b.trim(); }
    else { if (a.trim()) parts.left = a.trim(); if (b.trim()) parts.center = b.trim(); if (pieces.slice(2).join(' ').trim()) parts.right = pieces.slice(2).join(' ').trim(); }
    return Object.keys(parts).length ? parts : undefined;
  }
  return { left: lines.map((l) => l.join(' ').trim()).filter(Boolean).join(' · ') };
}

interface ZipLike { file(name: string): { async(type: 'string'): Promise<string> } | null }

/** Page setup from word/document.xml (the last section) and its header/footer parts. */
export async function readDocxPageSetup(zip: ZipLike): Promise<PageSetup | null> {
  const documentXml = await zip.file('word/document.xml')?.async('string');
  if (!documentXml) return null;
  const doc = parse(documentXml);
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
  const sectPr = childOf(body, 'sectPr');
  if (!sectPr) return null;
  const setup: Partial<PageSetup> = {};

  const pgSz = childOf(sectPr, 'pgSz');
  if (pgSz) {
    const w = Number(attr(pgSz, 'w')) / 1440;
    const h = Number(attr(pgSz, 'h')) / 1440;
    if (w > 0 && h > 0) {
      const landscape = attr(pgSz, 'orient') === 'landscape' || w > h;
      setup.orientation = landscape ? 'Landscape' : 'Portrait';
      setup.pageSize = nearestPaper(Math.min(w, h), Math.max(w, h));
    }
  }
  const pgMar = childOf(sectPr, 'pgMar');
  if (pgMar) {
    const inch = (name: string) => Math.round((Number(attr(pgMar, name)) / 1440) * 100) / 100;
    const m: Margins = { top: Math.abs(inch('top')), right: inch('right'), bottom: Math.abs(inch('bottom')), left: inch('left') };
    if ([m.top, m.right, m.bottom, m.left].every((v) => Number.isFinite(v) && v >= 0)) {
      const preset = PRESETS.find(([, p]) => Math.abs(p.top - m.top) < 0.02 && Math.abs(p.right - m.right) < 0.02 && Math.abs(p.bottom - m.bottom) < 0.02 && Math.abs(p.left - m.left) < 0.02);
      if (preset) setup.margins = preset[0];
      else { setup.margins = 'Custom'; setup.customMargins = m; }
    }
  }
  const pgNumType = childOf(sectPr, 'pgNumType');
  if (pgNumType) {
    const fmt = FORMATS[attr(pgNumType, 'fmt') ?? ''];
    if (fmt && fmt !== 'decimal') setup.pageNumberFormat = fmt;
    const start = Number(attr(pgNumType, 'start'));
    if (attr(pgNumType, 'start') !== null && Number.isFinite(start)) setup.pageNumberStart = start;
  }
  const background = attr(childOf(doc.documentElement, 'background'), 'color');
  if (background && /^[0-9a-f]{6}$/i.test(background) && background.toUpperCase() !== 'FFFFFF') setup.pageColor = `#${background.toUpperCase()}`;
  const pgBorders = childOf(sectPr, 'pgBorders');
  const top = childOf(pgBorders, 'top') ?? childOf(pgBorders, 'left');
  if (top) {
    const val = attr(top, 'val') ?? 'single';
    const style = val === 'double' ? 'double' : /dash/i.test(val) ? 'dashed' : /dot/i.test(val) ? 'dotted' : val === 'none' || val === 'nil' ? null : 'single';
    const color = attr(top, 'color');
    if (style) setup.pageBorder = { style, width: Math.max(0.25, Number(attr(top, 'sz') ?? 4) / 8), color: color && /^[0-9a-f]{6}$/i.test(color) ? `#${color.toUpperCase()}` : '#000000' };
  }
  const lnNumType = childOf(sectPr, 'lnNumType');
  if (lnNumType) setup.lineNumbers = attr(lnNumType, 'restart') === 'continuous' ? 'continuous' : attr(lnNumType, 'restart') === 'newPage' || !attr(lnNumType, 'restart') ? 'page' : 'continuous';
  setup.differentFirstPage = Boolean(childOf(sectPr, 'titlePg')) && attr(childOf(sectPr, 'titlePg'), 'val') !== '0' && attr(childOf(sectPr, 'titlePg'), 'val') !== 'false';
  const settingsXml = await zip.file('word/settings.xml')?.async('string');
  if (settingsXml && /<w:autoHyphenation(\s[^>]*)?\/?>/.test(settingsXml) && !/<w:autoHyphenation w:val="(0|false)"/.test(settingsXml)) setup.hyphenation = true;
  setup.differentOddEven = Boolean(settingsXml && /<w:evenAndOddHeaders(\s[^>]*)?\/?>/.test(settingsXml) && !/<w:evenAndOddHeaders w:val="(0|false)"/.test(settingsXml));

  // Header and footer parts, through the document's relationships.
  const relsXml = await zip.file('word/_rels/document.xml.rels')?.async('string');
  const targets = new Map<string, string>();
  if (relsXml) {
    for (const rel of Array.from(parse(relsXml).getElementsByTagName('Relationship'))) {
      targets.set(rel.getAttribute('Id') ?? '', `word/${(rel.getAttribute('Target') ?? '').replace(/^\/?word\//, '')}`);
    }
  }
  const sets: Record<'default' | 'first' | 'even', HeaderFooterSet> = { default: {}, first: {}, even: {} };
  for (const [tag, where] of [['headerReference', 'header'], ['footerReference', 'footer']] as const) {
    for (const ref of childrenOf(sectPr, tag)) {
      const type = (attr(ref, 'type') ?? 'default') as 'default' | 'first' | 'even';
      const id = ref.getAttributeNS(R_NS, 'id') ?? ref.getAttribute('r:id') ?? '';
      const target = targets.get(id);
      const xml = target ? await zip.file(target)?.async('string') : undefined;
      if (xml && where === 'header' && !setup.watermark) {
        const mark = xml.match(/<v:textpath\b[^>]*\bstring="([^"]*)"/);
        if (mark) {
          const shape = xml.slice(0, mark.index).match(/<v:shape\b[^>]*>(?![\s\S]*<v:shape\b)/)?.[0] ?? '';
          const fill = shape.match(/fillcolor="(#?[0-9a-f]{6}|[a-z]+)"/i)?.[1];
          const text = mark[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
          setup.watermark = { text, layout: /rotation:\s*(315|-45)/.test(shape) ? 'diagonal' : 'horizontal', color: fill?.startsWith('#') ? fill : '#c0c0c0' };
        }
      }
      const parts = xml ? headerFooterPartsFromXml(xml.replace(/<w:pict>[\s\S]*?<\/w:pict>/g, '')) : undefined;
      if (parts && sets[type]) sets[type][where] = parts;
    }
  }
  const headerFooters: HeaderFooters = { default: sets.default, first: sets.first, even: sets.even };
  setup.headerFooters = headerFooters;
  return normalizePageSetup(setup);
}
