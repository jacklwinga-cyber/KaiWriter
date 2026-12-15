/**
 * Word 97–2003 documents (.doc): the binary format Word used before .docx.
 *
 * Reads the text through the piece table, paragraph and character properties from their
 * formatted-disk-pages, styles (for headings, titles and quotes), lists, tables, links and
 * other fields, footnotes and endnotes, page breaks, and PNG and JPEG pictures, and turns
 * them into HTML for htmlToEditorState. Word 6 and Word 95 files and password-protected
 * files are refused with a message saying what to do.
 *
 * Reference: [MS-DOC] Word (.doc) Binary File Format.
 */
import { CP1252 } from './rtfDocument';

import { wordPageLayout, type PageLayout } from './pageLayout';
import type { WordSection } from './docxSectionImport';
import { normalizeDrawing, type LineDir, type ShapeKind } from './drawings';

/** A Word comment: its author, plain text, and the range it is tied to (marked in the HTML with
 * the same invisible markers the .docx import uses, so the editor's comment code can anchor it). */
export interface WordBinaryComment { wordId: string; author: string; date: number; text: string; paraId: null; parentWordId: null; done: boolean }
export interface WordBinaryResult {
  html: string; warnings: string[]; pageLayout?: PageLayout; comments?: WordBinaryComment[];
  /** Every section's settings when the file has more than one; the text marks each break with KW-SECT:k. */
  sections?: WordSection[];
}

const COMMENT_MARK = '\u2063';
const commentMarker = (kind: 'cs' | 'ce', id: number) => `${COMMENT_MARK}KWR|${kind}|${id}${COMMENT_MARK}`;

class DocError extends Error {}
const OLD_WORD = 'This document was saved by an older version of Word (Word 95 or earlier), which KaiWriter cannot open. Open it in Word or LibreOffice and save it as .docx.';
const damaged = () => new DocError('This .doc file is damaged or not a Word document. Open it in Word and save it as .docx.');

/** Bounds-checked little-endian reads over one stream. */
class Bytes {
  readonly b: Uint8Array;
  constructor(b: Uint8Array) { this.b = b; }
  get length() { return this.b.length; }
  private at(o: number, n: number) { if (!Number.isInteger(o) || o < 0 || o + n > this.b.length) throw damaged(); }
  u8(o: number) { this.at(o, 1); return this.b[o]; }
  u16(o: number) { this.at(o, 2); return this.b[o] | (this.b[o + 1] << 8); }
  i16(o: number) { const v = this.u16(o); return v > 0x7fff ? v - 0x10000 : v; }
  u32(o: number) { this.at(o, 4); return (this.b[o] | (this.b[o + 1] << 8) | (this.b[o + 2] << 16)) + this.b[o + 3] * 0x1000000; }
  i32(o: number) { const v = this.u32(o); return v > 0x7fffffff ? v - 0x100000000 : v; }
  slice(o: number, n: number) { this.at(o, n); return this.b.subarray(o, o + n); }
}

interface Sprm { op: number; at: number; len: number }
/** The single property modifiers (sprms) in a grpprl. */
function sprms(s: Bytes, start: number, end: number): Sprm[] {
  const out: Sprm[] = [];
  let o = start;
  while (o + 2 <= end && out.length < 4096) {
    const op = s.u16(o);
    o += 2;
    const spra = op >> 13;
    let len: number;
    if (spra === 0 || spra === 1) len = 1;
    else if (spra === 2 || spra === 4 || spra === 5) len = 2;
    else if (spra === 3) len = 4;
    else if (spra === 7) len = 3;
    else if (op === 0xd608 || op === 0xd606) { len = s.u16(o) + 1; } // table definitions: 2-byte size
    else if (op === 0xc615) { // tab changes: the size byte may be 255
      const cb = s.u8(o);
      if (cb === 255) { const del = s.u8(o + 1); const add = s.u8(o + 2 + del * 4); len = 1 + 1 + del * 4 + 1 + add * 3; } else len = cb + 1;
    } else len = s.u8(o) + 1;
    if (o + len > end) break;
    out.push({ op, at: o, len });
    o += len;
  }
  return out;
}

interface Piece { cpStart: number; cpEnd: number; fc: number; compressed: boolean }
interface TableDef { centers: number[]; flags: number[] }
interface ParaProps { istd: number; inTable: boolean; ttp: boolean; innerTtp: boolean; jc: number; ilfo: number; ilvl: number; pageBreakBefore: boolean; tdef?: TableDef }
interface CharProps { del?: boolean; b?: boolean; i?: boolean; u?: boolean; s?: boolean; sup?: boolean; sub?: boolean; spec?: boolean; pic?: number; vanish?: boolean }
interface Run<T> { start: number; end: number; props: T }

/** A formatted-disk-page table (PlcBte): the pages of runs, in file-offset order. */
function fkpPages(table: Bytes, fc: number, lcb: number): number[] {
  if (!lcb) return [];
  const n = (lcb - 4) / 8;
  if (!Number.isInteger(n) || n < 0) throw damaged();
  return Array.from({ length: n }, (_, k) => table.u32(fc + (n + 1) * 4 + k * 4) & 0x3fffff);
}

function readPapx(doc: Bytes, table: Bytes, fc: number, lcb: number): Run<ParaProps>[] {
  const runs: Run<ParaProps>[] = [];
  for (const pn of fkpPages(table, fc, lcb)) {
    const page = pn * 512;
    const crun = doc.u8(page + 511);
    for (let k = 0; k < crun; k += 1) {
      const start = doc.u32(page + k * 4), end = doc.u32(page + (k + 1) * 4);
      const bOffset = doc.u8(page + (crun + 1) * 4 + k * 13);
      const props: ParaProps = { istd: 0, inTable: false, ttp: false, innerTtp: false, jc: 0, ilfo: 0, ilvl: 0, pageBreakBefore: false };
      if (bOffset) {
        let at = page + bOffset * 2;
        let cb = doc.u8(at);
        at += 1;
        let size: number;
        if (cb === 0) { cb = doc.u8(at); at += 1; size = cb * 2; } else size = cb * 2 - 1;
        if (size >= 2) {
          props.istd = doc.u16(at);
          applyParaSprms(doc, at + 2, at + size, props);
        }
      }
      runs.push({ start, end, props });
    }
  }
  return runs.sort((a, b) => a.start - b.start);
}

function applyParaSprms(s: Bytes, start: number, end: number, p: ParaProps) {
  for (const { op, at } of sprms(s, start, end)) {
    switch (op) {
      case 0x2416: p.inTable = s.u8(at) !== 0; break; // sprmPFInTable
      case 0x2417: p.ttp = s.u8(at) !== 0; break; // sprmPFTtp
      case 0x6649: if (s.u32(at) > 0) p.inTable = true; break; // sprmPItap
      case 0x244c: p.innerTtp = s.u8(at) !== 0; break; // sprmPFInnerTtp
      case 0x2403: case 0x2461: p.jc = s.u8(at); break; // sprmPJc, sprmPJc80
      case 0x460b: p.ilfo = s.u16(at); break; // sprmPIlfo
      case 0x260a: p.ilvl = s.u8(at); break; // sprmPIlvl
      case 0x2407: p.pageBreakBefore = s.u8(at) !== 0; break; // sprmPFPageBreakBefore
      case 0xd608: { // sprmTDefTable: the row's cell edges and cell merge flags
        const n = s.u8(at + 2);
        if (n < 1 || n > 63) break;
        const centers = Array.from({ length: n + 1 }, (_, k) => s.i16(at + 3 + k * 2));
        const tcAt = at + 3 + (n + 1) * 2;
        const flags = Array.from({ length: n }, (_, k) => (tcAt + k * 20 + 2 <= at + 2 + s.u16(at) ? s.u16(tcAt + k * 20) : 0));
        p.tdef = { centers, flags };
        break;
      }
    }
  }
}

const toggle = (v: number, prev: boolean | undefined) => (v === 0 ? false : v === 1 ? true : v === 0x81 ? !prev : prev);

function readChpx(doc: Bytes, table: Bytes, fc: number, lcb: number): Run<CharProps>[] {
  const runs: Run<CharProps>[] = [];
  for (const pn of fkpPages(table, fc, lcb)) {
    const page = pn * 512;
    const crun = doc.u8(page + 511);
    for (let k = 0; k < crun; k += 1) {
      const start = doc.u32(page + k * 4), end = doc.u32(page + (k + 1) * 4);
      const b = doc.u8(page + (crun + 1) * 4 + k);
      const props: CharProps = {};
      if (b) {
        const at = page + b * 2;
        const cb = doc.u8(at);
        for (const { op, at: v } of sprms(doc, at + 1, at + 1 + cb)) {
          switch (op) {
            case 0x0835: props.b = toggle(doc.u8(v), props.b); break; // sprmCFBold
            case 0x0836: props.i = toggle(doc.u8(v), props.i); break; // sprmCFItalic
            case 0x0837: case 0x2a53: props.s = toggle(doc.u8(v), props.s); break; // strike, double strike
            case 0x2a3e: props.u = doc.u8(v) !== 0; break; // sprmCKul
            case 0x2a48: { const iss = doc.u8(v); props.sup = iss === 1; props.sub = iss === 2; break; } // sprmCIss
            case 0x0855: props.spec = doc.u8(v) !== 0; break; // sprmCFSpec
            case 0x6a03: props.pic = doc.u32(v); break; // sprmCPicLocation
            case 0x083c: props.vanish = doc.u8(v) === 1; break; // sprmCFVanish (hidden text)
            case 0x0800: props.del = doc.u8(v) === 1; break; // sprmCFRMarkDel: tracked deletion
          }
        }
      }
      runs.push({ start, end, props });
    }
  }
  return runs.sort((a, b) => a.start - b.start);
}

function findRun<T>(runs: Run<T>[], fc: number): T | null {
  let lo = 0, hi = runs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = runs[mid];
    if (fc < r.start) hi = mid - 1;
    else if (fc >= r.end) lo = mid + 1;
    else return r.props;
  }
  return null;
}

interface Style { sti: number; name: string }
function readStyles(table: Bytes, fc: number, lcb: number): Style[] {
  if (lcb < 4) return [];
  const cbStshi = table.u16(fc);
  const cstd = table.u16(fc + 2);
  const cbBase = table.u16(fc + 4);
  const styles: Style[] = [];
  let o = fc + 2 + cbStshi;
  for (let k = 0; k < cstd && o + 2 <= fc + lcb; k += 1) {
    const cbStd = table.u16(o);
    o += 2;
    if (cbStd) {
      const sti = table.u16(o) & 0x0fff;
      let name = '';
      try {
        const cch = table.u16(o + cbBase);
        for (let c = 0; c < cch && c < 255; c += 1) name += String.fromCharCode(table.u16(o + cbBase + 2 + c * 2));
      } catch { /* a style without a readable name */ }
      styles[k] = { sti, name };
    }
    o += cbStd;
  }
  return styles;
}

/** Each list (lsid) → whether each level is a bullet. Each LFO (1-based ilfo) → its list. */
function readLists(table: Bytes, fcLst: number, lcbLst: number, fcLfo: number, lcbLfo: number) {
  const bullets = new Map<number, boolean[]>();
  const lfoToLsid: number[] = [];
  if (lcbLst >= 2) {
    const n = table.i16(fcLst);
    const lstfs: { lsid: number; simple: boolean }[] = [];
    for (let k = 0; k < n && k < 1000; k += 1) {
      const o = fcLst + 2 + k * 28;
      lstfs.push({ lsid: table.i32(o), simple: (table.u8(o + 26) & 1) === 1 });
    }
    let o = fcLst + 2 + n * 28;
    for (const l of lstfs) {
      const levels: boolean[] = [];
      for (let lv = 0; lv < (l.simple ? 1 : 9); lv += 1) {
        const nfc = table.u8(o + 4);
        const cbChpx = table.u8(o + 24), cbPapx = table.u8(o + 25);
        o += 28 + cbPapx + cbChpx;
        const cch = table.u16(o);
        o += 2 + cch * 2;
        levels.push(nfc === 23 || nfc === 255);
      }
      bullets.set(l.lsid, levels);
    }
  }
  if (lcbLfo >= 4) {
    const n = table.i32(fcLfo);
    for (let k = 0; k < n && k < 10000; k += 1) lfoToLsid[k + 1] = table.i32(fcLfo + 4 + k * 16);
  }
  return { isBullet: (ilfo: number, ilvl: number) => bullets.get(lfoToLsid[ilfo])?.[Math.min(ilvl, 8)] ?? bullets.get(lfoToLsid[ilfo])?.[0] ?? true };
}

/** A note reference's position (cp in the main text) → its text range (in that note story). */
function readNotes(table: Bytes, fcRef: number, lcbRef: number, fcTxt: number, lcbTxt: number): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>();
  if (lcbRef < 4 || lcbTxt < 8) return out;
  const n = (lcbRef - 4) / 6;
  if (!Number.isInteger(n)) return out;
  for (let k = 0; k < n; k += 1) {
    const ref = table.u32(fcRef + k * 4);
    const t0 = table.u32(fcTxt + k * 4), t1 = table.u32(fcTxt + (k + 1) * 4);
    out.set(ref, [t0, t1]);
  }
  return out;
}

/** The PNG or JPEG picture stored for an inline picture (sprmCPicLocation into the Data stream). */
function readPicture(data: Bytes | null, at: number): { src: string; w: number; h: number } | 'unsupported' | null {
  if (!data) return null;
  let lcb: number;
  let goalW: number, goalH: number;
  try {
    lcb = data.u32(at);
    const cbHeader = data.u16(at + 4);
    if (lcb < cbHeader || at + lcb > data.length) return null;
    const mx = data.u16(at + 32) || 1000, my = data.u16(at + 34) || 1000;
    goalW = (data.i16(at + 28) * mx) / 1000 / 15;
    goalH = (data.i16(at + 30) * my) / 1000 / 15;
  } catch { return null; }
  const end = at + lcb;
  let unsupported = false;
  for (let o = at; o + 8 <= end; o += 1) {
    const blip = readBlip(data, o, end);
    if (blip === 'unsupported') { unsupported = true; continue; }
    if (blip) return { src: blip, w: Math.max(1, Math.round(goalW || 200)), h: Math.max(1, Math.round(goalH || 150)) };
  }
  return unsupported ? 'unsupported' : null;
}

/** A PNG or JPEG BLIP record at o (an OfficeArt picture) as a data URL. */
function readBlip(s: Bytes, o: number, end: number): string | 'unsupported' | null {
  if (o + 8 > end) return null;
  const type = s.u16(o + 2);
  if (type < 0xf018 || type > 0xf117) return null;
  const len = s.u32(o + 4);
  if (len < 17 || o + 8 + len > end) return null;
  const inst = s.u16(o) >> 4;
  const kind = type === 0xf01e ? 'png' : type === 0xf01d || type === 0xf02a ? 'jpeg' : null;
  if (!kind) return type === 0xf01a || type === 0xf01b || type === 0xf01c || type === 0xf01f || type === 0xf029 ? 'unsupported' : null;
  const dual = kind === 'png' ? inst === 0x6e1 : inst === 0x46b || inst === 0x6e3;
  const start = o + 8 + (dual ? 32 : 16) + 1;
  const bytes = s.slice(start, o + 8 + len - start);
  const sig = kind === 'png' ? bytes[0] === 0x89 && bytes[1] === 0x50 : bytes[0] === 0xff && bytes[1] === 0xd8;
  if (!sig) return null;
  let bin = '';
  for (let k = 0; k < bytes.length; k += 0x8000) bin += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
  return `data:image/${kind};base64,${btoa(bin)}`;
}

/**
 * Floating pictures: each anchor (cp in PlcSpaMom) names a shape; the shape's pib property
 * names a picture in the drawing store (OfficeArtBStoreContainer), whose BLIP sits in the
 * store or, at foDelay, in the WordDocument stream.
 */
/** A floating shape's anchor (FSPA) and look (FSP type, FOPT fill and line), for text boxes. */
export interface FloatingShape {
  spid: number; type: number; w: number; h: number; x: number; y: number; wrap: string; fill: string | null; stroke: string | null; strokeWidth: number;
  /** The anchor's unclamped size, the FSP flips and the line's arrowheads (for lines and arrows). */
  rw: number; rh: number; flipH: boolean; flipV: boolean; startArrow: boolean; endArrow: boolean;
}

function readFloatingPictures(doc: Bytes, table: Bytes, fcSpa: number, lcbSpa: number, fcDgg: number, lcbDgg: number) {
  const out = new Map<number, { src: string; w: number; h: number } | 'unsupported'>();
  const shapes = new Map<number, FloatingShape>();
  const groups = new Map<number, number[]>();
  /** Each top-level group's drawable shapes, placed in the page's coordinates. */
  const children = new Map<number, FloatingShape[]>();
  const result = Object.assign(out, { shapes, groups, children });
  if (lcbSpa < 30 || lcbDgg < 8) return result;
  const n = (lcbSpa - 4) / 30;
  if (!Number.isInteger(n)) return result;
  const blips: (string | 'unsupported' | null)[] = [];
  const pibs = new Map<number, number>();
  const types = new Map<number, number>();
  const looks = new Map<number, { fill?: number; line?: number; filled?: boolean; lined?: boolean; lineW?: number; startArrow?: boolean; endArrow?: boolean }>();
  const flips = new Map<number, number>();
  // Group layout: each group's own coordinate box (FSPGR), each member's box in its group (child anchor) and its group.
  const groupBoxes = new Map<number, number[]>();
  const childBoxes = new Map<number, number[]>();
  const parentOf = new Map<number, number>();
  type Group = { id: number | null; members: number[] };
  type Sp = { v: number; grp?: number[]; anchor?: number[] };
  const box4 = (at: number) => [table.i32(at), table.i32(at + 4), table.i32(at + 8), table.i32(at + 12)];
  const walk = (start: number, end: number, depth: number, spid: Sp, group: Group | null) => {
    let o = start;
    while (o + 8 <= end && depth < 8) {
      const verInst = table.u16(o), type = table.u16(o + 2), len = table.u32(o + 4);
      const body = o + 8;
      if (body + len > end) break;
      if (type === 0xf003) { // a group: its first shape is the group itself, the rest are its members
        const g: Group = { id: null, members: [] };
        walk(body, body + len, depth + 1, spid, g);
        if (g.id !== null) groups.set(g.id, g.members);
        if (group) group.members.push(...(g.id !== null ? [g.id] : []), ...g.members);
        if (group?.id != null && g.id !== null) parentOf.set(g.id, group.id);
      } else if (type === 0xf004) { // a shape's container: its group box and child anchor belong to its shape
        const sp: Sp = { v: 0 };
        walk(body, body + len, depth + 1, sp, group);
        if (sp.v && sp.grp) groupBoxes.set(sp.v, sp.grp);
        if (sp.v && sp.anchor) childBoxes.set(sp.v, sp.anchor);
      } else if ((verInst & 0x0f) === 0x0f) walk(body, body + len, depth + 1, spid, group);
      else if (type === 0xf009 && len >= 16) spid.grp = box4(body);
      else if (type === 0xf00f && len >= 16) spid.anchor = box4(body);
      else if (type === 0xf007) { // FBSE: a stored picture
        const cbName = table.u8(body + 33);
        const inside = body + 36 + cbName;
        let blip: string | 'unsupported' | null;
        try {
          if (inside + 8 <= body + len) blip = readBlip(table, inside, body + len);
          else { const fo = table.u32(body + 28); blip = readBlip(doc, fo, doc.length); }
        } catch { blip = null; }
        blips.push(blip);
      } else if (type === 0xf00a) { // FSP: the shape's id and kind
        spid.v = table.u32(body);
        types.set(spid.v, verInst >> 4);
        flips.set(spid.v, table.u32(body + 4));
        if (group) { if (group.id === null) group.id = spid.v; else { group.members.push(spid.v); parentOf.set(spid.v, group.id); } }
      } else if (type === 0xf00b) { // FOPT: shape properties
        const count = verInst >> 4;
        const look = looks.get(spid.v) ?? {};
        for (let k = 0; k < count && body + k * 6 + 6 <= body + len; k += 1) {
          const id = table.u16(body + k * 6) & 0x3fff, v = table.u32(body + k * 6 + 2);
          if (id === 0x0104 && spid.v) pibs.set(spid.v, v);
          else if (id === 0x0181) look.fill = v;
          else if (id === 0x01c0) look.line = v;
          else if (id === 0x01cb) look.lineW = v;
          else if (id === 0x01bf && (v & 0x100000)) look.filled = (v & 0x10) !== 0;
          else if (id === 0x01ff && (v & 0x80000)) look.lined = (v & 0x8) !== 0;
          else if (id === 0x01d0) look.startArrow = v !== 0;
          else if (id === 0x01d1) look.endArrow = v !== 0;
        }
        if (spid.v) looks.set(spid.v, look);
      }
      o = body + len;
    }
  };
  try {
    // The drawing store first, then each drawing, each after a one-byte label.
    let o = fcDgg;
    const end = fcDgg + lcbDgg;
    while (o + 8 <= end) {
      const type = table.u16(o + 2), len = table.u32(o + 4);
      if (type !== 0xf000 && type !== 0xf002) { o += 1; continue; }
      walk(o, Math.min(end, o + 8 + len), 0, { v: 0 }, null);
      o += 8 + len;
    }
    // Colours are 0x00BBGGRR; a colour with the high byte set is a scheme or system colour (left as Word's default).
    const rgb = (v: number | undefined, d: string) => (v === undefined || v >>> 24 ? d : `#${[v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff].map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`);
    const shapeOf = (spid: number, x: number, y: number, w: number, h: number, wrap: string): FloatingShape => {
      const look = looks.get(spid) ?? {};
      return {
        spid, type: types.get(spid) ?? 0, w: Math.max(8, w), h: Math.max(8, h), x, y, wrap,
        fill: look.filled === false ? null : rgb(look.fill, '#FFFFFF'),
        stroke: look.lined === false ? null : rgb(look.line, '#000000'),
        strokeWidth: look.lineW ? Math.max(0.5, Math.round((look.lineW / 9525) * 2) / 2) : 1,
        rw: w, rh: h, flipH: ((flips.get(spid) ?? 0) & 0x40) !== 0, flipV: ((flips.get(spid) ?? 0) & 0x80) !== 0,
        startArrow: look.startArrow === true, endArrow: look.endArrow === true,
      };
    };
    for (let k = 0; k < n; k += 1) {
      const cp = table.u32(fcSpa + k * 4);
      const f = fcSpa + (n + 1) * 4 + k * 26;
      const spid = table.u32(f);
      const w = Math.round(Math.abs(table.i32(f + 12) - table.i32(f + 4)) / 15), h = Math.round(Math.abs(table.i32(f + 16) - table.i32(f + 8)) / 15);
      const pib = pibs.get(spid);
      const blip = pib ? blips[pib - 1] : null;
      if (blip === 'unsupported') out.set(cp, 'unsupported');
      else if (blip) out.set(cp, { src: blip, w: Math.max(1, w), h: Math.max(1, h) });
      else {
        // Wrapping (FSPA wr, fBelowText): 1 top and bottom, 3 none (behind or in front), others around.
        const flags = table.u16(f + 20);
        const wr = (flags >> 5) & 0x0f;
        const wrap = wr === 1 ? 'topBottom' : wr === 3 ? (flags & 0x4000 ? 'behind' : 'front') : 'square';
        const top = shapeOf(spid, Math.round(table.i32(f + 4) / 15), Math.round(table.i32(f + 8) / 15), w, h, wrap);
        shapes.set(cp, top);
        const members = groups.get(spid);
        if (members && groupBoxes.has(spid)) {
          // A member's page box: its child anchor mapped from its group's box into the group's own page box (twips).
          const page = new Map<number, number[]>([[spid, [table.i32(f + 4), table.i32(f + 8), table.i32(f + 12), table.i32(f + 16)]]]);
          const pageBox = (id: number, depth = 0): number[] | null => {
            const known = page.get(id);
            if (known) return known;
            const parent = parentOf.get(id), a = childBoxes.get(id);
            if (parent === undefined || !a || depth > 8) return null;
            const P = pageBox(parent, depth + 1), G = groupBoxes.get(parent);
            if (!P || !G || G[2] === G[0] || G[3] === G[1]) return null;
            const sx = (P[2] - P[0]) / (G[2] - G[0]), sy = (P[3] - P[1]) / (G[3] - G[1]);
            const b = [P[0] + (a[0] - G[0]) * sx, P[1] + (a[1] - G[1]) * sy, P[0] + (a[2] - G[0]) * sx, P[1] + (a[3] - G[1]) * sy];
            page.set(id, b);
            return b;
          };
          // Members keep their places relative to each other, so they sit in front of the text (or behind, as the group does).
          const kidWrap = wrap === 'behind' ? 'behind' : 'front';
          const kids: FloatingShape[] = [];
          for (const id of members) {
            if (groupBoxes.has(id) || pibs.has(id)) continue; // nested groups are placed through their members; pictures are left out
            const b = pageBox(id);
            if (!b) continue;
            kids.push(shapeOf(id, Math.round(Math.min(b[0], b[2]) / 15), Math.round(Math.min(b[1], b[3]) / 15), Math.round(Math.abs(b[2] - b[0]) / 15), Math.round(Math.abs(b[3] - b[1]) / 15), kidWrap));
          }
          children.set(spid, kids);
        }
      }
    }
  } catch { /* a damaged drawing layer: floating pictures are left out */ }
  return result;
}

/**
 * A table's HTML. Each row's cell edges (from sprmTDefTable) give each cell's columns, so
 * cells merged across become colspan; cells merged down (fVertMerge) become rowspan.
 */
function tableHtml(rows: { cells: string[]; tdef?: TableDef }[]): string {
  const usable = rows.every((r) => r.tdef && r.tdef.flags.length === r.cells.length);
  if (!usable) return `<table><tbody>${rows.map((r) => `<tr>${r.cells.map((c) => `<td>${c || '<p></p>'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  // Shared column edges across all rows, merging edges within a few twips of each other.
  const edges: number[] = [];
  for (const r of rows) for (const x of r.tdef!.centers) if (!edges.some((e) => Math.abs(e - x) <= 10)) edges.push(x);
  edges.sort((a, b) => a - b);
  const col = (x: number) => edges.findIndex((e) => Math.abs(e - x) <= 10);
  type Cell = { html: string; start: number; span: number; rows: number };
  const grid: (Cell | null)[][] = [];
  const open = new Map<number, Cell>(); // column start → the cell a vertical merge continues
  rows.forEach((r, ri) => {
    const out: (Cell | null)[] = [];
    const { centers, flags } = r.tdef!;
    for (let k = 0; k < r.cells.length; k += 1) {
      const start = col(centers[k]), end = col(centers[k + 1]);
      const span = Math.max(1, end - start);
      const f = flags[k];
      const prev = out.at(-1);
      if (f & 0x0002 && prev) { prev.span += span; continue; } // fMerged: part of the cell before
      if (f & 0x0020 && !(f & 0x0040)) { // fVertMerge without fVertRestart: part of the cell above
        const above = open.get(start);
        if (above && ri > 0) { above.rows += 1; out.push(null); continue; }
      }
      const cell: Cell = { html: r.cells[k], start, span, rows: 1 };
      out.push(cell);
      if (f & 0x0040) open.set(start, cell); else if (!(f & 0x0020)) open.delete(start);
    }
    grid.push(out);
  });
  return `<table><tbody>${grid.map((r) => `<tr>${r.filter((c): c is Cell => c !== null).map((c) => `<td${c.span > 1 ? ` colspan="${c.span}"` : ''}${c.rows > 1 ? ` rowspan="${c.rows}"` : ''}>${c.html || '<p></p>'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** HTML for a Word 97–2003 document, given the bytes of its compound file. */
export async function wordBinaryToHtml(bytes: Uint8Array): Promise<WordBinaryResult> {
  // Word for Windows 1 and 2 files are not compound files; they start with their own signature.
  if ((bytes[0] === 0xdb || bytes[0] === 0x9b) && bytes[1] === 0xa5) throw new DocError(OLD_WORD);
  if (!(bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0)) {
    // Some "doc" files are really RTF, HTML or text saved with a .doc name.
    throw new DocError('This .doc file is not a Word 97–2003 document. If it came from another program, open it there and save it as .docx or .rtf.');
  }
  const { CFB } = await import('xlsx');
  let cfb: ReturnType<typeof CFB.read>;
  try { cfb = CFB.read(bytes, { type: 'array' }); } catch { throw damaged(); }
  const stream = (name: string) => { const e = CFB.find(cfb, name); return e?.content?.length ? new Bytes(e.content instanceof Uint8Array ? e.content : Uint8Array.from(e.content as ArrayLike<number>)) : null; };
  try {
    return readDocument(stream);
  } catch (e) {
    if (e instanceof DocError) throw e;
    throw damaged();
  }
}

/** The first section's page size, margins, numbering and title-page setting (PlcfSed then SEPX), and facing pages (DOP). */
/** How many sections the file has (PlcfSed) and where each ends (the cp after its last character). */
function sectionEnds(table: Bytes, [fcSed, lcbSed]: [number, number]): number[] {
  const n = (lcbSed - 4) / 16;
  if (!Number.isInteger(n) || n < 1 || n > 10000) return [];
  try { return Array.from({ length: n }, (_, k) => table.u32(fcSed + (k + 1) * 4)); } catch { return []; }
}

/** One section's page settings (its SEPX holds only what differs from Word's defaults). */
function sectionLayout(doc: Bytes, table: Bytes, [fcSed, lcbSed]: [number, number], [fcDop, lcbDop]: [number, number], index = 0): PageLayout & { newPage: boolean } {
  let width = 12240, height = 15840, left = 1800, right = 1800, top = 1440, bottom = 1440;
  let titlePage = false, restart = false, start = 1, nfc = 0, bkc = 2, columns = 1;
  try {
    // PlcfSed: (n + 1) cps, then n 12-byte SEDs; fcSepx is at offset 2 of each.
    const n = (lcbSed - 4) / 16;
    if (Number.isInteger(n) && n > index) {
      const fcSepx = table.i32(fcSed + (n + 1) * 4 + index * 12 + 2);
      if (fcSepx > 0) {
        const cb = doc.i16(fcSepx);
        if (cb > 0) {
          for (const sp of sprms(doc, fcSepx + 2, fcSepx + 2 + cb)) {
            const u = () => doc.u16(sp.at), i = () => doc.i16(sp.at), b = () => doc.u8(sp.at);
            switch (sp.op) {
              case 0xb01f: width = u(); break;
              case 0xb020: height = u(); break;
              case 0xb021: left = u(); break;
              case 0xb022: right = u(); break;
              case 0x9023: top = Math.abs(i()); break;
              case 0x9024: bottom = Math.abs(i()); break;
              case 0x300a: titlePage = b() !== 0; break;
              case 0x3011: restart = b() !== 0; break;
              case 0x501c: start = u(); break;
              case 0x300e: nfc = b(); break;
              case 0x3009: bkc = b(); break; // break kind: 0 continuous, 1 new column, 2 new page, 3 even, 4 odd page
              case 0x500b: columns = u() + 1; break;
            }
          }
        }
      }
    }
  } catch { /* a damaged section table keeps Word's defaults */ }
  const ok = (v: number, max: number, d: number) => (Number.isFinite(v) && v > 0 && v <= max ? v : d);
  width = ok(width, 31680, 12240); height = ok(height, 31680, 15840);
  const margins = { top, right, bottom, left };
  const margin = { getAttribute: (k: string) => String(margins[k.slice(2) as keyof typeof margins]), hasAttribute: () => true } as unknown as Element;
  const layout: PageLayout & { newPage: boolean } = { ...wordPageLayout(width, height, margin), newPage: bkc !== 0 && bkc !== 1 };
  if (columns >= 2 && columns <= 45) layout.columns = Math.min(3, columns);
  if (titlePage) layout.differentFirstPage = true;
  if (restart && start >= 0 && start < 32768) layout.pageNumberStart = start;
  const fmt = ({ 1: 'upperRoman', 2: 'lowerRoman', 3: 'upperLetter', 4: 'lowerLetter' } as const)[nfc as 1 | 2 | 3 | 4];
  if (fmt) layout.pageNumberFormat = fmt;
  try { if (lcbDop >= 2 && (table.u8(fcDop) & 1)) layout.differentOddEven = true; } catch { /* no DOP */ }
  return layout;
}

function readDocument(stream: (name: string) => Bytes | null): WordBinaryResult {
  const doc = stream('WordDocument');
  if (!doc) throw new DocError('This file has no Word text in it. If it is an Excel or PowerPoint file, open it in that program.');
  const nFib = doc.u16(2);
  // Word 6 and 95 files have their own signature (0xA5DC) or an older version number.
  if (doc.u16(0) === 0xa5dc || (doc.u16(0) === 0xa5ec && nFib < 0x00c1)) throw new DocError(OLD_WORD);
  if (doc.u16(0) !== 0xa5ec) throw damaged();
  const flags = doc.u16(0x0a);
  if (flags & 0x0100) throw new DocError('This .doc file is password-protected. Open it in Word, remove the password and save it as .docx.');
  const table = stream(flags & 0x0200 ? '1Table' : '0Table');
  if (!table) throw damaged();
  const data = stream('Data');

  // FIB: the counts (FibRgLw97) and the table-stream locations (FibRgFcLcb97).
  const csw = doc.u16(32);
  const lw = 34 + csw * 2 + 2;
  const ccp = (k: number) => doc.i32(lw + k * 4);
  const ccpText = ccp(3), ccpFtn = ccp(4), ccpHdd = ccp(5), ccpMcr = ccp(6), ccpAtn = ccp(7);
  const cslw = doc.u16(34 + csw * 2);
  const fcBase = lw + cslw * 4 + 2;
  const cbRgFcLcb = doc.u16(lw + cslw * 4);
  const fcLcb = (k: number): [number, number] => (k < cbRgFcLcb ? [doc.u32(fcBase + k * 8), doc.u32(fcBase + k * 8 + 4)] : [0, 0]);
  if (ccpText < 0 || ccpText > 50_000_000) throw damaged();

  // Piece table (CLX): which file bytes hold each run of characters.
  const [fcClx, lcbClx] = fcLcb(33);
  const pieces: Piece[] = [];
  let o = fcClx;
  const clxEnd = fcClx + lcbClx;
  while (o < clxEnd) {
    const kind = table.u8(o);
    if (kind === 1) { o += 3 + table.i16(o + 1); continue; }
    if (kind !== 2) throw damaged();
    const lcb = table.u32(o + 1);
    const n = (lcb - 4) / 12;
    if (!Number.isInteger(n) || n <= 0) throw damaged();
    for (let k = 0; k < n; k += 1) {
      const cpStart = table.u32(o + 5 + k * 4), cpEnd = table.u32(o + 5 + (k + 1) * 4);
      const raw = table.u32(o + 5 + (n + 1) * 4 + k * 8 + 2);
      const compressed = (raw & 0x40000000) !== 0;
      pieces.push({ cpStart, cpEnd, fc: compressed ? (raw & 0x3fffffff) / 2 : raw, compressed });
    }
    break;
  }
  if (!pieces.length) throw damaged();

  const papx = readPapx(doc, table, ...fcLcb(13));
  const chpx = readChpx(doc, table, ...fcLcb(12));
  const styles = readStyles(table, ...fcLcb(1));
  const lists = readLists(table, ...fcLcb(73), ...fcLcb(74));
  const footnotes = readNotes(table, ...fcLcb(2), ...fcLcb(3));
  const endnotes = readNotes(table, ...fcLcb(46), ...fcLcb(47));
  const floating = readFloatingPictures(doc, table, ...fcLcb(40), ...fcLcb(50));
  // Section breaks: the break character ending each section but the last becomes a section marker.
  const ends = sectionEnds(table, fcLcb(6));
  const sectionAt = new Map<number, number>(ends.slice(0, -1).map((end, k) => [end - 1, k + 1]));
  const ftnStart = ccpText, ednStart = ccpText + ccpFtn + ccpHdd + ccpMcr + ccpAtn;

  // Comments (annotations): PlcfandRef gives each comment's mark position and author; PlcfandTxt its text;
  // a ranged comment names a bookmark (SttbfAtnBkmk, PlcfAtnBkf, PlcfAtnBkl) holding the commented text.
  const annotations: { ref: number; start: number; end: number; author: string; from: number; to: number; date: number | null }[] = [];
  try {
    const [fcRef, lcbRef] = fcLcb(4);
    const n = (lcbRef - 4) / 34;
    if (ccpAtn > 0 && Number.isInteger(n) && n > 0 && n < 100_000) {
      const owners: string[] = [];
      const [fcOwn, lcbOwn] = fcLcb(36);
      for (let o = fcOwn; o + 2 <= fcOwn + lcbOwn && owners.length < 10_000;) {
        const cch = table.u16(o);
        owners.push(String.fromCharCode(...Array.from({ length: cch }, (_, k) => table.u16(o + 2 + k * 2))));
        o += 2 + cch * 2;
      }
      // Bookmark tags -> [start, end] cps.
      const ranges = new Map<number, [number, number]>();
      const [fcSttb, lcbSttb] = fcLcb(37), [fcBkf, lcbBkf] = fcLcb(42), [fcBkl, lcbBkl] = fcLcb(43);
      if (lcbSttb >= 6 && lcbBkf >= 4 && lcbBkl >= 4 && table.u16(fcSttb) === 0xffff) {
        const count = table.u16(fcSttb + 2), cbExtra = table.u16(fcSttb + 4);
        const m = (lcbBkf - 4) / 8, ml = lcbBkl / 4 - 1;
        let o = fcSttb + 6;
        for (let k = 0; k < count && k < m && cbExtra >= 6; k += 1) {
          const cch = table.u16(o);
          const tag = table.i32(o + 2 + cch * 2 + 2);
          o += 2 + cch * 2 + cbExtra;
          const start = table.u32(fcBkf + k * 4);
          const ibkl = table.u16(fcBkf + (m + 1) * 4 + k * 4);
          if (ibkl < ml) ranges.set(tag, [start, table.u32(fcBkl + ibkl * 4)]);
        }
      }
      const [fcTxt, lcbTxt] = fcLcb(5);
      const txtCount = lcbTxt / 4;
      const atnStart = ccpText + ccpFtn + ccpHdd + ccpMcr;
      // Word 2002 and later: each comment's date (AtrdExtra, 18-byte ATRDPost10 entries starting with a DTTM).
      const [fcExtra, lcbExtra] = fcLcb(112);
      const dateOf = (k: number): number | null => {
        if ((k + 1) * 18 > lcbExtra) return null;
        const v = table.u32(fcExtra + k * 18);
        const min = v & 0x3f, hour = (v >> 6) & 0x1f, day = (v >> 11) & 0x1f, month = (v >> 16) & 0xf, year = ((v >>> 20) & 0x1ff) + 1900;
        if (!day || !month || month > 12 || min > 59 || hour > 23) return null; // zero: no date
        return Date.UTC(year, month - 1, day, hour, min);
      };
      for (let k = 0; k < n; k += 1) {
        const ref = table.u32(fcRef + k * 4);
        const atrd = fcRef + (n + 1) * 4 + k * 30;
        const owner = owners[table.i16(atrd + 20)];
        const initials = String.fromCharCode(...Array.from({ length: Math.min(9, table.u16(atrd)) }, (_, j) => table.u16(atrd + 2 + j * 2)));
        const range = ranges.get(table.i32(atrd + 26));
        const [start, end] = range && range[0] <= range[1] && range[1] <= ref + 1 ? range : [ref, ref];
        if (k + 1 >= txtCount || ref > ccpText) continue;
        const from = atnStart + table.u32(fcTxt + k * 4), to = atnStart + table.u32(fcTxt + (k + 1) * 4);
        annotations.push({ ref, start, end, author: owner?.trim() || initials.trim() || 'Unknown', from, to, date: dateOf(k) });
      }
    }
  } catch { annotations.length = 0; }
  // At one position: ranges that end, then comments with no range (start and end together), then ranges that start.
  const markAt = new Map<number, { ends: string; points: string; starts: string }>();
  const slot = (cp: number) => { let m = markAt.get(cp); if (!m) markAt.set(cp, (m = { ends: '', points: '', starts: '' })); return m; };
  annotations.forEach((a, k) => {
    if (a.start === a.end) slot(a.start).points += commentMarker('cs', k) + commentMarker('ce', k);
    else { slot(a.start).starts += commentMarker('cs', k); slot(a.end).ends += commentMarker('ce', k); }
  });
  const commentMarks = new Map([...markAt].map(([cp, m]) => [cp, m.ends + m.points + m.starts]));

  // Characters, by cp.
  const ccpEdn = ccp(8), ccpTxbx = ccp(9);
  const total = ccpText + ccpFtn + ccpHdd + ccpMcr + ccpAtn + ccpEdn + Math.max(0, ccpTxbx) + 64;
  const chars: string[] = [];
  const fcs: number[] = [];
  for (const p of pieces) {
    for (let cp = p.cpStart; cp < p.cpEnd && cp < total && chars.length < 60_000_000; cp += 1) {
      const fc = p.fc + (cp - p.cpStart) * (p.compressed ? 1 : 2);
      let code: number;
      try { code = p.compressed ? doc.u8(fc) : doc.u16(fc); } catch { break; }
      if (p.compressed && code >= 0x80 && code <= 0x9f) code = CP1252[code] ?? code;
      chars[cp] = String.fromCharCode(code);
      fcs[cp] = fc;
    }
  }
  /** Plain text of a story range: paragraphs as lines, field results without their instructions. */
  const plainText = (from: number, to: number): string => {
    let text = '';
    const fields: boolean[] = []; // per open field: true once its result starts
    for (let cp = from; cp < to; cp += 1) {
      const ch = chars[cp];
      if (ch === undefined) continue;
      const code = ch.charCodeAt(0);
      if (code === 0x13) { fields.push(false); continue; }
      if (code === 0x14 && fields.length) { fields[fields.length - 1] = true; continue; }
      if (code === 0x15 && fields.length) { fields.pop(); continue; }
      if (fields.includes(false)) continue;
      const cpx = findRun(chpx, fcs[cp]) ?? {};
      // Table cells: a tab between cells, a new line per row (as Word lays a table out across the box).
      if (code === 0x07) { text = text.replace(/\t$/, '') + (findRun(papx, fcs[cp])?.ttp ? '\n' : '\t'); continue; }
      if (code === 0x0d || code === 0x0b) text += '\n';
      else if (code === 0x09) text += '\t';
      else if (code >= 0x20 && !cpx.spec && !cpx.del && !cpx.vanish) text += ch;
    }
    return text.replace(/[ \t]+\n/g, '\n').replace(/^\n+|\s+$/g, '');
  };

  // Text boxes (PlcftxbxTxt): each story's cps and, in its FTXBXS, the id of the shape that shows it.
  const textBoxes = new Map<number, { text: string; bold: boolean }>();
  try {
    const [fcTx, lcbTx] = fcLcb(56);
    const n = (lcbTx - 4) / 26;
    const base = ccpText + ccpFtn + ccpHdd + ccpMcr + ccpAtn + ccpEdn;
    if (ccpTxbx > 0 && Number.isInteger(n) && n > 1) {
      for (let k = 0; k < n - 1; k += 1) { // the last entry ends the stories
        const lid = table.i32(fcTx + (n + 1) * 4 + k * 22 + 14);
        const a = table.u32(fcTx + k * 4), b = table.u32(fcTx + (k + 1) * 4);
        if (lid <= 0 || !(b > a) || b > ccpTxbx) continue;
        let bold = false;
        for (let cp = base + a; cp < base + b; cp += 1) if (chars[cp] && chars[cp] > ' ') { bold = !!findRun(chpx, fcs[cp])?.b; break; }
        textBoxes.set(lid, { text: plainText(base + a, base + b).slice(0, 2000), bold });
      }
    }
  } catch { textBoxes.clear(); }
  // Word's shape types (MSOSPT) that KaiWriter can draw.
  const SHAPES: Record<number, ShapeKind> = {
    1: 'rect', 2: 'roundRect', 3: 'ellipse', 4: 'diamond', 5: 'triangle', 6: 'rightTriangle', 7: 'parallelogram', 8: 'trapezoid', 9: 'hexagon', 10: 'octagon',
    11: 'cross', 12: 'star5', 13: 'rightArrow', 15: 'homePlate', 22: 'can', 55: 'chevron', 56: 'pentagon', 58: 'star8', 61: 'calloutRect', 62: 'calloutRound', 63: 'calloutOval',
    66: 'leftArrow', 67: 'downArrow', 68: 'upArrow', 69: 'leftRightArrow', 73: 'lightning', 74: 'heart', 109: 'rect', 112: 'flowPredefined', 114: 'flowDocument',
    116: 'flowTerminator', 118: 'flowManualInput', 128: 'flowMerge', 177: 'flowOffPage', 187: 'star4', 202: 'textbox',
  };
  const placedMarker = (drawing: ReturnType<typeof normalizeDrawing>, sh: FloatingShape, width: number, height: number, dx = 0, dy = 0): string | null => {
    if (!drawing) return null;
    const placed = { drawing, width: Math.min(width, 2000), height: Math.min(height, 3000), wrap: sh.wrap, align: 'left', offsetX: sh.x + dx, offsetY: sh.y + dy };
    return `${COMMENT_MARK}KWD|${encodeURIComponent(JSON.stringify(placed))}${COMMENT_MARK}`;
  };
  /** A drawn shape with no text (a line, arrow, rectangle, star and so on) as a drawing marker. */
  const shapeMarker = (sh: FloatingShape): string | null => {
    if (sh.type === 20 || sh.type === 32) { // a line or straight connector
      const shape: ShapeKind = sh.startArrow && sh.endArrow ? 'doubleArrow' : sh.startArrow || sh.endArrow ? 'arrow' : 'line';
      // Unflipped, a line runs from the top left to the bottom right; an arrow only at the start reverses it.
      let x1 = sh.flipH ? 1 : 0, y1 = sh.flipV ? 1 : 0, x2 = 1 - x1, y2 = 1 - y1;
      if (sh.startArrow && !sh.endArrow) [x1, y1, x2, y2] = [x2, y2, x1, y1];
      const flat = sh.rh < 4, upright = sh.rw < 4;
      if (flat && upright) return null;
      const dir: LineDir = flat ? (x1 < x2 ? 'ltr' : 'rtl') : upright ? (y1 < y2 ? 'ttb' : 'btt')
        : x1 < x2 ? (y1 < y2 ? 'tl-br' : 'bl-tr') : (y1 < y2 ? 'tr-bl' : 'br-tl');
      const stroke = sh.stroke ?? '#000000';
      const drawing = normalizeDrawing({ kind: 'shape', shape, fill: null, stroke, strokeWidth: sh.strokeWidth, text: '', textColor: '#000000', fontSize: 15, bold: false, align: 'center', dir });
      // A flat or upright line gets room for its arrowheads, centred on where Word draws it.
      const pad = Math.max(12, sh.strokeWidth * 8);
      const width = upright ? pad : Math.max(8, sh.rw), height = flat ? pad : Math.max(8, sh.rh);
      return placedMarker(drawing, sh, width, height, upright ? Math.round((sh.rw - width) / 2) : 0, flat ? Math.round((sh.rh - height) / 2) : 0);
    }
    const shape = SHAPES[sh.type];
    if (!shape || shape === 'textbox') return null;
    const drawing = normalizeDrawing({ kind: 'shape', shape, fill: sh.fill, stroke: sh.stroke, strokeWidth: sh.strokeWidth, text: '', textColor: '#000000', fontSize: 15, bold: false, align: 'center' });
    return placedMarker(drawing, sh, sh.w, sh.h);
  };
  /** A floating text box as a drawing marker (turned into a KaiWriter drawing by the .docx drawing code). */
  const textBoxMarker = (sh: FloatingShape): string | null => {
    const box = textBoxes.get(sh.spid);
    if (!box || (!box.text.trim() && !sh.fill && !sh.stroke)) return null; // an empty, invisible box shows nothing
    const shape: ShapeKind = sh.type === 202 || sh.type === 1 ? 'textbox' : SHAPES[sh.type] ?? 'textbox';
    const drawing = normalizeDrawing({ kind: 'shape', shape, fill: sh.fill, stroke: sh.stroke, strokeWidth: sh.strokeWidth, text: box.text, textColor: '#000000', fontSize: 15, bold: box.bold, align: shape === 'textbox' ? 'left' : 'center' });
    return placedMarker(drawing, sh, sh.w, sh.h);
  };

  const warnings: string[] = [];
  let unsupportedPictures = 0;
  let textBoxCount = 0;
  let shapeCount = 0;
  let drawings = 0;
  let deletions = 0;

  /** One story (main text or a note) as HTML. */
  const story = (from: number, to: number, notes: boolean): string => {
    const blocks: string[] = [];
    let runs: string[] = [];
    let fmtKey = '';
    let runText = '';
    let runFmt: CharProps = {};
    let table: { rows: { cells: string[]; tdef?: TableDef }[]; cells: string[]; cellParas: string[] } | null = null;
    let afterBreak = false;
    const list: { tag: string; level: number }[] = [];
    let listHtml = '';
    const fields: { inst: string; result: boolean; href: string | null; start: number }[] = [];
    let linkHref: string | null = null;
    let pending: string[] = []; // text from grouped text boxes, shown after the paragraph that holds the group

    const flushRun = () => {
      if (!runText) return;
      let h = esc(runText);
      if (runFmt.sup) h = `<sup>${h}</sup>`;
      if (runFmt.sub) h = `<sub>${h}</sub>`;
      if (runFmt.s) h = `<s>${h}</s>`;
      if (runFmt.u) h = `<u>${h}</u>`;
      if (runFmt.i) h = `<i>${h}</i>`;
      if (runFmt.b) h = `<b>${h}</b>`;
      runs.push(linkHref ? `<a href="${esc(linkHref)}">${h}</a>` : h);
      runText = '';
    };
    const addText = (t: string, f: CharProps) => {
      const key = `${f.b ? 1 : 0}${f.i ? 1 : 0}${f.u ? 1 : 0}${f.s ? 1 : 0}${f.sup ? 1 : 0}${f.sub ? 1 : 0}${linkHref ?? ''}`;
      if (key !== fmtKey) { flushRun(); fmtKey = key; runFmt = f; }
      runText += t;
    };
    const closeList = () => { while (list.length) listHtml += `</li></${list.pop()!.tag}>`; if (listHtml) { blocks.push(listHtml); listHtml = ''; } };
    const closeTable = () => {
      if (!table) return;
      if (table.cellParas.length) { table.cells.push(table.cellParas.join('')); table.cellParas = []; }
      if (table.cells.length) { table.rows.push({ cells: table.cells }); table.cells = []; }
      if (table.rows.length) blocks.push(tableHtml(table.rows));
      table = null;
    };
    const endParagraph = (pp: ParaProps | null, mark: string) => {
      flushRun();
      fmtKey = '';
      const content = runs.join('');
      runs = [];
      const p = pp ?? { istd: 0, inTable: false, ttp: false, innerTtp: false, jc: 0, ilfo: 0, ilvl: 0, pageBreakBefore: false };
      const align = p.jc === 1 ? 'center' : p.jc === 2 ? 'right' : p.jc === 3 || p.jc === 5 ? 'justify' : '';
      const style = align ? ` style="text-align: ${align}"` : '';
      if (notes) { blocks.push(content); return; }
      if (p.inTable && !p.innerTtp) {
        closeList();
        if (!table) table = { rows: [], cells: [], cellParas: [] };
        if (mark === '\x07' && p.ttp) { // row end
          if (table.cellParas.length) { table.cells.push(table.cellParas.join('')); table.cellParas = []; }
          table.rows.push({ cells: table.cells, tdef: p.tdef });
          table.cells = [];
          return;
        }
        table.cellParas.push(`<p${style}>${content}</p>`);
        if (mark === '\x07') { table.cells.push(table.cellParas.join('')); table.cellParas = []; }
        return;
      }
      if (p.innerTtp) return;
      closeTable();
      if (p.pageBreakBefore && blocks.length) { closeList(); blocks.push('<div data-page-break="true"></div>'); }
      const st = styles[p.istd];
      const name = (st?.name ?? '').toLowerCase();
      // Heading 1–9 (by built-in style number or name); Title stays a paragraph, as in .docx import.
      const named = /^heading\s*([1-9])$/.exec(name);
      const heading = !content.replace(/<[^>]+>/g, '').trim() && !content.includes('<img') ? 0 : st && st.sti >= 1 && st.sti <= 9 ? Math.min(6, st.sti) : named ? Math.min(6, Number(named[1])) : 0;
      if (p.ilfo > 0 && p.ilfo < 0x07ff) {
        const tag = lists.isBullet(p.ilfo, p.ilvl) ? 'ul' : 'ol';
        const level = Math.min(p.ilvl, list.length);
        while (list.length > level + 1) listHtml += `</li></${list.pop()!.tag}>`;
        if (list.length === level + 1) {
          if (list[level].tag !== tag) { listHtml += `</li></${list.pop()!.tag}><${tag}>`; list.push({ tag, level }); } else listHtml += '</li>';
        } else { listHtml += `<${tag}>`; list.push({ tag, level }); }
        listHtml += `<li>${content}`;
        return;
      }
      closeList();
      if (heading) blocks.push(`<h${heading}${style}>${content}</h${heading}>`);
      else if (/quote/.test(name)) blocks.push(`<blockquote><p${style}>${content}</p></blockquote>`);
      else blocks.push(`<p${style}>${content}</p>`);
      if (pending.length) { blocks.push(...pending); pending = []; }
    };

    for (let cp = from; cp < to; cp += 1) {
      const ch = chars[cp];
      if (ch === undefined) continue;
      const fc = fcs[cp];
      const cpx = findRun(chpx, fc) ?? {};
      const code = ch.charCodeAt(0);
      const marks = notes ? undefined : commentMarks.get(cp);
      if (marks) addText(marks, {});
      // Fields: begin, separator, end. Instructions are hidden; the result is shown.
      if (code === 0x13) { flushRun(); fields.push({ inst: '', result: false, href: null, start: cp }); continue; }
      if (code === 0x14 && fields.length) {
        const f = fields[fields.length - 1];
        f.result = true;
        const m = /^\s*HYPERLINK\s+(?:\\l\s+)?"([^"]*)"/i.exec(f.inst);
        if (m && fields.length === 1) { flushRun(); fmtKey = ''; f.href = /\\l\s/.test(f.inst) ? `#${m[1]}` : m[1]; linkHref = /^(https?:|mailto:|#)/i.test(f.href) ? f.href : null; }
        continue;
      }
      if (code === 0x15 && fields.length) { const f = fields.pop()!; if (f.href) { flushRun(); fmtKey = ''; linkHref = null; } continue; }
      if (fields.length && !fields[fields.length - 1].result) { fields[fields.length - 1].inst += ch; continue; }
      if (cpx.vanish) continue;
      if (cpx.del) { deletions += 1; if (code !== 0x0d && code !== 0x07) continue; }

      const noteRef = !notes ? footnotes.get(cp) ?? null : null;
      const endRef = !notes ? endnotes.get(cp) ?? null : null;
      if (noteRef || endRef) {
        const [a, b] = (noteRef ?? endRef)!;
        const base = noteRef ? ftnStart : ednStart;
        const text = story(base + a, base + b, true).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
        flushRun(); fmtKey = '';
        runs.push(`<sup data-note="${noteRef ? 'footnote' : 'endnote'}" title="${esc(text)}">*</sup>`);
        if (code === 0x02 || cpx.spec) continue;
      }
      if (code === 0x0d && afterBreak && !runs.length && !runText) { afterBreak = false; continue; }
      afterBreak = false;
      if (code === 0x0d || code === 0x07) { endParagraph(findRun(papx, fc), ch); continue; }
      if (code === 0x0c) { // page or section break
        if (notes) continue;
        if (runs.length || runText) endParagraph(findRun(papx, fc), '\r');
        closeList(); closeTable();
        const section = sectionAt.get(cp);
        blocks.push(section !== undefined ? `<p>${COMMENT_MARK}KW-SECT:${section - 1}${COMMENT_MARK}</p>` : '<div data-page-break="true"></div>');
        afterBreak = true;
        continue;
      }
      if (cpx.spec || code < 0x20) {
        if (code === 0x01 && cpx.pic !== undefined && cpx.spec) {
          const pic = readPicture(data, cpx.pic);
          if (pic === 'unsupported') unsupportedPictures += 1;
          else if (pic) { flushRun(); fmtKey = ''; runs.push(`<img src="${pic.src}" width="${pic.w}" height="${pic.h}" alt="">`); }
          continue;
        }
        if (code === 0x08 && cpx.spec) {
          const pic = floating.get(cp);
          const sh = floating.shapes.get(cp);
          const marker = sh ? textBoxMarker(sh) : null;
          const members = sh ? (floating.groups.get(sh.spid) ?? []).filter((id) => textBoxes.get(id)?.text) : [];
          const kids = sh ? floating.children.get(sh.spid) : undefined;
          if (pic && pic !== 'unsupported') { flushRun(); fmtKey = ''; runs.push(`<img src="${pic.src}" width="${pic.w}" height="${pic.h}" alt="">`); }
          else if (pic === 'unsupported') unsupportedPictures += 1;
          else if (marker) { addText(marker, {}); textBoxCount += 1; }
          else if (kids?.length || members.length) {
            // A group: each member is drawn where it sits; text that cannot be drawn is kept as paragraphs.
            let missed = false;
            const placed = new Set<number>();
            for (const k of kids ?? []) {
              const drawn = textBoxMarker(k) ?? (textBoxes.get(k.spid)?.text ? null : shapeMarker(k));
              if (drawn) { addText(drawn, {}); placed.add(k.spid); if (textBoxes.has(k.spid)) textBoxCount += 1; else shapeCount += 1; }
              else if (!textBoxes.get(k.spid)?.text && (k.fill || k.stroke)) missed = true; // an invisible frame (a drawing canvas) is nothing lost
            }
            const loose = members.filter((id) => !placed.has(id));
            for (const id of loose) pending.push(...textBoxes.get(id)!.text.split('\n').filter((l) => l.trim()).map((l) => `<p>${esc(l)}</p>`));
            textBoxCount += loose.length;
            if (missed || !kids?.length) drawings += 1; // some of the group's shapes are left out
          } else {
            const drawn = sh ? shapeMarker(sh) : null;
            if (drawn) { addText(drawn, {}); shapeCount += 1; } else drawings += 1;
          }
          continue;
        }
        if (code === 0x09) { addText('\t', cpx); continue; }
        if (code === 0x0b) { flushRun(); fmtKey = ''; runs.push('<br>'); continue; }
        if (code === 0x1e) { addText('‑', cpx); continue; }
        if (code === 0x1f) continue; // optional hyphen
        if (cpx.spec) continue; // other special characters (auto numbers, annotation marks)
        continue;
      }
      addText(ch, cpx);
    }
    if (runs.length || runText) endParagraph(null, '\r');
    if (!notes) { closeList(); closeTable(); }
    if (pending.length) blocks.push(...pending);
    return notes ? blocks.join(' ') : blocks.join('');
  };

  // The main text ends with a paragraph mark; leave it out of the last paragraph's text.
  const html = story(0, ccpText, false);

  /** A header or footer story as KaiWriter's header text: one line per paragraph, fields as tokens. */
  const headerText = (from: number, to: number): string => {
    const lines: string[] = [];
    let line = '';
    const fields: { inst: string; result: boolean; token: string | null }[] = [];
    const token = (inst: string) => (/^\s*(NUMPAGES|SECTIONPAGES)\b/i.test(inst) ? '{pages}' : /^\s*PAGE\b/i.test(inst) ? '{page}' : /^\s*TITLE\b/i.test(inst) ? '{title}' : /^\s*(DATE|CREATEDATE|SAVEDATE|PRINTDATE|TIME)\b/i.test(inst) ? '{date}' : null);
    const endLine = (fc: number | undefined) => {
      const jc = fc === undefined ? 0 : findRun(papx, fc)?.jc ?? 0;
      const text = line.replace(/^ +| +$/g, '').replace(/[\t ]+$/, '');
      if (text.trim()) lines.push(text.includes('\t') ? text : jc === 1 ? `\t${text}` : jc === 2 ? `\t\t${text}` : text);
      line = '';
    };
    for (let cp = from; cp < to; cp += 1) {
      const ch = chars[cp];
      if (ch === undefined) continue;
      const fc = fcs[cp];
      const code = ch.charCodeAt(0);
      const cpx = findRun(chpx, fc) ?? {};
      if (code === 0x13) { fields.push({ inst: '', result: false, token: null }); continue; }
      if (code === 0x14 && fields.length) { const f = fields[fields.length - 1]; f.result = true; f.token = token(f.inst); if (f.token && !fields.slice(0, -1).some((g) => g.token || !g.result)) line += f.token; continue; }
      if (code === 0x15 && fields.length) { const f = fields.pop()!; if (!f.result) { const t = token(f.inst); if (t && !fields.some((g) => !g.result)) line += t; } continue; }
      const open = fields.find((f) => !f.result || f.token);
      if (open) { const last = fields[fields.length - 1]; if (!last.result) last.inst += ch; continue; }
      if (cpx.del || cpx.vanish) continue;
      if (code === 0x0d || code === 0x07 || code === 0x0b) { endLine(code === 0x0b ? undefined : fc); continue; }
      if (code === 0x09) { line += '\t'; continue; }
      if (code === 0x1e) { line += '‑'; continue; }
      if (code < 0x20 || cpx.spec) continue;
      line += ch;
    }
    if (line) endLine(undefined);
    return lines.join('\n');
  };

  // Headers and footers (PlcfHdd): six note separators, then six stories per section:
  // even header, odd header, even footer, odd footer, first-page header, first-page footer.
  const layouts = (ends.length ? ends : [0]).map((_, k) => sectionLayout(doc, table, fcLcb(6), fcLcb(31), k));
  // A story left empty in a later section is linked to the section before (undefined here).
  const stories: (string | undefined)[][] = layouts.map(() => []);
  let headerStories = 0;
  const [fcHdd, lcbHdd] = fcLcb(11);
  if (ccpHdd > 0 && lcbHdd >= 4 * 13) {
    const n = lcbHdd / 4;
    const base = ccpText + ccpFtn;
    const at = (k: number) => table.u32(fcHdd + k * 4);
    const text = (k: number) => {
      if (k + 1 >= n) return undefined;
      const a = at(k), b = at(k + 1);
      if (!(b > a) || a > ccpHdd || b > ccpHdd) return undefined;
      return headerText(base + a, base + b);
    };
    layouts.forEach((_, s) => { stories[s] = [6, 7, 8, 9, 10, 11].map((j) => text(s * 6 + j)); });
    headerStories = stories.flat().filter(Boolean).length;
  }
  const differentOddEven = Boolean(layouts[0].differentOddEven);
  /** A section's settings with its own headers and footers (even ones only when the document uses them). */
  const withHeaders = (s: number, linked: boolean) => {
    const { newPage: _newPage, ...layout } = layouts[s];
    void _newPage;
    const [evenH, oddH, evenF, oddF, firstH, firstF] = stories[s];
    const pick = (v: string | undefined) => (linked ? v : v ?? '');
    const set = (key: 'headerText' | 'footerText' | 'evenHeaderText' | 'evenFooterText', v: string | undefined) => { const x = pick(v); if (x !== undefined && (x || linked)) layout[key] = x; };
    set('headerText', oddH); set('footerText', oddF);
    if (layout.differentFirstPage) { layout.firstHeaderText = firstH ?? ''; layout.firstFooterText = firstF ?? ''; }
    if (differentOddEven) { set('evenHeaderText', evenH); set('evenFooterText', evenF); }
    if (!differentOddEven) { delete layout.evenHeaderText; delete layout.evenFooterText; }
    return layout;
  };
  const pageLayout = withHeaders(0, false);
  const sections: WordSection[] = layouts.length > 1 ? layouts.map((l, s) => {
    const own = s === 0 ? pageLayout : withHeaders(s, true);
    const settings: WordSection['settings'] = { pageSize: own.pageSize, orientation: own.orientation === 'Landscape' ? 'Landscape' : 'Portrait', margins: own.margins, columns: own.columns ?? 1 };
    for (const key of ['customMargins', 'headerText', 'footerText', 'evenHeaderText', 'evenFooterText', 'pageNumberStart', 'differentFirstPage', 'firstHeaderText', 'firstFooterText', 'pageNumberFormat'] as const) {
      if (own[key] !== undefined) (settings as Record<string, unknown>)[key] = own[key];
    }
    return { start: l.newPage ? 'nextPage' : 'continuous', settings };
  }) : [];

  // Comment text: plain paragraphs, without the comment mark character.
  const comments: WordBinaryComment[] = annotations.map((a, k) => {
    const text = plainText(a.from, a.to);
    return { wordId: String(k), author: a.author, date: a.date ?? Date.now(), text, paraId: null, parentWordId: null, done: false };
  });

  warnings.push(`Imported Word 97–2003 text, headings, formatting, lists, tables, links, footnotes, endnotes, PNG or JPEG pictures${textBoxCount ? ', text boxes' : ''}${shapeCount ? ', drawn shapes and lines' : ''}, page size and margins${sections.length ? ` (${sections.length} sections)` : ''}${headerStories ? ', headers and footers' : ''}. Freeform shapes and pictures inside grouped drawings are not imported.`);
  if (unsupportedPictures) warnings.push(`${unsupportedPictures} picture${unsupportedPictures === 1 ? ' is' : 's are'} in a format KaiWriter cannot read (such as EMF or WMF) and ${unsupportedPictures === 1 ? 'was' : 'were'} left out.`);
  if (deletions) warnings.push('Tracked changes were accepted: deleted text is left out and inserted text is kept.');
  if (drawings) warnings.push(`${drawings} floating picture${drawings === 1 ? ' or shape was' : 's or shapes were'} left out.`);
  return { html, warnings, pageLayout, ...(comments.length ? { comments } : {}), ...(sections.length ? { sections } : {}) };
}
