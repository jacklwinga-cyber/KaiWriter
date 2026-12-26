/**
 * Works out where each page ends, the same way a printer would: a block that
 * doesn't fit on the current page moves to the next one, a block taller than a
 * page is split at the page height, and a manual page break always starts a
 * new page.
 */
export function computePageBreaks(
  blocks: Array<{ top: number; bottom: number; isPageBreak: boolean }>,
  contentHeight: number,
): number[] {
  const breaks: number[] = [];
  let pageStart = 0;
  for (const block of blocks) {
    if (block.isPageBreak) {
      breaks.push(block.bottom);
      pageStart = block.bottom;
      continue;
    }
    if (block.bottom > pageStart + contentHeight && block.top > pageStart) {
      breaks.push(block.top);
      pageStart = block.top;
    }
    while (block.bottom > pageStart + contentHeight) {
      pageStart += contentHeight;
      breaks.push(pageStart);
    }
  }
  return breaks;
}

/** A block (a child of the editor root) measured in the continuous layout, without any page gaps. */
export interface FlowBlock {
  top: number;
  bottom: number;
  isPageBreak?: boolean;
  /** Headings: keep on the same page as the next block. */
  keepWithNext?: boolean;
  /** Paragraphs can be split between lines, lists between items. */
  splittable?: boolean;
  /** Fewest lines (or items) left on either page when splitting: 2 for widow and orphan control. */
  minPerPage?: number;
  /** Fewest lines kept on the page the block starts on, if more than minPerPage (a table keeps its heading row with a row). */
  minFirst?: number;
  /** Room its footnotes need at the bottom of the page it starts on. */
  notes?: number;
}

/** Where the lines of a block are, relative to the block's top, in the continuous layout. */
export type LineBoxes = Array<{ top: number; bottom: number }>;

export interface PageFlow {
  /** Space added above a block so it starts on the next page. */
  pushes: Map<number, number>;
  /** Gaps inserted between the lines of a paragraph: offset (from the block top, before the gap) and size. */
  splits: Map<number, Array<{ at: number; gap: number }>>;
  pages: number;
  /** The page (1-based) each block starts on. */
  blockPages: number[];
  /** Where each block starts once the gaps are added. */
  blockTops: number[];
}

/**
 * Flows blocks onto pages, the way Word's print layout does: a block that
 * doesn't fit moves to the next page; a heading moves with the block after it;
 * a paragraph is split between lines, keeping at least two lines on each page
 * (widow and orphan control); a manual page break starts a new page. A block
 * taller than a page (a big table, a picture) is left to cross the page edge.
 *
 * Pages are `stride` apart (page height plus the gap between pages); the text
 * area of page n starts at (n - 1) × stride and is `contentHeight` tall.
 */
export function flowPages(
  blocks: FlowBlock[],
  contentHeight: number,
  stride: number,
  getLines: (index: number) => LineBoxes | null = () => null,
  /** Extra room on a page that has footnotes (the separator line). */
  noteSeparator = 0,
): PageFlow {
  // Room taken by footnotes on each page.
  const noteRoom: number[] = [];
  const roomOn = (p: number, extra = 0) => {
    const used = (noteRoom[p] ?? 0) + extra;
    return used > 0 ? used + noteSeparator : 0;
  };
  const pushes = new Map<number, number>();
  const splits = new Map<number, Array<{ at: number; gap: number }>>();
  const blockPages: number[] = [];
  const C = contentHeight;
  const pageOf = (y: number) => Math.max(0, Math.floor(y / stride));
  const eps = 0.5;
  let shift = 0;
  let forceNewPageAfter = -1; // page index a manual break ends
  let end = 0;
  // Each block's top after the gaps above it (kept so a heading can be moved back).
  const placedTop: number[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    let top = block.top + shift;
    let page = pageOf(top);
    // A block that would start in the gap between pages, or after a manual break, starts on the next page.
    let target = -1;
    if (forceNewPageAfter >= 0 && page <= forceNewPageAfter) target = (forceNewPageAfter + 1) * stride;
    else if (top > page * stride + C - roomOn(page) - eps && i > 0) target = (page + 1) * stride;
    if (target > top && i > 0) {
      const push = target - top;
      pushes.set(i, (pushes.get(i) ?? 0) + push);
      shift += push;
      top += push;
      page = pageOf(top);
    }
    forceNewPageAfter = -1;
    const height = block.bottom - block.top;
    let bottom = top + height;
    const pageBottom = page * stride + C - roomOn(page, block.notes ?? 0);

    const atPageTop = top <= page * stride + eps;
    // A block starting at the top of a page is only split (it gains nothing by moving).
    if (bottom > pageBottom + eps && (!atPageTop || block.splittable) && !block.isPageBreak) {
      // Doesn't fit. Split a paragraph between lines, if two lines fit here and two go over.
      const lines = block.splittable ? getLines(i) : null;
      let split = false;
      const m = block.minPerPage ?? 2;
      // Keep minFirst lines together only where that can work: not at the top of a page (nothing is
      // gained by moving) and not when those lines are taller than a page anyway.
      const wantFirst = Math.max(m, block.minFirst ?? m);
      const first = atPageTop || !lines || lines.length < wantFirst || lines[wantFirst - 1].bottom - lines[0].top > C ? m : wantFirst;
      if (lines && lines.length >= first + m) {
        let fit = 0;
        while (fit < lines.length && top + lines[fit].bottom <= pageBottom + eps) fit++;
        if (lines.length - fit < m) fit = lines.length - m; // widow: take another line over
        if (fit >= first) {
          const blockSplits: Array<{ at: number; gap: number }> = [];
          let offset = 0; // gaps already added inside this block
          let p = page;
          let from = fit;
          while (from < lines.length) {
            const at = lines[from].top;
            const gap = (p + 1) * stride - (top + at + offset);
            blockSplits.push({ at, gap });
            offset += gap;
            p += 1;
            // Does the rest fit on page p? If not, split again.
            const limit = p * stride + C;
            let next = from;
            while (next < lines.length && top + lines[next].bottom + offset <= limit + eps) next++;
            if (next >= lines.length) break;
            if (lines.length - next < m) next = lines.length - m;
            if (next < from + m) break; // too few lines per page: let the rest run over
            from = next;
          }
          splits.set(i, blockSplits);
          shift += offset;
          bottom += offset;
          split = true;
        }
      }
      if (!split && height <= C && !atPageTop) {
        // Move to the next page, taking any headings just before it along.
        let j = i;
        while (j > 0 && blocks[j - 1].keepWithNext && !blocks[j - 1].isPageBreak && pageOf(placedTop[j - 1]) === page && placedTop[j - 1] > page * stride + eps) j--;
        const push = (page + 1) * stride - placedTopOr(j, top);
        if (j < i) {
          pushes.set(j, (pushes.get(j) ?? 0) + push);
          for (let k = j; k < i; k++) { placedTop[k] += push; blockPages[k] = pageOf(placedTop[k]) + 1; }
        } else {
          pushes.set(i, (pushes.get(i) ?? 0) + push);
        }
        shift += push;
        top += push;
        bottom += push;
        page = pageOf(top);
      }
    }
    placedTop[i] = top;
    blockPages[i] = page + 1;
    if (block.notes) noteRoom[page] = (noteRoom[page] ?? 0) + block.notes;
    if (block.isPageBreak) forceNewPageAfter = page;
    end = Math.max(end, bottom);
  }

  function placedTopOr(j: number, fallback: number) {
    return j < placedTop.length ? placedTop[j] : fallback;
  }

  const lastPage = forceNewPageAfter >= 0 ? forceNewPageAfter + 1 : pageOf(Math.max(0, end - eps));
  return { pushes, splits, pages: Math.max(1, lastPage + 1), blockPages, blockTops: placedTop };
}
