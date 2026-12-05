/**
 * Word list formats on import. mammoth turns Word lists into plain <ol>/<ul>;
 * this reads numbering.xml so each imported list keeps its numbering format
 * (1. / a) / i. …), bullet glyph and starting number.
 */
import type { ListStyleKey } from '../components/editor/lists/listStyles';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

export interface DocxListFormat {
  style: ListStyleKey | null;
  /** The number the list starts at (numbered lists). */
  start: number;
}

interface Level { fmt: string; text: string; start: number }

const attr = (el: Element | null | undefined, name: string) => el?.getAttributeNS(W_NS, name) ?? el?.getAttribute(`w:${name}`) ?? null;
const child = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).find((c) => c.localName === local) ?? null : null);
const childrenOf = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).filter((c) => c.localName === local) : []);

/** A Word level (format and text) as one of KaiWriter's list formats. */
export function styleFromWordLevel(fmt: string, text: string): ListStyleKey | null {
  const paren = text.trim().endsWith(')');
  switch (fmt) {
    case 'decimal': return paren ? 'decimal-paren' : 'decimal';
    case 'lowerLetter': return paren ? 'lower-alpha-paren' : 'lower-alpha';
    case 'upperLetter': return 'upper-alpha';
    case 'lowerRoman': return 'lower-roman';
    case 'upperRoman': return 'upper-roman';
    case 'bullet': {
      const g = text.trim();
      if (g === 'o' || g === '◦') return 'circle';
      if (g === '§' || g === '▪' || g === '■') return 'square';
      if (g === '–' || g === '-' || g === '—') return 'dash';
      if (g === '➢' || g === 'Ø' || g === '►') return 'arrow';
      if (g === '✓' || g === 'ü' || g === '✔') return 'check';
      if (g === '◆' || g === '♦') return 'diamond';
      return 'disc';
    }
    default: return null;
  }
}

function parseNumbering(numberingXml: string) {
  const doc = new DOMParser().parseFromString(numberingXml, 'application/xml');
  const abstract = new Map<string, Map<number, Level>>();
  for (const a of Array.from(doc.getElementsByTagNameNS(W_NS, 'abstractNum'))) {
    const levels = new Map<number, Level>();
    for (const lvl of childrenOf(a, 'lvl')) {
      levels.set(Number(attr(lvl, 'ilvl') ?? 0), {
        fmt: attr(child(lvl, 'numFmt'), 'val') ?? 'decimal',
        text: attr(child(lvl, 'lvlText'), 'val') ?? '',
        start: Number(attr(child(lvl, 'start'), 'val') ?? 1),
      });
    }
    abstract.set(attr(a, 'abstractNumId') ?? '', levels);
  }
  const nums = new Map<string, { levels: Map<number, Level>; overrides: Map<number, number> }>();
  for (const n of Array.from(doc.getElementsByTagNameNS(W_NS, 'num'))) {
    const levels = abstract.get(attr(child(n, 'abstractNumId'), 'val') ?? '') ?? new Map();
    const overrides = new Map<number, number>();
    for (const o of childrenOf(n, 'lvlOverride')) {
      const s = attr(child(o, 'startOverride'), 'val');
      if (s !== null) overrides.set(Number(attr(o, 'ilvl') ?? 0), Number(s));
    }
    nums.set(attr(n, 'numId') ?? '', { levels, overrides });
  }
  return nums;
}

/**
 * The format of each top-level list in the document, in order: a run of
 * numbered paragraphs is one list. Numbering continues across lists that
 * share a Word list, as Word shows it.
 */
export function readDocxListFormats(documentXml: string, numberingXml: string): DocxListFormat[] {
  const nums = parseNumbering(numberingXml);
  const doc = new DOMParser().parseFromString(documentXml, 'application/xml');
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!body) return [];
  const counts = new Map<string, number>();
  const out: DocxListFormat[] = [];
  let inList = false;
  for (const p of Array.from(body.children)) {
    const numPr = p.localName === 'p' ? child(child(p, 'pPr'), 'numPr') : null;
    const numId = attr(child(numPr, 'numId'), 'val');
    if (!numPr || !numId || numId === '0' || !nums.has(numId)) { inList = false; continue; }
    const ilvl = Number(attr(child(numPr, 'ilvl'), 'val') ?? 0);
    const num = nums.get(numId)!;
    if (!inList) {
      const level = num.levels.get(0) ?? num.levels.get(ilvl);
      const first = num.overrides.get(0) ?? level?.start ?? 1;
      out.push({ style: level ? styleFromWordLevel(level.fmt, level.text) : null, start: first + (counts.get(numId) ?? 0) });
      inList = true;
    }
    if (ilvl === 0) counts.set(numId, (counts.get(numId) ?? 0) + 1);
  }
  return out;
}
