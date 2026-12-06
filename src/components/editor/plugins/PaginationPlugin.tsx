/**
 * Pages. In Print Layout the document is shown as separate pages: text flows
 * from one page to the next (see flowPages), and each page has its header and
 * footer. Web Layout and Read Mode show one continuous page.
 *
 * The page gaps are made without touching the document: a style sheet adds
 * space above the block that starts a page (or between the lines of a
 * paragraph that is split, using a floated shape). The blocks themselves stay
 * one Lexical editor, so typing, selection and undo work as before.
 *
 * Also handles Insert ▸ Page Break and Ctrl/Cmd+Enter.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $insertNodeToNearestRoot, mergeRegister } from '@lexical/utils';
import { COMMAND_PRIORITY_EDITOR, COMMAND_PRIORITY_LOW, KEY_ENTER_COMMAND, SELECTION_CHANGE_COMMAND } from 'lexical';
import { useEditorChromeOptional } from '../../../contexts/EditorChromeContext';
import { useEditorPreferencesOptional } from '../../../contexts/EditorPreferencesContext';
import { $createPageBreakNode, INSERT_PAGE_BREAK_COMMAND } from '../nodes/PageBreakNode';
import { columnWidths, formatPageNumber, pagePixels, type PageSetup } from '../../../lib/pageSetup';
import { getReferenceIndex, setPageLocator } from '../references/referenceStore';
import { noteHeight, NOTE_SEPARATOR } from '../references/noteMeasure';
import { PageNotes, type NotePlacement } from '../references/PageNotes';
import { pagePlaces, sectionSetups } from '../../../lib/sections';
import { useSections } from '../sections/useSections';
import { computePageBreaks, flowPages, type FlowBlock, type LineBoxes } from '../../../lib/pagination';
import { PageHeaderFooter } from './PageHeaderFooter';
import { VerticalRuler } from '../ruler/VerticalRuler';
import styles from '../Editor.module.css';

/** Space between pages in Print Layout, in CSS px. */
export const PAGE_GAP = 24;
/** Page borders sit 24 pt from the page edge, Word's default. */
const PAGE_BORDER_INSET = 32;

/** "DRAFT" across the page, or a washed-out picture, behind the text. */
function PageWatermark({ watermark, width, height }: { watermark: NonNullable<PageSetup['watermark']>; width: number; height: number }) {
  if (watermark.image) {
    return <img className={styles.watermarkImage} src={watermark.image} alt="" style={{ maxWidth: width * 0.7, maxHeight: height * 0.7 }} />;
  }
  if (!watermark.text) return null;
  const diagonal = watermark.layout !== 'horizontal';
  // Sized so the text spans most of the page (or its diagonal).
  const span = diagonal ? Math.hypot(width, height) * 0.7 : width * 0.75;
  const fontSize = Math.min(160, span / Math.max(3, watermark.text.length * 0.62));
  return (
    <div className={styles.watermarkText} style={{ fontSize, color: watermark.color ?? '#c0c0c0', transform: `translate(-50%, -50%) rotate(${diagonal ? -Math.atan2(height, width) : 0}rad)` }}>
      {watermark.text}
    </div>
  );
}

interface Layout {
  /** Print Layout: number of pages. Web Layout: where each page would start (for Go To and the status bar). */
  pages: number;
  guides: number[];
  /** Print Layout: areas to hide below a table row that continues on the next page (root coordinates). */
  masks: Array<{ top: number; height: number }>;
  /** Line numbers: where each numbered line starts (root coordinates) and its number. */
  lineNumbers: Array<{ top: number; height: number; n: number }>;
  /** The section each page belongs to. */
  pageSections: number[];
  /** Footnotes at the foot of pages, endnotes after the text (layer coordinates). */
  notes: NotePlacement[];
}

/** Lines of a paragraph, from its client rects, relative to its content box. */
function paragraphLines(el: HTMLElement, scale: number): { lines: LineBoxes; contentTop: number } | null {
  const range = document.createRange();
  range.selectNodeContents(el);
  const rects = Array.from(range.getClientRects()).filter((r) => r.height > 0);
  if (!rects.length) return null;
  const box = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const contentTop = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.borderTopWidth) || 0);
  const height = box.height / scale - contentTop - (parseFloat(cs.paddingBottom) || 0) - (parseFloat(cs.borderBottomWidth) || 0);
  // Group fragments into lines by their vertical centre.
  const groups: Array<{ top: number; bottom: number }> = [];
  for (const r of rects.map((r) => ({ top: (r.top - box.top) / scale - contentTop, bottom: (r.bottom - box.top) / scale - contentTop }))
    .sort((a, b) => a.top - b.top)) {
    const last = groups[groups.length - 1];
    const mid = (r.top + r.bottom) / 2;
    if (last && mid < last.bottom) { last.top = Math.min(last.top, r.top); last.bottom = Math.max(last.bottom, r.bottom); }
    else groups.push({ ...r });
  }
  // The first line box starts at the content top; its text sits a little lower (half the
  // leading). Later lines' boxes start the same distance above their text.
  const lead = groups[0].top;
  const tops = groups.map((g, i) => (i === 0 ? 0 : g.top - lead));
  const lines = groups.map((_, i) => ({ top: tops[i], bottom: i === groups.length - 1 ? height : tops[i + 1] }));
  return { lines: lines.map((l) => ({ top: l.top + contentTop, bottom: l.bottom + contentTop })), contentTop };
}

/** Where each line of text starts, relative to the root's top (tables and pictures aren't numbered, as in Word). */
function textLines(root: HTMLElement, scale: number, skip?: (el: Element) => boolean): Array<{ top: number; height: number }> {
  const rootTop = root.getBoundingClientRect().top;
  const tops: Array<{ top: number; height: number }> = [];
  const range = document.createRange();
  const blocks: Element[] = [];
  for (const child of Array.from(root.children)) {
    if (child.tagName === 'TABLE' || child.hasAttribute('data-page-break') || child.tagName === 'HR' || skip?.(child)) continue;
    if (child.tagName === 'UL' || child.tagName === 'OL') blocks.push(...Array.from(child.querySelectorAll('li')).filter((li) => !li.querySelector(':scope > ul, :scope > ol')));
    else blocks.push(child);
  }
  for (const block of blocks) {
    range.selectNodeContents(block);
    const rects = Array.from(range.getClientRects()).filter((r) => r.height > 0 && r.width > 0).sort((a, b) => a.top - b.top);
    let lastBottom = -Infinity;
    for (const r of rects) {
      const mid = (r.top + r.bottom) / 2;
      if (mid < lastBottom) { lastBottom = Math.max(lastBottom, r.bottom); continue; }
      tops.push({ top: (r.top - rootTop) / scale, height: r.height / scale });
      lastBottom = r.bottom;
    }
  }
  return tops;
}

/** A table's own rows (not those of tables inside it). */
function tableRows(el: HTMLElement): HTMLElement[] {
  return Array.from(el.querySelectorAll<HTMLElement>(':scope > tr, :scope > tbody > tr'));
}

/** Rows of a table, relative to the table's top. */
function rowBoxes(el: HTMLElement, scale: number): LineBoxes {
  const box = el.getBoundingClientRect();
  return tableRows(el).map((tr) => {
    const r = tr.getBoundingClientRect();
    return { top: (r.top - box.top) / scale, bottom: (r.bottom - box.top) / scale };
  });
}

/** Top-level items of a list, relative to the list's top. */
function listItems(el: HTMLElement, scale: number): LineBoxes {
  const box = el.getBoundingClientRect();
  return Array.from(el.children).map((li) => {
    const r = li.getBoundingClientRect();
    return { top: (r.top - box.top) / scale, bottom: (r.bottom - box.top) / scale };
  });
}

export function PaginationPlugin({ pageSetup, title }: { pageSetup: PageSetup; title: string }) {
  const [editor] = useLexicalComposerContext();
  const viewMode = useEditorPreferencesOptional()?.viewMode ?? 'print';
  const paged = viewMode === 'print';
  const [layout, setLayout] = useState<Layout>({ pages: 1, guides: [], masks: [], lineNumbers: [], pageSections: [0], notes: [] });
  const { breaks } = useSections();
  const setups = useMemo(() => sectionSetups(pageSetup, breaks), [pageSetup, breaks]);
  // Columns per section, as a key so the layout effect re-runs only when they change.
  const columnsKey = JSON.stringify(setups.map((s) => s.columns ?? null));
  const places = useMemo(() => pagePlaces(layout.pageSections, setups), [layout.pageSections, setups]);
  // The number shown on page k (for cross-references and the table of contents).
  const pageLabel = useRef<(k: number) => string>((k) => String(k + 1));
  useEffect(() => {
    pageLabel.current = (k: number) => {
      const place = places[Math.min(k, places.length - 1)];
      const setup = setups[layout.pageSections[k] ?? 0] ?? pageSetup;
      return place ? formatPageNumber(place.number, setup.pageNumberFormat) : String(k + 1);
    };
  }, [places, setups, layout.pageSections, pageSetup]);
  const chrome = useEditorChromeOptional();
  const setPageInfo = chrome?.setPageInfo;
  const currentPage = chrome?.pageInfo.current ?? 1;
  const showRuler = useEditorPreferencesOptional()?.showRuler ?? false;
  const box = pagePixels(pageSetup);
  const { height } = box;
  const margin = box.top;
  const contentHeight = height - box.top - box.bottom;
  const stride = height + PAGE_GAP;
  const scope = useId().replace(/[^a-zA-Z0-9]/g, '');
  const lineNumbering = pageSetup.lineNumbers;
  const { pageColor, pageBorder, watermark } = pageSetup;
  const lineNumberLayer = layout.lineNumbers.length > 0 && (
    <div className={styles.lineNumbers} style={{ left: box.left - 40, top: margin }} aria-hidden="true">
      {layout.lineNumbers.map((l, k) => <span key={k} style={{ top: l.top, height: l.height, lineHeight: `${l.height}px` }}>{l.n}</span>)}
    </div>
  );

  useEffect(() => {
    return mergeRegister(
      editor.registerCommand(
        INSERT_PAGE_BREAK_COMMAND,
        () => {
          $insertNodeToNearestRoot($createPageBreakNode());
          return true;
        },
        COMMAND_PRIORITY_EDITOR,
      ),
      editor.registerCommand(
        KEY_ENTER_COMMAND,
        (event) => {
          if (!event || !(event.ctrlKey || event.metaKey)) return false;
          event.preventDefault();
          return editor.dispatchCommand(INSERT_PAGE_BREAK_COMMAND, undefined);
        },
        COMMAND_PRIORITY_LOW,
      ),
    );
  }, [editor]);

  // Hyphenation changes how lines wrap, so it's in its own style sheet, on while measuring too.
  const hyphenate = Boolean(pageSetup.hyphenation);
  useEffect(() => {
    if (!hyphenate) return;
    const style = document.createElement('style');
    style.textContent = `[data-kw-paged="${scope}"]{-webkit-hyphens:auto;hyphens:auto}`;
    document.head.appendChild(style);
    return () => style.remove();
  }, [hyphenate, scope]);

  useEffect(() => {
    const sheet = document.createElement('style');
    sheet.media = 'screen';
    sheet.setAttribute('data-kw-pages', scope);
    document.head.appendChild(sheet);
    // Newspaper columns: on while measuring too, as they change where lines wrap.
    const columnSheet = document.createElement('style');
    columnSheet.setAttribute('data-kw-columns', scope);
    document.head.appendChild(columnSheet);
    let columnCss = '';
    const sectionColumns = (JSON.parse(columnsKey) as Array<PageSetup['columns'] | null>);
    let css = '';
    let frame = 0;
    let timer = 0;
    let pendingSince = 0;
    let lastKey = '';
    let lastWidth = 0;
    let pageCount = 1;
    // Web Layout: where pages break in the continuous layout (root coordinates).
    let webBreaks: number[] = [];

    /** The page the caret is on, from the current layout (cheap: no re-flow). */
    const updateCaretPage = () => {
      const root = editor.getRootElement();
      const domSelection = window.getSelection();
      if (!root || !domSelection?.rangeCount || !root.contains(domSelection.anchorNode)) return;
      const rootRect = root.getBoundingClientRect();
      const scale = root.offsetWidth ? rootRect.width / root.offsetWidth : 1;
      const y = (domSelection.getRangeAt(0).getBoundingClientRect().top - rootRect.top) / (scale || 1);
      const current = paged
        ? Math.min(pageCount, Math.max(1, Math.floor(y / stride) + 1))
        : 1 + webBreaks.filter((b) => b <= y + 1).length;
      setPageInfo?.({ current, total: pageCount });
    };

    /** Re-flow now (next frame). */
    const measure = () => {
      clearTimeout(timer);
      timer = 0;
      pendingSince = 0;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = editor.getRootElement();
        if (!root) return;
        performance.mark('kw-paginate-start');
        root.setAttribute('data-kw-paged', scope);
        // Measure the continuous layout: without the page gaps.
        sheet.disabled = true;
        const rootRect = root.getBoundingClientRect();
        const scale = root.offsetWidth ? rootRect.width / root.offsetWidth : 1;
        if (!scale) { sheet.disabled = false; return; }
        const children = Array.from(root.children) as HTMLElement[];
        // Each block's section; blocks in a section with columns flow as one unit.
        const childSection: number[] = [];
        let sec = 0;
        for (const child of children) { childSection.push(sec); if (child.hasAttribute('data-section-break')) sec += 1; }
        const inColumns = (i: number) => {
          const c = sectionColumns[childSection[i]];
          return Boolean(c && c.count > 1) && !children[i].hasAttribute('data-section-break');
        };
        const firstColumns = sectionColumns.find((c) => c && c.count > 1);
        let nextColumnCss = '';
        if (firstColumns) {
          const sel = (i: number) => `[data-kw-paged="${scope}"] > :nth-child(${i + 1})`;
          const text = root.clientWidth - parseFloat(getComputedStyle(root).paddingLeft) - parseFloat(getComputedStyle(root).paddingRight);
          const { spacing } = columnWidths(firstColumns, text, 96);
          const spanning = children.map((_, i) => i).filter((i) => !inColumns(i));
          nextColumnCss = [
            `[data-kw-paged="${scope}"]{column-count:${firstColumns.count};column-gap:${spacing.toFixed(1)}px;column-fill:balance;${firstColumns.separator ? 'column-rule:1px solid currentColor;' : ''}}`,
            spanning.length ? `${spanning.map(sel).join(',')}{column-span:all}` : '',
            `[data-kw-paged="${scope}"] > [data-column-break]{break-after:column}`,
          ].join('\n');
        }
        if (nextColumnCss !== columnCss) { columnCss = nextColumnCss; columnSheet.textContent = columnCss; }
        // Flow units: one block, or the run of blocks in a column section.
        const units: Array<{ start: number; end: number }> = [];
        for (let i = 0; i < children.length; i++) {
          const last = units[units.length - 1];
          if (inColumns(i) && last && inColumns(last.start) && childSection[last.start] === childSection[i]) last.end = i;
          else units.push({ start: i, end: i });
        }
        const blocks: FlowBlock[] = units.map(({ start, end }) => {
          if (end > start || inColumns(start)) {
            let top = Infinity;
            let bottom = -Infinity;
            for (let k = start; k <= end; k++) {
              const r = children[k].getBoundingClientRect();
              top = Math.min(top, (r.top - rootRect.top) / scale);
              bottom = Math.max(bottom, (r.bottom - rootRect.top) / scale);
            }
            return { top, bottom, splittable: false };
          }
          const child = children[start];
          const rect = child.getBoundingClientRect();
          const tag = child.tagName;
          const isList = tag === 'UL' || tag === 'OL';
          const isTable = tag === 'TABLE';
          // Section and column break marks take no room on the page, as in Word (they may sit in the margin).
          const isMark = child.hasAttribute('data-section-break') || child.hasAttribute('data-column-break');
          return {
            top: (rect.top - rootRect.top) / scale,
            bottom: ((isMark ? rect.top : rect.bottom) - rootRect.top) / scale,
            // A column break outside columns starts a new page, as in Word.
            isPageBreak: child.hasAttribute('data-page-break') || child.getAttribute('data-section-break') === 'nextPage' || child.hasAttribute('data-column-break'),
            keepWithNext: /^H[1-6]$/.test(tag) || child.dataset.kwStyle === 'Title' || child.dataset.kwStyle === 'Subtitle',
            splittable: (tag === 'P' && !child.querySelector('img, [data-wrap]')) || isList || isTable,
            minPerPage: isList || isTable ? 1 : 2,
          };
        });
        const contentTops = new Map<number, number>();
        const getLines = (u: number) => {
          const i = units[u].start;
          const el = children[i];
          if (el.tagName === 'UL' || el.tagName === 'OL') return listItems(el, scale);
          if (el.tagName === 'TABLE') return rowBoxes(el, scale);
          const measured = paragraphLines(el, scale);
          if (!measured) return null;
          contentTops.set(i, measured.contentTop);
          return measured.lines;
        };

        // Footnotes: each block keeps room at the foot of its page for the notes it refers to.
        const refIndex = getReferenceIndex(editor);
        const rootStyle = getComputedStyle(root);
        const textWidth = root.clientWidth - parseFloat(rootStyle.paddingLeft) - parseFloat(rootStyle.paddingRight);
        const heightOf = (id: string) => noteHeight(refIndex.notes.get(id)?.text ?? '', textWidth, rootStyle.fontFamily);
        const footIds: string[][] = [];
        const endIds: string[] = [];
        units.forEach(({ start, end }, u) => {
          const ids: string[] = [];
          for (let k = start; k <= end; k++) {
            children[k].querySelectorAll('[data-note]').forEach((el) => {
              const id = el.getAttribute('data-note') ?? '';
              if (refIndex.notes.get(id)?.kind === 'endnote') endIds.push(id);
              else if (refIndex.notes.has(id)) ids.push(id);
            });
          }
          footIds.push(ids);
          const h = ids.reduce((sum, id) => sum + heightOf(id), 0);
          if (h) blocks[u].notes = h;
        });
        const endHeight = endIds.length ? 28 + endIds.reduce((sum, id) => sum + heightOf(id), 0) : 0;
        if (endHeight && blocks.length) blocks[blocks.length - 1].notes = (blocks[blocks.length - 1].notes ?? 0) + endHeight;
        const notePlacements: NotePlacement[] = [];

        let pages: number;
        let guides: number[];
        const masks: Array<{ top: number; height: number }> = [];
        let caretPage = 1;
        const pageSections: number[] = [];
        const domSelection = window.getSelection();
        const caretY = domSelection?.rangeCount && root.contains(domSelection.anchorNode)
          ? (domSelection.getRangeAt(0).getBoundingClientRect().top - rootRect.top) / scale
          : null;
        let next = '';
        if (paged) {
          const flow = flowPages(blocks, contentHeight, stride, getLines, NOTE_SEPARATOR);
          pages = flow.pages;
          const sel = (i: number) => `[data-kw-paged="${scope}"] > :nth-child(${i + 1})`;
          const rules: string[] = [];
          for (const [u, splits] of flow.splits) {
            const i = units[u].start;
            const el = children[i];
            if (el.tagName === 'TABLE') {
              // Space at the top of the row that starts the next page, with a line where the row
              // now starts; the page margins and the gap are masked, so the cell sides don't show there.
              const rows = rowBoxes(el, scale);
              const trs = tableRows(el);
              let added = 0;
              for (const { at, gap } of splits) {
                const y = flow.blockTops[u] + at + added;
                added += gap;
                const k = rows.findIndex((r) => Math.abs(r.top - at) < 0.5);
                if (k <= 0) continue;
                const cell = trs[k].firstElementChild as HTMLElement | null;
                const cs = cell ? getComputedStyle(cell) : null;
                const pad = cs ? parseFloat(cs.paddingTop) || 0 : 0;
                const line = cs && parseFloat(cs.borderTopWidth) > 0 ? cs.borderTopColor : 'transparent';
                const lineWidth = cs ? Math.max(1, parseFloat(cs.borderTopWidth) || 0) : 1;
                const pageEnd = Math.floor(y / stride) * stride + contentHeight;
                if (pageEnd > y + lineWidth) masks.push({ top: y + lineWidth, height: pageEnd - y - lineWidth });
                const rowSel = `${sel(i)} > tr:nth-of-type(${k + 1}) > *,${sel(i)} > tbody > tr:nth-of-type(${k + 1}) > *`;
                rules.push(`${rowSel}{padding-top:${(pad + gap).toFixed(2)}px !important;background-image:linear-gradient(${line},${line});background-size:100% ${lineWidth}px;background-position:0 ${(gap - lineWidth / 2).toFixed(2)}px;background-repeat:no-repeat}`);
              }
              continue;
            }
            if (el.tagName === 'UL' || el.tagName === 'OL') {
              const items = listItems(el, scale);
              for (const { at, gap } of splits) {
                const k = items.findIndex((it) => Math.abs(it.top - at) < 0.5);
                if (k <= 0) continue;
                const natural = items[k].top - items[k - 1].bottom;
                rules.push(`${sel(i)} > li:nth-child(${k + 1}){margin-top:${(natural + gap).toFixed(2)}px !important}`);
              }
              continue;
            }
            // A float shaped as bands pushes the lines after each split onto the next page.
            const contentTop = contentTops.get(i) ?? 0;
            let added = 0;
            const points: string[] = [];
            for (const { at, gap } of splits) {
              // The band starts just inside the first line to move, so the line above (which may
              // end a fraction of a pixel lower than measured) stays put.
              const y1 = at - contentTop + added + 1;
              const y2 = at - contentTop + added + gap;
              points.push(`0 ${y1.toFixed(2)}px`, `100% ${y1.toFixed(2)}px`, `100% ${y2.toFixed(2)}px`, `0 ${y2.toFixed(2)}px`);
              added += gap;
            }
            const last = points[points.length - 1].split(' ')[1];
            rules.push(`${sel(i)}::before{content:"";float:left;width:100%;height:${last};shape-outside:polygon(${points.join(',')});pointer-events:none}`);
          }
          for (const [u, push] of flow.pushes) {
            const i = units[u].start;
            if (units[u].end > i || inColumns(i)) {
              // Columns: space below the block before them (a margin on the first block would move one column only).
              if (i > 0) rules.push(`${sel(i - 1)}{padding-bottom:${push.toFixed(2)}px !important}`);
              continue;
            }
            const gap = u > 0 ? blocks[u].top - blocks[u - 1].bottom : 0;
            rules.push(`${sel(i)}{margin-top:${(gap + push).toFixed(2)}px !important}`);
          }
          rules.push(`[data-kw-paged="${scope}"]{min-height:${((pages - 1) * stride + contentHeight).toFixed(2)}px !important}`);
          next = rules.join('\n');
          if (caretY !== null) {
            // The caret was measured without gaps: find its block's page.
            const idx = blocks.findIndex((b) => b.bottom >= caretY);
            caretPage = idx >= 0 ? flow.blockPages[idx] : pages;
          }
          guides = Array.from({ length: pages - 1 }, (_, k) => (k + 1) * stride);
          const perPage = new Map<number, string[]>();
          footIds.forEach((ids, u) => {
            if (!ids.length) return;
            const p = flow.blockPages[u] - 1;
            perPage.set(p, [...(perPage.get(p) ?? []), ...ids]);
          });
          for (const [p, ids] of perPage) {
            const h = NOTE_SEPARATOR + ids.reduce((sum, id) => sum + heightOf(id), 0);
            notePlacements.push({ kind: 'footnote', ids, top: p * stride + margin + contentHeight - h });
          }
          if (endIds.length && blocks.length) {
            const u = blocks.length - 1;
            const gaps = (flow.splits.get(u) ?? []).reduce((sum, sp) => sum + sp.gap, 0);
            notePlacements.push({ kind: 'endnote', ids: endIds, top: flow.blockTops[u] + (blocks[u].bottom - blocks[u].top) + gaps + margin + 4 });
          }
          for (let u = 0; u < units.length; u++) {
            const p = flow.blockPages[u] - 1;
            if (pageSections[p] === undefined) pageSections[p] = childSection[units[u].start];
          }
        } else {
          const breaks = computePageBreaks(blocks.map((b) => ({ top: b.top, bottom: b.bottom, isPageBreak: !!b.isPageBreak })), contentHeight);
          pages = breaks.length + 1;
          guides = breaks.map((y) => y + margin);
          if (caretY !== null) caretPage = 1 + breaks.filter((y) => y <= caretY + 1).length;
          webBreaks = breaks;
          // Web Layout: the notes follow the text.
          const allFoot = footIds.flat();
          if ((allFoot.length || endIds.length) && blocks.length) {
            let top = blocks[blocks.length - 1].bottom + margin + 16;
            const extra = (allFoot.length ? NOTE_SEPARATOR + allFoot.reduce((sum, id) => sum + heightOf(id), 0) : 0) + endHeight + 24;
            if (allFoot.length) { notePlacements.push({ kind: 'footnote', ids: allFoot, top }); top += NOTE_SEPARATOR + allFoot.reduce((sum, id) => sum + heightOf(id), 0); }
            if (endIds.length) notePlacements.push({ kind: 'endnote', ids: endIds, top });
            next = `[data-kw-paged="${scope}"]{padding-bottom:${(parseFloat(rootStyle.paddingBottom) + extra).toFixed(1)}px !important}`;
          }
        }
        if (next !== css) { css = next; sheet.textContent = css; }
        sheet.disabled = false;
        const numbered: Array<{ top: number; height: number; n: number }> = [];
        if (lineNumbering) {
          let n = 0;
          let page = 0;
          // Lines in columns aren't numbered here (they'd share the left margin).
          const columnChildren = new Set(children.filter((_, i) => inColumns(i)));
          for (const { top, height } of textLines(root, scale, (el) => columnChildren.has(el as HTMLElement))) {
            const p = paged ? Math.floor(top / stride) : 0;
            if (lineNumbering === 'page' && p !== page) { page = p; n = 0; }
            numbered.push({ top, height, n: ++n });
          }
        }
        for (let p = 0; p < pages; p++) if (pageSections[p] === undefined) pageSections[p] = p > 0 ? pageSections[p - 1] : 0;
        pageSections.length = pages;
        pageCount = pages;
        lastWidth = root.offsetWidth;
        performance.measure('kw-paginate', 'kw-paginate-start');
        setPageInfo?.({ current: caretPage, total: pages });
        const key = `${pages}|${guides.map((g) => g.toFixed(1)).join(',')}|${masks.map((m) => `${m.top.toFixed(1)}:${m.height.toFixed(1)}`).join(',')}|${numbered.map((l) => `${l.top.toFixed(1)}:${l.n}`).join(',')}|${pageSections.join(',')}|${notePlacements.map((n) => `${n.kind}${n.top.toFixed(1)}:${n.ids.join('.')}`).join(',')}`;
        if (key !== lastKey) { lastKey = key; setLayout({ pages, guides, masks, lineNumbers: numbered, pageSections: [...pageSections], notes: notePlacements }); }
        setPageLocator(editor, (el) => {
          const r = editor.getRootElement();
          if (!r) return null;
          const rr = r.getBoundingClientRect();
          const sc = r.offsetWidth ? rr.width / r.offsetWidth : 1;
          const y = (el.getBoundingClientRect().top - rr.top) / (sc || 1);
          const k = paged ? Math.max(0, Math.floor(y / stride)) : webBreaks.filter((b) => b <= y + 1).length;
          return pageLabel.current(k);
        });
      });
    };

    /**
     * Re-flow once typing pauses (at least once a second while it goes on), so
     * long documents stay quick to type in. Word repaginates in the background too.
     */
    const measureSoon = () => {
      const now = performance.now();
      if (!pendingSince) pendingSince = now;
      clearTimeout(timer);
      if (now - pendingSince > 1000) { measure(); return; }
      timer = window.setTimeout(measure, 200);
    };

    measure();
    const root = editor.getRootElement();
    // Width changes (window, sidebars, zoom) re-wrap every line; height changes come from edits.
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => { const w = editor.getRootElement()?.offsetWidth ?? 0; if (Math.abs(w - lastWidth) > 0.5) measure(); })
      : null;
    if (root) observer?.observe(root);
    window.addEventListener('resize', measure);
    // Fonts loading late change line heights.
    void document.fonts?.ready.then(measure);
    const unregister = mergeRegister(
      editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
        if (dirtyElements.size || dirtyLeaves.size) measureSoon();
      }),
      editor.registerRootListener((next) => { if (next) { if (observer) observer.observe(next); measure(); } }),
      editor.registerCommand(SELECTION_CHANGE_COMMAND, () => { requestAnimationFrame(updateCaretPage); return false; }, COMMAND_PRIORITY_LOW),
    );
    return () => {
      setPageLocator(editor, null);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      unregister();
      sheet.remove();
      columnSheet.remove();
      editor.getRootElement()?.removeAttribute('data-kw-paged');
    };
  }, [editor, paged, contentHeight, stride, margin, scope, setPageInfo, lineNumbering, hyphenate, columnsKey]);

  if (paged) {
    const pages = Array.from({ length: layout.pages }, (_, k) => k);
    return (
      <>
        <div className={styles.pageLayer} aria-hidden="true" data-page-count={layout.pages} style={pageColor ? ({ '--kw-page-color': pageColor } as React.CSSProperties) : undefined}>
          {pages.map((k) => (
            <div key={k} className={styles.pageBox} data-page={k + 1} style={{ top: k * stride, height }}>
              {watermark && <PageWatermark watermark={watermark} width={box.width} height={height} />}
            </div>
          ))}
        </div>
        {/* Above the text: the top and bottom margins of each page and the gaps between pages,
            so nothing shows there (a table row split across pages), with the headers and footers. */}
        <div className={styles.pageMask} aria-hidden="true" style={pageColor ? ({ '--kw-page-color': pageColor } as React.CSSProperties) : undefined}>
          {layout.masks.map((m, k) => (
            <div key={`m${k}`} className={styles.pageMargin} style={{ top: m.top + margin, height: m.height }} />
          ))}
          {pages.map((k) => (
            <div key={k}>
              <div className={styles.pageMargin} style={{ top: k * stride, height: margin }} />
              <div className={styles.pageMargin} style={{ top: k * stride + height - box.bottom, height: box.bottom }} />
              {k < layout.pages - 1 && <div className={styles.pageGap} style={{ top: k * stride + height, height: PAGE_GAP }} />}
              <div className={styles.pageChrome} style={{ top: k * stride, height }}>
                <PageHeaderFooter pageSetup={setups[layout.pageSections[k] ?? 0] ?? pageSetup} page={k + 1} pages={layout.pages} title={title} box={box} place={places[k]} />
                {pageBorder && (
                  <div className={styles.pageBorder} style={{
                    inset: PAGE_BORDER_INSET,
                    borderStyle: pageBorder.style === 'single' ? 'solid' : pageBorder.style,
                    borderWidth: Math.max(pageBorder.style === 'double' ? 3 : 1, (pageBorder.width * 4) / 3 * (pageBorder.style === 'double' ? 3 : 1)),
                    borderColor: pageBorder.color,
                  }} />
                )}
              </div>
            </div>
          ))}
          {lineNumberLayer}
          <PageNotes placements={layout.notes} left={box.left} width={box.width - box.left - box.right} />
          {showRuler && (
            <VerticalRuler
              top={(Math.min(layout.pages, Math.max(1, currentPage)) - 1) * stride}
              height={height}
              marginTop={box.top}
              marginBottom={box.bottom}
              left={0}
            />
          )}
        </div>
      </>
    );
  }

  return (
    <div className={styles.paginationLayer} aria-hidden="true" data-page-count={layout.pages}>
      {lineNumberLayer}
      <PageNotes placements={layout.notes} left={box.left} width={box.width - box.left - box.right} />
      <div data-page={1} style={{ position: 'absolute', top: 0 }} />
      {layout.guides.map((top, k) => (
        <div key={k} className={viewMode === 'web' ? styles.pageMarker : styles.pageGuide} data-page={k + 2} style={{ top }}>
          {viewMode !== 'web' && <span className={styles.pageGuideLabel}>Page {k + 2}</span>}
        </div>
      ))}
    </div>
  );
}
