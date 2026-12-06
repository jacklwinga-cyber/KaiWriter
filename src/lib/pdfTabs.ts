/**
 * Tab stops in the PDF. pdfmake has no tabs and cannot measure text while the
 * document is described, so a tabbed line becomes side-by-side columns: each
 * piece of text sits in a column placed at its tab stop and aligned as the
 * stop says, with text widths estimated from the font size. Leaders are a
 * column of dots (or dashes or underscores) filling the gap.
 */
import { nextTabStop, type TabStop } from './paragraphFormat';
import { PX_TO_PT } from './tableLayout';

export interface TabRegion {
  start: number;
  end: number;
  align: 'left' | 'center' | 'right';
  /** The piece of text shown (index into the pieces), or a leader. */
  piece?: number;
  leader?: string;
}

const LEADER_CHAR = { dot: '.', hyphen: '-', underscore: '_' } as const;
/** Rough glyph widths as a share of the font size (generous, so text doesn't wrap). */
const CHAR_EM = 0.58;
const LEADER_EM = { dot: 0.3, hyphen: 0.36, underscore: 0.52 } as const;

export interface TabLayoutOptions {
  /** The paragraph's left edge from the page margin, pt. */
  offset: number;
  /** First-line indent, pt (positive only). */
  firstLine: number;
  /** Width of the paragraph box, pt. */
  width: number;
  fontSize: number;
}

/**
 * Where each piece of a tabbed line goes, in pt from the paragraph's left edge;
 * null when the stops don't fit (the caller falls back to spaces).
 */
export function layoutTabRegions(pieceLengths: number[], stops: TabStop[], o: TabLayoutOptions): TabRegion[] | null {
  const est = (chars: number) => chars * o.fontSize * CHAR_EM;
  const regions: TabRegion[] = [{ start: o.firstLine, end: o.width, align: 'left', piece: 0 }];
  let textEnd = o.firstLine + est(pieceLengths[0] ?? 0);
  let last = regions[0];
  for (let k = 1; k < pieceLengths.length; k++) {
    const stop = nextTabStop((textEnd + o.offset) / PX_TO_PT, stops);
    const at = stop.position * PX_TO_PT - o.offset;
    if (at > o.width + 0.5 || at < 0) return null;
    const w = est(pieceLengths[k]);
    let region: TabRegion;
    if (stop.align === 'left') region = { start: at, end: o.width, align: 'left', piece: k };
    else if (stop.align === 'center') {
      const start = Math.max(textEnd, at - w / 2 - 2);
      region = { start, end: Math.min(o.width, at + (at - start)), align: 'center', piece: k };
    } else {
      region = { start: Math.max(textEnd, at - w - 2), end: at, align: 'right', piece: k };
    }
    if (region.end - region.start < 1) return null;
    const leader = stop.leader && stop.leader !== 'none' ? stop.leader : null;
    // A left-aligned piece before runs up to this one, or to its leader.
    if (last.align === 'left') last.end = leader ? Math.min(region.start, Math.max(textEnd, last.start + 1)) : region.start;
    if (leader) {
      const count = Math.floor((region.start - last.end - 2) / (o.fontSize * LEADER_EM[leader]));
      if (count > 0) regions.push({ start: last.end, end: region.start, align: 'right', leader: LEADER_CHAR[leader].repeat(count) });
    }
    regions.push(region);
    last = region;
    textEnd = region.align === 'left' ? region.start + w : region.align === 'center' ? at + w / 2 : region.end;
  }
  return regions;
}
