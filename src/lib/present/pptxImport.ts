/**
 * PowerPoint (.pptx) import. The file is checked before anything is read from it (size, number
 * of parts, unpacked size, compression ratio, paths), external links are never fetched, and
 * macros, embedded programs and other active content are never opened. What is read: slide size
 * and order, backgrounds, text (fonts, sizes, colours, bold/italic/underline, alignment,
 * bullets and levels), pictures (with descriptions), shapes, lines, groups, tables, speaker
 * notes, hidden slides, fade transitions and timings, theme colours and fonts, and the pictures
 * and shapes on slide masters and layouts. Anything that cannot be brought in is kept as a
 * labelled placeholder where possible and always listed in `warnings`. The original file is
 * never changed.
 */
import { newId } from '../brand/brandProfile';
import { makeImage, makeShape, makeText, withGroupBounds, type DesignNode, type GroupNode, type PathPoint, type TextNode } from '../design/model';
import type { TextRun } from '../design/richText';
import { PALETTE, makeDataBlock, parseNumber, type ChartData, type ChartKind, type NumberFormat, type TableData } from '../design/dataBlock';
import { MAX_SLIDES, defaultMeta, normalizePresentation, type Presentation, type SlideMeta, type SlideSize } from './model';

const MAX_FILE = 250 * 1024 * 1024;
const MAX_ENTRIES = 10000;
const MAX_UNPACKED = 1024 * 1024 * 1024;
const MAX_RATIO = 250;
const MAX_XML = 40 * 1024 * 1024;
const EMU_PT = 12700;

export interface PptxImport { presentation: Presentation; warnings: string[] }
export interface PptxImportOptions {
  /** Makes a picture small enough to keep (the browser re-encodes on a canvas); returns null if it can't. */
  shrinkImage?: (dataUrl: string) => Promise<string | null>;
}

type Zip = import('jszip');
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const kids = (el: Element | null | undefined, local: string): Element[] => (el ? Array.from(el.children).filter((c) => c.localName === local) : []);
const kid = (el: Element | null | undefined, local: string): Element | null => kids(el, local)[0] ?? null;
const path = (el: Element | null | undefined, ...locals: string[]): Element | null => { let e = el ?? null; for (const l of locals) e = kid(e, l); return e; };
const deep = (el: Element | null | undefined, local: string): Element | null => (el ? (el.getElementsByTagNameNS(A, local)[0] ?? el.getElementsByTagNameNS(P, local)[0] ?? Array.from(el.getElementsByTagName('*')).find((e) => e.localName === local) ?? null) : null);
const attr = (el: Element | null | undefined, name: string) => el?.getAttribute(name) ?? null;
const rid = (el: Element | null | undefined, name: string) => el?.getAttributeNS(R, name) ?? el?.getAttribute(`r:${name}`) ?? null;
const num = (v: string | null, d = 0) => { if (v === null || v === '') return d; const n = Number(v); return Number.isFinite(n) ? n : d; };
const emu = (v: string | null) => num(v) / EMU_PT;

function resolve(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/'); parts.pop();
  for (const seg of target.split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg); }
  return parts.join('/');
}

interface Rel { id: string; type: string; target: string; external: boolean }
interface Part { name: string; doc: Document; rels: Map<string, Rel> }
interface Colours { scheme: Record<string, string>; map: Record<string, string> }
interface Ph { type: string; idx: string }
interface Inherited { xfrm?: Box; lvl: Array<Partial<ParaStyle>>; bodyPr?: Element | null }
interface Box { x: number; y: number; w: number; h: number }
interface ParaStyle { size: number; colour: string | null; bold: boolean; italic: boolean; font: string | null; bullet: 'bullet' | 'number' | null; align: TextNode['align'] }

/** PowerPoint's slide transition as the nearest one KaiPresent plays (fade for any it has no match for). */
function transitionOf(tr: Element | null): SlideMeta['transition'] {
  const k = Array.from(tr?.children ?? []).find((x) => x.localName !== 'sndAc' && x.localName !== 'extLst')?.localName;
  if (!k) return 'none';
  if (k === 'push' || k === 'pull') return 'push';
  if (k === 'cover') return 'cover';
  if (k === 'dissolve' || k === 'randomBar' || k === 'checker') return 'dissolve';
  if (k === 'wipe' || k === 'split' || k === 'strips' || k === 'wedge' || k === 'wheel' || k === 'circle' || k === 'diamond' || k === 'plus') return 'wipe';
  if (k === 'zoom' || k === 'newsflash') return 'zoom';
  return 'fade';
}

/* ---------- Colour ---------- */
const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
function hsl(hex: string, lumMod: number, lumOff: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; let l = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
  l = Math.max(0, Math.min(1, l * lumMod + lumOff));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t: number) => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  const out = s === 0 ? [l, l, l] : [f(h + 1 / 3), f(h), f(h - 1 / 3)];
  return `#${out.map((v) => clamp(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}
function colourOf(el: Element | null, c: Colours): { hex: string; alpha: number } | null {
  if (!el) return null;
  const clr = Array.from(el.children).find((x) => /^(srgbClr|schemeClr|sysClr|prstClr|scrgbClr|hslClr)$/.test(x.localName));
  if (!clr) return null;
  let hex: string | null = null;
  if (clr.localName === 'srgbClr') hex = `#${(attr(clr, 'val') ?? '000000').toUpperCase()}`;
  else if (clr.localName === 'sysClr') hex = `#${(attr(clr, 'lastClr') ?? (attr(clr, 'val') === 'window' ? 'FFFFFF' : '000000')).toUpperCase()}`;
  else if (clr.localName === 'schemeClr') { const v = attr(clr, 'val') ?? 'tx1'; hex = c.scheme[c.map[v] ?? v] ?? null; }
  else if (clr.localName === 'prstClr') hex = ({ black: '#000000', white: '#FFFFFF', red: '#FF0000', blue: '#0000FF', green: '#008000', yellow: '#FFFF00', gray: '#808080' } as Record<string, string>)[attr(clr, 'val') ?? ''] ?? '#000000';
  if (!hex || !/^#[0-9A-F]{6}$/.test(hex)) return null;
  let lumMod = 1, lumOff = 0, alpha = 1;
  for (const m of Array.from(clr.children)) {
    const v = num(attr(m, 'val'), 100000) / 100000;
    if (m.localName === 'lumMod') lumMod = v; else if (m.localName === 'lumOff') lumOff = v;
    else if (m.localName === 'tint') { lumMod = v; lumOff = 1 - v; } else if (m.localName === 'shade') lumMod = v;
    else if (m.localName === 'alpha') alpha = v;
  }
  if (lumMod !== 1 || lumOff !== 0) hex = hsl(hex, lumMod, lumOff);
  return { hex, alpha };
}
/** The solid colour of a fill (the first stop of a gradient), or undefined when the element has no fill. */
function fillOf(spPr: Element | null, c: Colours): { hex: string | null; alpha: number; gradient: boolean } | undefined {
  if (!spPr) return undefined;
  if (kid(spPr, 'noFill')) return { hex: null, alpha: 1, gradient: false };
  const solid = kid(spPr, 'solidFill');
  if (solid) { const v = colourOf(solid, c); return v ? { hex: v.hex, alpha: v.alpha, gradient: false } : undefined; }
  const grad = kid(spPr, 'gradFill');
  if (grad) { const gs = path(grad, 'gsLst', 'gs'); const v = colourOf(gs, c); return v ? { hex: v.hex, alpha: v.alpha, gradient: true } : undefined; }
  return undefined;
}

/* ---------- The file ---------- */
async function readZip(file: Blob, warnings: string[]): Promise<Zip> {
  if (file.size > MAX_FILE) throw new Error('This PowerPoint file is larger than 250 MB, so it was not opened.');
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(file).catch(() => { throw new Error('This is not a PowerPoint (.pptx) file, or it is damaged. Older .ppt files need saving as .pptx first.'); });
  const entries = Object.values(zip.files);
  if (entries.length > MAX_ENTRIES) throw new Error('This file holds too many parts to be a normal presentation, so it was not opened.');
  let total = 0;
  for (const e of entries) {
    if (e.name.startsWith('/') || e.name.split('/').includes('..') || e.name.includes('\\')) throw new Error('This file has unsafe paths inside it, so it was not opened.');
    const sizes = (e as unknown as { _data?: { uncompressedSize?: number; compressedSize?: number } })._data;
    const u = sizes?.uncompressedSize ?? 0, cz = sizes?.compressedSize ?? 0;
    total += u;
    if (cz > 0 && u > 2_000_000 && u / cz > MAX_RATIO) throw new Error('This file unpacks to far more than its size (a possible “zip bomb”), so it was not opened.');
  }
  if (total > MAX_UNPACKED) throw new Error('This file unpacks to more than 1 GB, so it was not opened.');
  if (!zip.file('ppt/presentation.xml')) throw new Error('This is not a PowerPoint presentation (ppt/presentation.xml is missing).');
  if (entries.some((e) => /vbaProject\.bin$/i.test(e.name))) warnings.push('This file contains macros. They were not opened or kept; KaiWriter never runs them.');
  // The spreadsheet a chart keeps its numbers in is not an embedded object the user placed; only report the others.
  const chartData = new Set<string>();
  for (const e of entries.filter((x) => /^ppt\/charts\/_rels\/.+\.rels$/i.test(x.name))) {
    for (const m of (await e.async('string')).matchAll(/Target="([^"]+)"/g)) chartData.add(m[1].split('/').pop()!.toLowerCase());
  }
  if (entries.some((e) => !e.dir && /^ppt\/(embeddings|activeX)\/./i.test(e.name) && !chartData.has(e.name.split('/').pop()!.toLowerCase()))) warnings.push('This file has embedded objects or controls (for example a spreadsheet or ActiveX). They were not opened.');
  return zip;
}

export async function readPptxFile(file: Blob, o: PptxImportOptions = {}): Promise<PptxImport> {
  const warnings: string[] = [];
  const zip = await readZip(file, warnings);
  const parser = new DOMParser();
  const cache = new Map<string, Part | null>();
  const xml = async (name: string): Promise<Document | null> => {
    const f = zip.file(name);
    if (!f) return null;
    const text = await f.async('string');
    if (text.length > MAX_XML) { warnings.push(`A part of the file (${name}) was too large to read.`); return null; }
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) { warnings.push(`A part of the file (${name}) used XML features that are not allowed, so it was skipped.`); return null; }
    const doc = parser.parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) { warnings.push(`A part of the file (${name}) is damaged and was skipped.`); return null; }
    return doc;
  };
  const part = async (name: string): Promise<Part | null> => {
    if (cache.has(name)) return cache.get(name)!;
    const doc = await xml(name);
    let out: Part | null = null;
    if (doc) {
      const rels = new Map<string, Rel>();
      const relName = name.replace(/([^/]+)$/, '_rels/$1.rels');
      const rd = await xml(relName);
      for (const r of Array.from(rd?.getElementsByTagName('Relationship') ?? [])) {
        const external = attr(r, 'TargetMode') === 'External';
        const target = attr(r, 'Target') ?? '';
        rels.set(attr(r, 'Id') ?? '', { id: attr(r, 'Id') ?? '', type: (attr(r, 'Type') ?? '').split('/').pop() ?? '', target: external ? target : resolve(name, target), external });
      }
      out = { name, doc, rels };
    }
    cache.set(name, out);
    return out;
  };
  const relOf = (pt: Part, type: string) => [...pt.rels.values()].find((r) => r.type === type && !r.external);

  const pres = await part('ppt/presentation.xml');
  if (!pres) throw new Error('The presentation inside this file is damaged and could not be read.');
  const root = pres.doc.documentElement;
  const sz = kid(root, 'sldSz');
  const W = emu(attr(sz, 'cx')) || 960, H = emu(attr(sz, 'cy')) || 540;
  const size: SlideSize = { id: 'custom', label: `Custom ${Math.round(W / 0.75)} × ${Math.round(H / 0.75)}`, w: W, h: H };
  if (Math.abs(W - 960) < 1 && Math.abs(H - 540) < 1) Object.assign(size, { id: 'wide', label: 'Widescreen 16:9' });
  else if (Math.abs(W - 720) < 1 && Math.abs(H - 540) < 1) Object.assign(size, { id: 'standard', label: 'Standard 4:3' });

  // Theme colours and fonts (from the first master's theme).
  const colours: Colours = { scheme: {}, map: { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' } };
  const fonts = { major: 'Calibri', minor: 'Calibri' };
  const slideIds = kids(kid(root, 'sldIdLst'), 'sldId');
  const firstMasterRel = rid(kid(kid(root, 'sldMasterIdLst'), 'sldMasterId'), 'id');
  const masterName = firstMasterRel ? pres.rels.get(firstMasterRel)?.target : undefined;
  const master0 = masterName ? await part(masterName) : null;
  const themeRel = master0 ? relOf(master0, 'theme') : undefined;
  const theme = themeRel ? await part(themeRel.target) : null;
  if (theme) {
    const scheme = deep(theme.doc.documentElement, 'clrScheme');
    for (const c of Array.from(scheme?.children ?? [])) { const v = colourOf(c, { scheme: {}, map: {} }); if (v) colours.scheme[c.localName] = v.hex; }
    const fs = deep(theme.doc.documentElement, 'fontScheme');
    fonts.major = attr(path(fs, 'majorFont', 'latin'), 'typeface') || fonts.major;
    fonts.minor = attr(path(fs, 'minorFont', 'latin'), 'typeface') || fonts.minor;
  }
  if (master0) {
    const map = kid(master0.doc.documentElement, 'clrMap');
    if (map) for (const a of Array.from(map.attributes)) colours.map[a.name] = a.value;
  }
  const fontName = (f: string | null) => (!f ? null : f === '+mj-lt' || f === '+mj-ea' ? fonts.major : f === '+mn-lt' || f === '+mn-ea' ? fonts.minor : f);

  const counts = { shapes: 0, pictures: 0, unsupportedPictures: 0, presets: new Set<string>(), smartArt: 0, charts: 0, media: 0, links: 0, ole: 0, gradients: 0, big: 0, tableStyles: 0, chartsIn: 0 };

  /* ---------- Picture bytes ---------- */
  const pictureUrl = async (pt: Part, embed: string | null): Promise<string | null> => {
    const r = embed ? pt.rels.get(embed) : undefined;
    if (!r) return null;
    if (r.external) { counts.links++; return null; }
    const f = zip.file(r.target);
    if (!f) return null;
    const ext = r.target.split('.').pop()!.toLowerCase();
    const mime = ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' } as Record<string, string>)[ext];
    if (!mime) { counts.unsupportedPictures++; return null; }
    const b64 = await f.async('base64');
    let url = `data:${mime};base64,${b64}`;
    if (mime === 'image/gif' || url.length > 12_000_000) {
      const small = o.shrinkImage ? await o.shrinkImage(url).catch(() => null) : null;
      if (!small) { if (mime === 'image/gif') counts.unsupportedPictures++; else counts.big++; return null; }
      url = small;
    }
    return url;
  };

  /* ---------- Placeholders and inherited styles ---------- */
  const phOf = (sp: Element): Ph | null => {
    const ph = deep(kid(sp, 'nvSpPr') ?? kid(sp, 'nvPicPr') ?? kid(sp, 'nvGraphicFramePr'), 'ph');
    return ph ? { type: attr(ph, 'type') ?? 'body', idx: attr(ph, 'idx') ?? '' } : null;
  };
  const sameKind = (a: Ph, b: Ph) => (a.idx && b.idx && a.idx === b.idx) || (a.type === b.type) || (['title', 'ctrTitle'].includes(a.type) && ['title', 'ctrTitle'].includes(b.type)) || (a.type === 'subTitle' && b.type === 'body');
  const findPh = (pt: Part | null, ph: Ph): Element | null => {
    if (!pt) return null;
    const all = Array.from(pt.doc.getElementsByTagNameNS(P, 'sp'));
    return all.find((s) => { const o2 = phOf(s); return o2 && o2.idx && o2.idx === ph.idx; })
      ?? all.find((s) => { const o2 = phOf(s); return o2 && sameKind(ph, o2); }) ?? null;
  };
  const xfrmOf = (spPr: Element | null): Box | undefined => {
    const x = kid(spPr, 'xfrm');
    const off = kid(x, 'off'), ext = kid(x, 'ext');
    if (!off || !ext) return undefined;
    return { x: emu(attr(off, 'x')), y: emu(attr(off, 'y')), w: emu(attr(ext, 'cx')), h: emu(attr(ext, 'cy')) };
  };
  const lvlStyles = (lst: Element | null): Array<Partial<ParaStyle>> => {
    const out: Array<Partial<ParaStyle>> = [];
    for (let i = 1; i <= 9; i++) {
      const p = kid(lst, `lvl${i}pPr`);
      if (!p) { out.push({}); continue; }
      const d = kid(p, 'defRPr');
      const s: Partial<ParaStyle> = {};
      if (attr(d, 'sz')) s.size = num(attr(d, 'sz')) / 100;
      if (attr(d, 'b')) s.bold = attr(d, 'b') === '1';
      if (attr(d, 'i')) s.italic = attr(d, 'i') === '1';
      const col = colourOf(kid(d, 'solidFill'), colours); if (col) s.colour = col.hex;
      const f = fontName(attr(kid(d, 'latin'), 'typeface')); if (f) s.font = f;
      if (kid(p, 'buChar')) s.bullet = 'bullet'; else if (kid(p, 'buAutoNum')) s.bullet = 'number'; else if (kid(p, 'buNone')) s.bullet = null;
      const al = attr(p, 'algn'); if (al) s.align = al === 'ctr' ? 'center' : al === 'r' ? 'right' : al === 'just' ? 'justify' : 'left';
      out.push(s);
    }
    return out;
  };
  const merge = (...ls: Array<Array<Partial<ParaStyle>>>) => Array.from({ length: 9 }, (_, i) => Object.assign({}, ...ls.map((l) => l[i] ?? {})));
  const masterText = new Map<string, { title: Array<Partial<ParaStyle>>; body: Array<Partial<ParaStyle>>; other: Array<Partial<ParaStyle>> }>();
  const masterStyles = (m: Part | null) => {
    if (!m) return { title: [], body: [], other: [] };
    let s = masterText.get(m.name);
    if (!s) {
      const tx = deep(m.doc.documentElement, 'txStyles');
      s = { title: lvlStyles(kid(tx, 'titleStyle')), body: lvlStyles(kid(tx, 'bodyStyle')), other: lvlStyles(kid(tx, 'otherStyle')) };
      masterText.set(m.name, s);
    }
    return s;
  };
  const inherited = (ph: Ph | null, layout: Part | null, master: Part | null): Inherited => {
    const ms = masterStyles(master);
    if (!ph) return { lvl: ms.other };
    const isTitle = ph.type === 'title' || ph.type === 'ctrTitle';
    const lp = findPh(layout, ph), mp = findPh(master, ph);
    const base = isTitle ? ms.title : ['body', 'subTitle', 'obj', ''].includes(ph.type) ? ms.body : ms.other;
    const mlvl = lvlStyles(path(mp, 'txBody', 'lstStyle')), llvl = lvlStyles(path(lp, 'txBody', 'lstStyle'));
    let lvl = merge(base, mlvl, llvl);
    if (ph.type === 'subTitle') lvl = lvl.map((l) => ({ ...l, bullet: null }));
    if (isTitle) lvl = lvl.map((l) => ({ ...l, bullet: null }));
    return { xfrm: xfrmOf(kid(lp, 'spPr')) ?? xfrmOf(kid(mp, 'spPr')), lvl, bodyPr: path(lp, 'txBody', 'bodyPr') ?? path(mp, 'txBody', 'bodyPr') };
  };

  /* ---------- Text ---------- */
  const textOf = (txBody: Element, box: Box, inh: Inherited, isTitle: boolean): TextNode | null => {
    const body = kid(txBody, 'bodyPr') ?? inh.bodyPr ?? null;
    const ins = (n: string, d: number) => (attr(body, n) !== null ? emu(attr(body, n)) : d);
    const scale = num(attr(kid(body, 'normAutofit'), 'fontScale'), 100000) / 100000;
    const lines: string[] = [];
    const runs: TextRun[] = [];
    let base: ParaStyle | null = null;
    let anyBullet: 'bullet' | 'number' | null = null;
    let align: TextNode['align'] | null = null;
    let lineHeight = 1.2;
    let at = 0;
    const own = lvlStyles(kid(txBody, 'lstStyle'));
    for (const p of kids(txBody, 'p')) {
      const pPr = kid(p, 'pPr');
      const lvlN = Math.min(8, num(attr(pPr, 'lvl'), 0));
      const ls: Partial<ParaStyle> = { ...inh.lvl[lvlN], ...own[lvlN] };
      let bullet = ls.bullet ?? null;
      if (kid(pPr, 'buChar')) bullet = 'bullet'; else if (kid(pPr, 'buAutoNum')) bullet = 'number'; else if (kid(pPr, 'buNone')) bullet = null;
      const al = attr(pPr, 'algn');
      const pal: TextNode['align'] = al ? (al === 'ctr' ? 'center' : al === 'r' ? 'right' : al === 'just' ? 'justify' : 'left') : ls.align ?? 'left';
      align ??= pal;
      const spc = attr(path(pPr, 'lnSpc', 'spcPct'), 'val');
      if (spc) lineHeight = Math.max(0.8, Math.min(3, (num(spc) / 100000) * 1.2));
      // Exact spacing in points (hundredths): as a multiple of the paragraph's largest font size.
      const pts = attr(path(pPr, 'lnSpc', 'spcPts'), 'val');
      if (pts) {
        const sizes = kids(p, 'r').map((r) => num(attr(kid(r, 'rPr'), 'sz'), 0) / 100).filter((n) => n > 0);
        const size = sizes.length ? Math.max(...sizes) : ls.size ?? (isTitle ? 44 : 18);
        lineHeight = Math.max(0.8, Math.min(3, num(pts) / 100 / size));
      }
      let line = bullet && lvlN ? '\t'.repeat(Math.min(4, lvlN)) : '';
      at += line.length;
      for (const r of Array.from(p.children)) {
        if (r.localName === 'br') { line += ' '; at += 1; continue; }
        if (r.localName !== 'r' && r.localName !== 'fld') continue;
        const t = Array.from(r.children).find((c) => c.localName === 't')?.textContent ?? '';
        if (!t) continue;
        const rPr = kid(r, 'rPr');
        if (kid(rPr, 'hlinkClick')) counts.links++;
        const col = colourOf(kid(rPr, 'solidFill'), colours);
        const st: ParaStyle = {
          size: (attr(rPr, 'sz') ? num(attr(rPr, 'sz')) / 100 : ls.size ?? (isTitle ? 44 : 18)) * scale,
          bold: attr(rPr, 'b') ? attr(rPr, 'b') === '1' : ls.bold ?? false,
          italic: attr(rPr, 'i') ? attr(rPr, 'i') === '1' : ls.italic ?? false,
          colour: col?.hex ?? ls.colour ?? colours.scheme[colours.map.tx1 ?? 'dk1'] ?? '#000000',
          font: fontName(attr(kid(rPr, 'latin'), 'typeface')) ?? ls.font ?? (isTitle ? fonts.major : fonts.minor),
          bullet, align: pal,
        };
        const underline = attr(rPr, 'u') !== null && attr(rPr, 'u') !== 'none';
        base ??= st;
        const diff: TextRun = { start: at, end: at + t.length };
        if (st.size !== base.size) diff.size = st.size;
        if (st.bold !== base.bold) diff.weight = st.bold ? 700 : 400;
        if (st.italic !== base.italic) diff.italic = st.italic;
        if (st.colour !== base.colour) diff.colour = st.colour ?? undefined;
        if (st.font !== base.font && st.font) diff.family = st.font;
        if (underline) diff.underline = true;
        if (Object.keys(diff).length > 2) runs.push(diff);
        line += t; at += t.length;
      }
      if (bullet) anyBullet ??= bullet;
      lines.push(line);
      at += 1;
    }
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (!lines.length || !lines.join('').trim()) return null;
    const b = base ?? { size: isTitle ? 44 : 18, bold: false, italic: false, colour: '#000000', font: fonts.minor, bullet: null, align: 'left' as const };
    const l = ins('lIns', 7.2), t = ins('tIns', 3.6), r = ins('rIns', 7.2), bt = ins('bIns', 3.6);
    const text = lines.join('\n');
    const n = makeText(text, { x: box.x + l, y: box.y + t, w: Math.max(4, box.w - l - r), h: Math.max(4, box.h - t - bt) }, {
      fontFamily: b.font ?? fonts.minor, fontSize: Math.max(1, Math.round(b.size * 10) / 10), fontWeight: b.bold ? 700 : 400, italic: b.italic,
      colour: b.colour ?? '#000000', align: align ?? 'left', lineHeight,
      ...(anyBullet ? { list: anyBullet } : {}),
      ...(runs.length ? { runs: runs.filter((x) => x.end <= text.length).slice(0, 500) } : {}),
    });
    // Middle and bottom anchoring: move the text down by the space it leaves (estimated).
    const anchor = attr(body, 'anchor');
    if (anchor === 'ctr' || anchor === 'b') {
      const used = lines.length * b.size * lineHeight;
      const room = Math.max(0, n.h - used);
      n.y += anchor === 'ctr' ? room / 2 : room;
      n.h -= anchor === 'ctr' ? room / 2 : room;
    }
    return n;
  };

  /* ---------- Shapes ---------- */
  const geom = (spPr: Element | null): { kind: 'rect' | 'ellipse' | 'line' | 'path' | 'other'; radius?: number; points?: PathPoint[]; closed?: boolean; preset?: string } => {
    const pg = kid(spPr, 'prstGeom');
    if (pg) {
      const prst = attr(pg, 'prst') ?? 'rect';
      if (prst === 'rect' || prst === 'flowChartProcess') return { kind: 'rect' };
      if (prst === 'roundRect' || prst === 'flowChartAlternateProcess') { const adj = num(attr(path(pg, 'avLst', 'gd'), 'fmla')?.replace('val ', '') ?? null, 16667); return { kind: 'rect', radius: adj / 100000 }; }
      if (prst === 'ellipse' || prst === 'flowChartConnector') return { kind: 'ellipse' };
      if (prst === 'line' || prst === 'straightConnector1') return { kind: 'line' };
      const tri: Record<string, Array<[number, number]>> = {
        triangle: [[0.5, 0], [1, 1], [0, 1]], rtTriangle: [[0, 0], [1, 1], [0, 1]], diamond: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
        parallelogram: [[0.25, 0], [1, 0], [0.75, 1], [0, 1]], trapezoid: [[0.25, 0], [0.75, 0], [1, 1], [0, 1]],
        pentagon: [[0, 0], [0.8, 0], [1, 0.5], [0.8, 1], [0, 1]], homePlate: [[0, 0], [0.8, 0], [1, 0.5], [0.8, 1], [0, 1]], chevron: [[0, 0], [0.8, 0], [1, 0.5], [0.8, 1], [0, 1], [0.2, 0.5]],
        rightArrow: [[0, 0.25], [0.7, 0.25], [0.7, 0], [1, 0.5], [0.7, 1], [0.7, 0.75], [0, 0.75]], leftArrow: [[1, 0.25], [0.3, 0.25], [0.3, 0], [0, 0.5], [0.3, 1], [0.3, 0.75], [1, 0.75]],
        hexagon: [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]], octagon: [[0.3, 0], [0.7, 0], [1, 0.3], [1, 0.7], [0.7, 1], [0.3, 1], [0, 0.7], [0, 0.3]],
      };
      if (tri[prst]) return { kind: 'path', points: tri[prst].map(([x, y]) => ({ x, y })), closed: true };
      return { kind: 'other', preset: prst };
    }
    const cg = kid(spPr, 'custGeom');
    if (cg) {
      const pth = path(cg, 'pathLst', 'path');
      const pw = num(attr(pth, 'w'), 1) || 1, phh = num(attr(pth, 'h'), 1) || 1;
      const pts: PathPoint[] = [];
      let closed = false;
      const pt = (e: Element | null) => ({ x: num(attr(e, 'x')) / pw, y: num(attr(e, 'y')) / phh });
      for (const c of Array.from(pth?.children ?? [])) {
        if (c.localName === 'moveTo' || c.localName === 'lnTo') { if (c.localName === 'moveTo' && pts.length) break; pts.push(pt(kid(c, 'pt'))); }
        else if (c.localName === 'cubicBezTo') {
          const [c1, c2, e] = kids(c, 'pt').map(pt);
          if (pts.length && c1 && c2 && e) { pts[pts.length - 1] = { ...pts[pts.length - 1], out: c1 }; pts.push({ ...e, in: c2 }); }
        } else if (c.localName === 'close') closed = true;
      }
      if (pts.length >= 2) return { kind: 'path', points: pts, closed };
    }
    return { kind: 'rect' };
  };

  const shapeNodes = async (el: Element, pt: Part, layout: Part | null, master: Part | null, fromMaster: boolean, tf: (b: Box) => Box): Promise<DesignNode[]> => {
    const out: DesignNode[] = [];
    for (const c of Array.from(el.children)) {
      if (c.localName === 'sp' || c.localName === 'cxnSp') {
        const ph = phOf(c);
        if (fromMaster && ph) continue; // master/layout placeholders only shape the slide's own text
        const spPr = kid(c, 'spPr');
        let inh = inherited(ph, layout, master);
        // A shape's theme style can set its text colour (white text on PowerPoint's blue shapes, for example).
        const fontRef = colourOf(kid(kid(c, 'style'), 'fontRef'), colours);
        if (fontRef && !ph) inh = { ...inh, lvl: inh.lvl.map((l) => ({ ...l, colour: fontRef.hex })) };
        const raw = xfrmOf(spPr) ?? inh.xfrm;
        if (!raw) continue;
        const box = tf(raw);
        const xf = kid(spPr, 'xfrm');
        const rot = num(attr(xf, 'rot')) / 60000;
        const name = attr(deep(c, 'cNvPr'), 'name') ?? 'Shape';
        const fill = fillOf(spPr, colours);
        const ln = kid(spPr, 'ln');
        const lineCol = ln && !kid(ln, 'noFill') ? colourOf(kid(ln, 'solidFill'), colours) : null;
        const lineW = ln ? emu(attr(ln, 'w')) || 0.75 : 0;
        if (fill?.gradient) counts.gradients++;
        const g = geom(spPr);
        // Shapes with no fill or outline set inherit their look from the theme's style reference.
        const style = kid(c, 'style');
        const styleFill = !fill && style ? colourOf(kid(style, 'fillRef'), colours) : null;
        const styleLine = !ln && style ? colourOf(kid(style, 'lnRef'), colours) : null;
        const fillHex = fill ? fill.hex : (c.localName === 'cxnSp' || ph ? null : styleFill?.hex ?? null);
        const strokeHex = lineCol?.hex ?? (ln ? null : (c.localName === 'cxnSp' ? styleLine?.hex ?? '#000000' : ph ? null : styleLine?.hex ?? null));
        const strokeW = lineCol || (!ln && strokeHex) ? Math.max(0.25, lineW || 0.75) : 0;
        if (fillHex || strokeHex) {
          if (g.kind === 'other') counts.presets.add(g.preset!);
          let shape: Exclude<DesignNode, TextNode | GroupNode | { type: 'image' }>;
          if (g.kind === 'ellipse') shape = makeShape('ellipse', box, fillHex, strokeHex);
          else if (g.kind === 'line') shape = { ...makeShape('line', { x: box.x, y: box.y + box.h / 2 - 0.5, w: Math.max(1, box.w), h: 1 }, null, strokeHex ?? '#000000') };
          else if (g.kind === 'path') shape = { id: newId(), name, type: 'path', x: box.x, y: box.y, w: Math.max(1, box.w), h: Math.max(1, box.h), rotation: 0, opacity: 1, points: g.points!, closed: Boolean(g.closed), fill: fillHex, stroke: strokeHex, strokeWidth: strokeW };
          else shape = { ...makeShape('rect', box, fillHex, strokeHex), ...(g.radius ? { radius: Math.min(box.w, box.h) * g.radius } : {}) };
          shape.strokeWidth = g.kind === 'line' ? Math.max(0.5, lineW || 1) : strokeW;
          shape.name = name; shape.rotation = rot;
          if (fill && fill.alpha < 1) shape.opacity = fill.alpha;
          if (attr(xf, 'flipH') === '1' && shape.type === 'path') shape.points = shape.points.map((p2) => ({ ...p2, x: 1 - p2.x, ...(p2.in ? { in: { x: 1 - p2.in.x, y: p2.in.y } } : {}), ...(p2.out ? { out: { x: 1 - p2.out.x, y: p2.out.y } } : {}) }));
          if (attr(xf, 'flipV') === '1' && shape.type === 'path') shape.points = shape.points.map((p2) => ({ ...p2, y: 1 - p2.y, ...(p2.in ? { in: { x: p2.in.x, y: 1 - p2.in.y } } : {}), ...(p2.out ? { out: { x: p2.out.x, y: 1 - p2.out.y } } : {}) }));
          if (fromMaster) shape.locked = true;
          out.push(shape); counts.shapes++;
        }
        const tx = kid(c, 'txBody');
        if (tx) {
          const t = textOf(tx, box, inh, Boolean(ph && (ph.type === 'title' || ph.type === 'ctrTitle')));
          if (t) { t.name = name; t.rotation = rot; if (fromMaster) t.locked = true; out.push(t); }
        }
      } else if (c.localName === 'pic') {
        const spPr = kid(c, 'spPr');
        const ph = phOf(c);
        const raw = xfrmOf(spPr) ?? (ph ? inherited(ph, layout, master).xfrm : undefined);
        if (!raw) continue;
        const box = tf(raw);
        const nv = deep(c, 'cNvPr');
        if (deep(c, 'videoFile') || deep(c, 'audioFile') || deep(c, 'wavAudioFile')) counts.media++;
        const blip = deep(kid(c, 'blipFill'), 'blip');
        const url = await pictureUrl(pt, rid(blip, 'embed') ?? rid(blip, 'link'));
        const rot = num(attr(kid(spPr, 'xfrm'), 'rot')) / 60000;
        if (!url) {
          const ph2 = makeShape('rect', box, '#E5E7EB', '#9CA3AF');
          ph2.name = `Picture not imported: ${attr(nv, 'name') ?? ''}`.trim(); ph2.rotation = rot;
          out.push(ph2);
          continue;
        }
        const src = kid(kid(c, 'blipFill'), 'srcRect');
        const img = makeImage(url, box, Math.max(1, Math.round(box.w * 2)), Math.max(1, Math.round(box.h * 2)), attr(nv, 'name') ?? 'Picture');
        img.fit = src ? 'cover' : 'fill';
        img.rotation = rot;
        const descr = attr(nv, 'descr');
        if (descr) img.alt = descr.slice(0, 1000);
        if (fromMaster) img.locked = true;
        out.push(img); counts.pictures++;
      } else if (c.localName === 'grpSp') {
        const gx = kid(kid(c, 'grpSpPr'), 'xfrm');
        const off = kid(gx, 'off'), ext = kid(gx, 'ext'), cOff = kid(gx, 'chOff'), cExt = kid(gx, 'chExt');
        const outer = { x: emu(attr(off, 'x')), y: emu(attr(off, 'y')), w: emu(attr(ext, 'cx')), h: emu(attr(ext, 'cy')) };
        const inner = { x: emu(attr(cOff, 'x')), y: emu(attr(cOff, 'y')), w: emu(attr(cExt, 'cx')) || outer.w, h: emu(attr(cExt, 'cy')) || outer.h };
        const sx = inner.w ? outer.w / inner.w : 1, sy = inner.h ? outer.h / inner.h : 1;
        const childTf = (b: Box) => tf({ x: outer.x + (b.x - inner.x) * sx, y: outer.y + (b.y - inner.y) * sy, w: b.w * sx, h: b.h * sy });
        const children = await shapeNodes(c, pt, layout, master, fromMaster, childTf);
        if (children.length > 1) {
          const g: GroupNode = withGroupBounds({ id: newId(), name: attr(deep(c, 'cNvPr'), 'name') ?? 'Group', type: 'group', x: 0, y: 0, w: 0, h: 0, rotation: 0, opacity: 1, children, ...(fromMaster ? { locked: true } : {}) });
          out.push(g);
        } else out.push(...children);
      } else if (c.localName === 'graphicFrame') {
        const xf = kid(c, 'xfrm');
        const off = kid(xf, 'off'), ext = kid(xf, 'ext');
        const box = tf({ x: emu(attr(off, 'x')), y: emu(attr(off, 'y')), w: emu(attr(ext, 'cx')), h: emu(attr(ext, 'cy')) });
        const data = deep(c, 'graphicData');
        const uri = attr(data, 'uri') ?? '';
        const tbl = deep(data, 'tbl');
        if (tbl) { const t = tableBlock(tbl, box) ?? tableNodes(tbl, box); if (t) out.push(t); continue; }
        if (uri.endsWith('/chart')) {
          const chartRel = rid(deep(data, 'chart'), 'id');
          const target = chartRel ? pt.rels.get(chartRel) : undefined;
          const chartPart = target && !target.external ? await part(target.target) : null;
          const chart = chartPart ? chartBlock(chartPart.doc, box) : null;
          if (chart) { out.push(chart); counts.chartsIn++; continue; }
        }
        const label = uri.endsWith('/chart') ? 'Chart' : uri.endsWith('/diagram') ? 'SmartArt diagram' : uri.includes('ole') ? 'Embedded object' : 'Object';
        if (label === 'Chart') counts.charts++; else if (label === 'SmartArt diagram') counts.smartArt++; else counts.ole++;
        const holder = makeShape('rect', box, '#F3F4F6', '#9CA3AF');
        holder.name = `${label} (not imported)`;
        const note = makeText(`${label} from PowerPoint — not imported yet`, { x: box.x + 8, y: box.y + box.h / 2 - 10, w: Math.max(20, box.w - 16), h: 20 }, { fontSize: 12, colour: '#4B5563', align: 'center' });
        out.push(holder, note);
      }
    }
    return out;
  };

  /** A plain PowerPoint table (no merged cells, no cell colours of its own) as an editable KaiPresent table. */
  const tableBlock = (tbl: Element, box: Box): GroupNode | null => {
    const cols = kids(kid(tbl, 'tblGrid'), 'gridCol').map((g) => emu(attr(g, 'w')));
    const trs = kids(tbl, 'tr');
    if (!cols.length || !trs.length || trs.length > 60 || cols.length > 20) return null;
    const tblPr = kid(tbl, 'tblPr');
    const styled = Boolean(kid(tblPr, 'tableStyleId'));
    let size = 0, font: string | null = null, colour: string | null = null;
    const rows: string[][] = [];
    // A table without a style can still have a plain look: one colour per row (a header, banded rows).
    const rowFills: Array<string | null> = [];
    for (const tr of trs) {
      const tcs = kids(tr, 'tc');
      if (tcs.length !== cols.length) return null;
      const row: string[] = [];
      const fills = new Set<string | null>();
      for (const tc of tcs) {
        if (attr(tc, 'gridSpan') || attr(tc, 'rowSpan') || attr(tc, 'hMerge') || attr(tc, 'vMerge')) return null;
        const tcPr = kid(tc, 'tcPr');
        fills.add(styled ? null : fillOf(tcPr, colours)?.hex ?? null);
        const paras = kids(kid(tc, 'txBody'), 'p');
        row.push(paras.map((p) => Array.from(p.getElementsByTagNameNS(A, 't')).map((t) => t.textContent ?? '').join('')).join('\n').trim().slice(0, 2000));
        const rPr = paras.flatMap((p) => kids(p, 'r')).map((r) => kid(r, 'rPr')).find(Boolean) ?? null;
        if (!size && attr(rPr, 'sz')) size = num(attr(rPr, 'sz')) / 100;
        font ??= fontName(attr(kid(rPr, 'latin'), 'typeface'));
        colour ??= trs.indexOf(tr) > 0 ? colourOf(kid(rPr, 'solidFill'), colours)?.hex ?? null : null;
      }
      if (fills.size > 1) return null;
      rowFills.push([...fills][0] ?? null);
      rows.push(row);
    }
    let header = styled && attr(tblPr, 'firstRow') === '1', banded = styled && attr(tblPr, 'bandRow') === '1';
    let accent = colours.scheme.accent1 ?? '#4472C4';
    if (!styled && rowFills.some(Boolean)) {
      const [f0, f1, f2] = rowFills;
      header = Boolean(f0) && rows.length > 1 && f0 !== f1;
      if (header && f0) accent = f0;
      const body = rowFills.slice(header ? 1 : 0);
      banded = body.length > 1 && body.every((f, i) => f === body[i % 2]) && body[0] !== body[1];
      // Anything else (one colour per row with no pattern) can't be kept as an editable table's look.
      if (!header && !banded && new Set(rowFills).size > 1) return null;
      if (!banded && body.some((f) => f && f !== '#FFFFFF')) return null;
      void f2;
    }
    const total = cols.reduce((a, b) => a + b, 0) || 1;
    const data: TableData = {
      kind: 'table', rows, header, banded, accent, cols: cols.map((c) => c / total), fontFamily: font ?? fonts.minor, fontSize: size || 18,
      colour: colour ?? colours.scheme[colours.map.tx1 ?? 'dk1'] ?? '#000000',
    };
    const h = trs.reduce((a, tr) => a + emu(attr(tr, 'h')), 0) || box.h;
    if (styled) counts.tableStyles++;
    return makeDataBlock(data, { x: box.x, y: box.y, w: box.w, h: Math.max(h, box.h) });
  };

  /** A PowerPoint chart (column, bar, line, area, pie or doughnut) as an editable KaiPresent chart, with its numbers. */
  const chartBlock = (doc: Document, box: Box): GroupNode | null => {
    const root3 = doc.documentElement;
    const plot = deep(root3, 'plotArea');
    if (!plot) return null;
    const kinds: Record<string, ChartKind> = { barChart: 'column', bar3DChart: 'column', lineChart: 'line', line3DChart: 'line', areaChart: 'area', area3DChart: 'area', pieChart: 'pie', pie3DChart: 'pie', ofPieChart: 'pie', doughnutChart: 'doughnut' };
    const group = Array.from(plot.children).find((c) => kinds[c.localName]);
    if (!group) return null;
    let chart = kinds[group.localName];
    if (chart === 'column' && attr(kid(group, 'barDir'), 'val') === 'bar') chart = 'bar';
    const points = (ref: Element | null): string[] => {
      const cache = ref ? (deep(ref, 'strCache') ?? deep(ref, 'numCache') ?? deep(ref, 'multiLvlStrCache') ?? deep(ref, 'strLit') ?? deep(ref, 'numLit')) : null;
      const n = num(attr(kid(cache, 'ptCount'), 'val'), 0);
      const out: string[] = Array.from({ length: Math.min(200, n) }, () => '');
      // Multi-level category labels: the first level holds the labels shown next to the axis.
      const holder = cache?.localName === 'multiLvlStrCache' ? kid(cache, 'lvl') : cache;
      for (const pt2 of kids(holder, 'pt')) { const i = num(attr(pt2, 'idx'), -1); if (i >= 0 && i < out.length) out[i] = kid(pt2, 'v')?.textContent ?? ''; }
      return out;
    };
    const sers = kids(group, 'ser').slice(0, 12);
    if (!sers.length) return null;
    const categories = points(kid(sers[0], 'cat'));
    let fmt = '';
    const series = sers.map((s, i) => {
      const vals = points(kid(s, 'val'));
      const code = deep(kid(s, 'val'), 'formatCode')?.textContent ?? '';
      if (code && code !== 'General') fmt ||= code;
      // Pie slices carry their colours on each data point.
      const point0 = kid(kids(s, 'dPt')[0] ?? null, 'spPr');
      const own = colourOf(kid(kid(s, 'spPr'), 'solidFill'), colours)?.hex, first = colourOf(kid(point0, 'solidFill'), colours)?.hex;
      const col = (chart === 'pie' || chart === 'doughnut' ? first ?? own : own ?? first) ?? colours.scheme[`accent${(i % 6) + 1}`] ?? PALETTE[i % PALETTE.length];
      return { name: (deep(kid(s, 'tx'), 'v')?.textContent ?? '').slice(0, 200) || `Series ${i + 1}`, colour: col, values: vals.map((v) => parseNumber(v) ?? 0) };
    });
    const n = Math.max(categories.length, ...series.map((s) => s.values.length));
    if (!n) return null;
    const cats = Array.from({ length: n }, (_, i) => categories[i] || `Item ${i + 1}`);
    const numFmt = (el: Element | null) => { const c = attr(kid(el, 'numFmt'), 'formatCode'); return c && c !== 'General' ? c : ''; };
    fmt ||= numFmt(kid(plot, 'valAx')) || numFmt(kid(group, 'dLbls')) || numFmt(kid(sers[0], 'dLbls'));
    const format: NumberFormat = /%/.test(fmt) ? 'percent' : /£/.test(fmt) ? 'gbp' : /\$/.test(fmt) ? 'usd' : /€/.test(fmt) ? 'eur' : /0\.00/.test(fmt) ? 'decimal' : 'plain';
    const titleEl = kid(kid(root3, 'chart'), 'title');
    const title = titleEl ? Array.from(titleEl.getElementsByTagNameNS(A, 't')).map((t) => t.textContent ?? '').join('').trim() : '';
    const dl = kid(group, 'dLbls') ?? kid(sers[0], 'dLbls');
    const data: ChartData = {
      kind: 'chart', chart, title: title.slice(0, 300), categories: cats,
      series: series.map((s) => ({ ...s, values: cats.map((_, i) => s.values[i] ?? 0) })),
      legend: Boolean(kid(kid(root3, 'chart'), 'legend')), dataLabels: attr(kid(dl, 'showVal'), 'val') === '1' || attr(kid(dl, 'showPercent'), 'val') === '1',
      gridlines: Boolean(deep(kid(plot, 'valAx'), 'majorGridlines')), format, fontFamily: fonts.minor, colour: colours.scheme[colours.map.tx1 ?? 'dk1'] ?? '#404040',
    };
    return makeDataBlock(data, box, title ? `Chart: ${title.slice(0, 40)}` : 'Chart');
  };

  /** A PowerPoint table as cell rectangles and cell text, grouped. */
  const tableNodes = (tbl: Element, box: Box): DesignNode | null => {
    const cols = kids(kid(tbl, 'tblGrid'), 'gridCol').map((g) => emu(attr(g, 'w')));
    const rows = kids(tbl, 'tr');
    if (!cols.length || !rows.length) return null;
    // Table styles live in PowerPoint's built-in style list; their usual look (a coloured header row and
    // banded rows in the first accent colour) is drawn where a cell sets no fill of its own.
    const tblPr = kid(tbl, 'tblPr');
    const styled = Boolean(kid(tblPr, 'tableStyleId'));
    const accent = colours.scheme.accent1 ?? '#4472C4';
    const headerRow = styled && attr(tblPr, 'firstRow') === '1';
    const banded = styled && attr(tblPr, 'bandRow') === '1';
    if (styled) counts.tableStyles++;
    const sx = box.w / Math.max(1, cols.reduce((a, b) => a + b, 0));
    const children: DesignNode[] = [];
    let y = box.y;
    for (const [ri, tr] of rows.entries()) {
      const h = emu(attr(tr, 'h'));
      let x = box.x;
      const isHead = headerRow && ri === 0;
      const band = banded && !isHead ? ((ri - (headerRow ? 1 : 0)) % 2 === 0 ? hsl(accent, 0.4, 0.6) : hsl(accent, 0.2, 0.8)) : null;
      kids(tr, 'tc').forEach((tc, ci) => {
        const span = Math.max(1, num(attr(tc, 'gridSpan'), 1));
        const w = cols.slice(ci, ci + span).reduce((a, b) => a + b, 0) * sx || (cols[ci] ?? 0) * sx;
        if (attr(tc, 'hMerge') !== '1' && attr(tc, 'vMerge') !== '1') {
          const tcPr = kid(tc, 'tcPr');
          const f = fillOf(tcPr, colours);
          const cell = makeShape('rect', { x, y, w, h }, f ? f.hex : isHead ? accent : band ?? (styled ? hsl(accent, 0.2, 0.8) : null), styled ? '#FFFFFF' : '#BFBFBF');
          cell.strokeWidth = 0.75; cell.name = 'Table cell';
          children.push(cell);
          const tx = kid(tc, 'txBody');
          const lvl = isHead ? masterStyles(master0).other.map((l) => ({ ...l, colour: '#FFFFFF', bold: true })) : masterStyles(master0).other;
          if (tx) { const t = textOf(tx, { x, y, w, h }, { lvl }, false); if (t) { t.name = 'Cell text'; children.push(t); } }
        }
        x += (cols[ci] ?? 0) * sx;
      });
      y += h;
    }
    return withGroupBounds({ id: newId(), name: 'Table', type: 'group', x: 0, y: 0, w: 0, h: 0, rotation: 0, opacity: 1, children });
  };

  /* ---------- Slides ---------- */
  const artboards: Presentation['deck']['artboards'] = [];
  const metas: Record<string, SlideMeta> = {};
  if (slideIds.length > MAX_SLIDES) warnings.push(`This presentation has ${slideIds.length} slides; only the first ${MAX_SLIDES} were opened.`);
  for (const [i, s] of slideIds.slice(0, MAX_SLIDES).entries()) {
    const target = pres.rels.get(rid(s, 'id') ?? '')?.target;
    const slide = target ? await part(target) : null;
    if (!slide) { warnings.push(`Slide ${i + 1} could not be read and was left out.`); continue; }
    const layoutRel = relOf(slide, 'slideLayout');
    const layout = layoutRel ? await part(layoutRel.target) : null;
    const masterRel = layout ? relOf(layout, 'slideMaster') : undefined;
    const master = masterRel ? await part(masterRel.target) : master0;
    const root2 = slide.doc.documentElement;
    const cSld = kid(root2, 'cSld');
    const id = newId();
    // Background: the slide's own, else the layout's, else the master's.
    let background: string | null = '#FFFFFF';
    const bgNodes: DesignNode[] = [];
    for (const src of [slide, layout, master]) {
      const bg = path(src?.doc.documentElement, 'cSld', 'bg');
      if (!bg || !src) continue;
      const bgPr = kid(bg, 'bgPr');
      const f = fillOf(bgPr, colours);
      if (f?.hex) { background = f.hex; break; }
      const ref = kid(bg, 'bgRef');
      if (ref) { const v = colourOf(ref, colours); if (v) { background = v.hex; break; } }
      const blip = deep(kid(bgPr, 'blipFill'), 'blip');
      if (blip) {
        const url = await pictureUrl(src, rid(blip, 'embed'));
        if (url) { const img = makeImage(url, { x: 0, y: 0, w: W, h: H }, Math.round(W * 2), Math.round(H * 2), 'Background picture'); img.fit = 'cover'; img.locked = true; bgNodes.push(img); }
        break;
      }
    }
    const children: DesignNode[] = [...bgNodes];
    const ident = (b: Box) => b;
    if (attr(cSld, 'showMasterSp') !== '0' && attr(root2, 'showMasterSp') !== '0') {
      if (master && attr(layout?.doc.documentElement, 'showMasterSp') !== '0') children.push(...await shapeNodes(path(master.doc.documentElement, 'cSld', 'spTree')!, master, null, master, true, ident));
      if (layout) children.push(...await shapeNodes(path(layout.doc.documentElement, 'cSld', 'spTree')!, layout, layout, master, true, ident));
    }
    const tree = kid(cSld, 'spTree');
    if (tree) children.push(...await shapeNodes(tree, slide, layout, master, false, ident));
    // Notes: the body placeholder of the notes page.
    const notesRel = relOf(slide, 'notesSlide');
    let notes = '';
    if (notesRel) {
      const np = await part(notesRel.target);
      for (const sp of Array.from(np?.doc.getElementsByTagNameNS(P, 'sp') ?? [])) {
        const ph = phOf(sp);
        if (ph?.type !== 'body') continue;
        notes = kids(kid(sp, 'txBody'), 'p').map((p) => Array.from(p.getElementsByTagNameNS(A, 't')).map((t) => t.textContent ?? '').join('')).join('\n').trim();
      }
    }
    const tr = kid(root2, 'transition') ?? deep(kid(root2, 'AlternateContent'), 'transition');
    const meta: SlideMeta = {
      ...defaultMeta('blank'), notes: notes.slice(0, 20000), hidden: attr(root2, 'show') === '0',
      transition: transitionOf(tr),
      advanceAfter: tr && attr(tr, 'advTm') ? Math.min(3600, Math.round(num(attr(tr, 'advTm')) / 1000)) : 0,
    };
    const name = attr(cSld, 'name') || (children.find((n) => n.type === 'text') as TextNode | undefined)?.text.split('\n')[0].slice(0, 60) || `Slide ${i + 1}`;
    artboards.push({ id, name, x: 0, y: 0, w: W, h: H, background, unit: 'px', bleed: 0, safe: 0, children });
    metas[id] = meta;
  }
  if (!artboards.length) throw new Error('No slides could be read from this file.');

  if (counts.chartsIn) warnings.push(`${counts.chartsIn} chart${counts.chartsIn === 1 ? ' was' : 's were'} brought in as editable KaiPresent charts with their data; check the colours and labels.`);
  if (counts.charts) warnings.push(`${counts.charts} chart${counts.charts === 1 ? '' : 's'} could not be brought in yet; a labelled box marks where each one was.`);
  if (counts.smartArt) warnings.push(`${counts.smartArt} SmartArt diagram${counts.smartArt === 1 ? '' : 's'} could not be brought in; a labelled box marks where each one was.`);
  if (counts.ole) warnings.push(`${counts.ole} embedded object${counts.ole === 1 ? '' : 's'} could not be brought in; a labelled box marks where each one was.`);
  if (counts.unsupportedPictures) warnings.push(`${counts.unsupportedPictures} picture${counts.unsupportedPictures === 1 ? ' is' : 's are'} in a format KaiWriter can’t show (such as EMF, WMF or TIFF); a grey box marks each one.`);
  if (counts.big) warnings.push(`${counts.big} very large picture${counts.big === 1 ? '' : 's'} could not be kept; a grey box marks each one.`);
  if (counts.media) warnings.push(`${counts.media} video or sound clip${counts.media === 1 ? '' : 's'} were not imported; their cover pictures are kept where available.`);
  if (counts.links) warnings.push(`${counts.links} link${counts.links === 1 ? '' : 's'} came in as plain text, and nothing outside the file was opened.`);
  if (counts.tableStyles) warnings.push(`${counts.tableStyles} table${counts.tableStyles === 1 ? ' uses' : 's use'} a PowerPoint table style; its colours were matched approximately.`);
  if (counts.gradients) warnings.push(`${counts.gradients} gradient fill${counts.gradients === 1 ? ' was' : 's were'} brought in as a solid colour.`);
  if (counts.presets.size) warnings.push(`Some shapes PowerPoint draws in special forms (${[...counts.presets].slice(0, 6).join(', ')}${counts.presets.size > 6 ? '…' : ''}) came in as rectangles.`);

  const now = Date.now();
  const raw = {
    format: 'kaipresent', version: 1, id: newId(),
    name: 'Imported presentation', description: '', author: '', brandId: null, createdAt: now, updatedAt: now, size,
    deck: { format: 'kaiwriter-design', version: 2, id: newId(), name: 'Imported presentation', brandId: null, createdAt: now, updatedAt: now, artboards },
    slides: metas, sections: [],
  };
  const report = { droppedSlides: 0 };
  const p = normalizePresentation(raw, report);
  if (!p) throw new Error('The slides in this file could not be turned into a presentation.');
  return { presentation: p, warnings };
}

/** Uses the file's title or its name (without .pptx) for the new presentation. */
export async function readPptxNamed(file: File, o?: PptxImportOptions): Promise<PptxImport> {
  const r = await readPptxFile(file, o);
  const name = file.name.replace(/\.pptx$/i, '').trim().slice(0, 120) || 'Imported presentation';
  return { ...r, presentation: { ...r.presentation, name, deck: { ...r.presentation.deck, name } } };
}
