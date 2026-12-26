/**
 * Pages. In Print Layout the document shows as separate sheets: text flows
 * from one page to the next (see flowPages), and each page has its own
 * header, footer and page number. Web Layout, Read Mode and narrow screens
 * keep the one continuous page.
 *
 * The gaps between pages are made without touching the document: a style
 * sheet adds space above the block that starts a page (or between the lines
 * of a paragraph that is split, using a floated shape). The blocks stay one
 * Lexical editor, so typing, selection and undo work as before. Printing and
 * the exports are unaffected (the style sheet is for the screen only).
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister } from '@lexical/utils';
import { COMMAND_PRIORITY_LOW, SELECTION_CHANGE_COMMAND } from 'lexical';
import { flowPages, type FlowBlock, type LineBoxes } from '../../../lib/pagination';
import { setPageLocator } from '../references/referenceStore';
import { VerticalRuler } from '../ruler/VerticalRuler';
import { fillFields, formatPageNumber, pageHeaderFooter, splitParts, todayText } from '../../../lib/headerFooter';
import { openHeaderFooter } from '../headerFooter/headerFooterEvents';
import { normalizeSectionSettings, normalizeSectionStart, pageNumbers, sectionLayouts, type SectionBreakInfo, type SectionLayout } from '../../../lib/sections';

/** Space between pages in Print Layout, in CSS px. */
export const PAGE_GAP = 24;
/** Word puts the header and footer half an inch from the page edge. */
const HEADER_DISTANCE = 48;
/** Sent on window whenever the page count or the caret's page changes. */
export const PAGE_INFO_EVENT = 'kaiwriter-page-info';
export interface PageInfo { current: number; total: number }

export interface PageBox {
  width: number;
  height: number;
  margins: { top: number; right: number; bottom: number; left: number };
}

/** Lines of a paragraph, from its client rects, relative to its border box. */
function paragraphLines(el: HTMLElement, scale: number): { lines: LineBoxes; contentTop: number } | null {
  const range = document.createRange();
  range.selectNodeContents(el);
  const rects = Array.from(range.getClientRects()).filter((r) => r.height > 0);
  if (!rects.length) return null;
  const box = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const contentTop = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.borderTopWidth) || 0);
  const height = box.height / scale - contentTop - (parseFloat(cs.paddingBottom) || 0) - (parseFloat(cs.borderBottomWidth) || 0);
  const groups: Array<{ top: number; bottom: number }> = [];
  for (const r of rects.map((r) => ({ top: (r.top - box.top) / scale - contentTop, bottom: (r.bottom - box.top) / scale - contentTop }))
    .sort((a, b) => a.top - b.top)) {
    const last = groups[groups.length - 1];
    const mid = (r.top + r.bottom) / 2;
    if (last && mid < last.bottom) { last.top = Math.min(last.top, r.top); last.bottom = Math.max(last.bottom, r.bottom); }
    else groups.push({ ...r });
  }
  const lead = groups[0].top;
  const tops = groups.map((g, i) => (i === 0 ? 0 : g.top - lead));
  const lines = groups.map((_, i) => ({ top: tops[i], bottom: i === groups.length - 1 ? height : tops[i + 1] }));
  return { lines: lines.map((l) => ({ top: l.top + contentTop, bottom: l.bottom + contentTop })), contentTop };
}

/**
 * Moves table row `k` (0-based) and the rows after it `gap` px down, onto the next page, as Word
 * does: the table ends with its bottom line on one page and carries on with a top line on the
 * next, and the space between is blank. (Padding the row instead stretched its cell lines down
 * the rest of the page and across the page gap, so it looked like one huge row that could not be
 * resized.) The space is a wide transparent top border on the row's cells; the lines either side
 * of it are redrawn with inset shadows in each cell's own border colour and width.
 */
function tableBreakRules(tsel: string, trs: HTMLElement[], breaks: Array<{ k: number; gap: number }>): string[] {
  const rowSel = (n: number) => [`${tsel} > tr:nth-of-type(${n + 1})`, `${tsel} > tbody > tr:nth-of-type(${n + 1})`];
  const line = (cell: Element, side: 'Top' | 'Bottom') => {
    const cs = getComputedStyle(cell);
    const width = parseFloat(cs[`border${side}Width`]) || 0;
    const style = cs[`border${side}Style`];
    return { width: style === 'none' || style === 'hidden' ? 0 : width, color: cs[`border${side}Color`] };
  };
  // A row can start one page and end the next (tall rows), so everything is worked out per row
  // and per cell first, then written once: each cell's top and bottom lines, and the row's height.
  const extra = new Map<number, number>();
  const cellTop = new Map<string, string>();
  const cellShadows = new Map<string, string[]>();
  const shadowOf = (k: number, j: number) => { const key = `${k}:${j}`; if (!cellShadows.has(key)) cellShadows.set(key, []); return cellShadows.get(key)!; };
  for (const { k, gap } of breaks) {
    const row = trs[k];
    const prev = trs[k - 1];
    if (!row || !prev) continue;
    const cells = Array.from(row.children);
    // The row moves by the extra border width, so the border must be the gap plus the line it replaces.
    const shared = Math.max(0, ...cells.map((c) => line(c, 'Top').width));
    cells.forEach((cell, j) => {
      const top = line(cell, 'Top');
      cellTop.set(`${k}:${j}`, (gap + shared).toFixed(2));
      if (top.width) shadowOf(k, j).push(`inset 0 ${top.width}px 0 ${top.color}`);
    });
    Array.from(prev.children).forEach((cell, j) => {
      const bottom = line(cell, 'Bottom');
      if (bottom.width) shadowOf(k - 1, j).push(`inset 0 -${bottom.width}px 0 ${bottom.color}`);
    });
    // In a table with shared (collapsed) borders, half of a border counts towards each of the two
    // rows it separates. A row with a set height would squeeze that half of the gap into its
    // height and come out short, so each row either side of the break gets half the gap added.
    const half = (gap + shared) / 2;
    extra.set(k, (extra.get(k) ?? 0) + half);
    extra.set(k - 1, (extra.get(k - 1) ?? 0) + half);
  }
  const rules: string[] = [];
  for (const [n, add] of extra) {
    rules.push(`${rowSel(n).join(',')}{height:${(trs[n].offsetHeight + add).toFixed(2)}px !important}`);
  }
  const cellKeys = new Set([...cellTop.keys(), ...cellShadows.keys()]);
  for (const key of cellKeys) {
    const [n, j] = key.split(':').map(Number);
    const top = cellTop.get(key);
    const shadows = cellShadows.get(key) ?? [];
    rules.push(`${rowSel(n).map((r) => `${r} > :nth-child(${j + 1})`).join(',')}{${top ? `border-top:${top}px solid transparent !important;` : ''}background-clip:padding-box !important;${shadows.length ? `box-shadow:${shadows.join(',')} !important;` : ''}}`);
  }
  return rules;
}

/** A table's own rows (not those of tables inside it). */
function tableRows(el: HTMLElement): HTMLElement[] {
  return Array.from(el.querySelectorAll<HTMLElement>(':scope > tr, :scope > tbody > tr'));
}

function boxesOf(parent: HTMLElement, items: Element[], scale: number): LineBoxes {
  const box = parent.getBoundingClientRect();
  return items.map((it) => {
    const r = it.getBoundingClientRect();
    return { top: (r.top - box.top) / scale, bottom: (r.bottom - box.top) / scale };
  });
}

/** The table element of a block: Lexical may wrap a table in a scrolling div. */
function tableOf(el: HTMLElement): HTMLElement | null {
  if (el.tagName === 'TABLE') return el;
  const inner = el.firstElementChild as HTMLElement | null;
  return el.children.length === 1 && inner?.tagName === 'TABLE' ? inner : null;
}

interface Props {
  page: PageBox;
  /** The document's page layout: the first section's header, footer and numbering. */
  layout: SectionLayout;
  showRuler?: boolean;
  pageColor?: string;
  /** Drawn on every page, behind the text (watermark, page frame, grid). */
  decor?: ReactNode;
  /** Page border, as CSS. */
  border?: string;
  /** The document's name, for the {title} field. */
  title?: string;
}

export function PaginationPlugin({ page, layout, showRuler, pageColor, decor, border, title }: Props) {
  const [editor] = useLexicalComposerContext();
  const [pages, setPages] = useState(1);
  // The section each page starts in, and the section breaks' settings (as a key, so re-renders are cheap).
  const [pageSections, setPageSections] = useState<number[]>([0]);
  const [breaksKey, setBreaksKey] = useState('[]');
  const [caretPage, setCaretPage] = useState(1);
  const scope = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { height, margins } = page;
  const contentHeight = Math.max(48, height - margins.top - margins.bottom);
  const stride = height + PAGE_GAP;
  const layerRef = useRef<HTMLDivElement>(null);

  // Double-clicking the top or bottom margin of a page opens Header & Footer, as in Word.
  useEffect(() => {
    const host = layerRef.current?.parentElement;
    if (!host) return;
    const onDbl = (e: MouseEvent) => {
      const layer = layerRef.current;
      if (!layer) return;
      const box = layer.getBoundingClientRect();
      const scale = box.width / Math.max(1, layer.offsetWidth) || 1;
      const y = (e.clientY - box.top) / scale;
      if (y < 0) return;
      const k = Math.floor(y / stride);
      const within = y - k * stride;
      if (within > height) return;
      if (within < margins.top) { e.preventDefault(); openHeaderFooter('header'); }
      else if (within > height - margins.bottom) { e.preventDefault(); openHeaderFooter('footer'); }
    };
    host.addEventListener('dblclick', onDbl);
    return () => host.removeEventListener('dblclick', onDbl);
  }, [stride, height, margins.top, margins.bottom]);

  useEffect(() => {
    // The gaps (off while measuring) and the root's height (kept on, so the page doesn't jump).
    const sheet = document.createElement('style');
    sheet.media = 'screen';
    sheet.setAttribute('data-kw-pages', scope);
    const sizeSheet = document.createElement('style');
    sizeSheet.media = 'screen';
    document.head.append(sheet, sizeSheet);
    let css = '';
    let sizeCss = '';
    let frame = 0;
    let timer = 0;
    let pendingSince = 0;
    let lastWidth = 0;
    let pageCount = 1;
    let info = { current: 0, total: 0 };
    let locatorSet = false;

    const publish = (current: number) => {
      if (info.current === current && info.total === pageCount) return;
      info = { current, total: pageCount };
      setCaretPage(current);
      window.dispatchEvent(new CustomEvent<PageInfo>(PAGE_INFO_EVENT, { detail: info }));
    };

    const caretTop = (root: HTMLElement): number | null => {
      const sel = window.getSelection();
      if (!sel?.rangeCount || !root.contains(sel.anchorNode)) return null;
      let rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect.height) {
        const node = sel.anchorNode;
        const el = node instanceof Element ? node : node?.parentElement;
        if (el) rect = el.getBoundingClientRect();
      }
      return rect.top;
    };

    const pageAt = (root: HTMLElement, y: number) => {
      const rect = root.getBoundingClientRect();
      const scale = root.offsetWidth ? rect.width / root.offsetWidth : 1;
      return Math.min(pageCount, Math.max(1, Math.floor((y - rect.top) / (scale || 1) / stride) + 1));
    };

    const updateCaretPage = () => {
      const root = editor.getRootElement();
      if (!root) return;
      const y = caretTop(root);
      if (y !== null) publish(pageAt(root, y));
    };

    const measure = () => {
      clearTimeout(timer);
      timer = 0;
      pendingSince = 0;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = editor.getRootElement();
        if (!root) return;
        root.setAttribute('data-kw-paged', scope);
        root.dataset.kwPageStride = String(stride);
        sheet.disabled = true;
        const rootRect = root.getBoundingClientRect();
        const scale = root.offsetWidth ? rootRect.width / root.offsetWidth : 1;
        if (!scale) { sheet.disabled = false; return; }
        const children = Array.from(root.children) as HTMLElement[];
        const blocks: FlowBlock[] = children.map((child) => {
          const rect = child.getBoundingClientRect();
          const tag = child.tagName;
          const isList = tag === 'UL' || tag === 'OL';
          const isTable = Boolean(tableOf(child));
          const section = child.getAttribute('data-section-break');
          return {
            top: (rect.top - rootRect.top) / scale,
            // A section break mark takes no room on the page, as in Word.
            bottom: ((section ? rect.top : rect.bottom) - rootRect.top) / scale,
            isPageBreak: child.classList.contains('kw-page-break') || section === 'nextPage',
            keepWithNext: /^H[1-6]$/.test(tag) || child.dataset.kwStyle === 'Title' || child.dataset.kwStyle === 'Subtitle',
            splittable: (tag === 'P' && !child.querySelector('img, [data-wrap]')) || isList || isTable,
            // A table breaks between any rows, as in Word, but keeps its heading row with at least
            // one row below it; a list breaks between items.
            minPerPage: isTable || isList ? 1 : 2,
            minFirst: isTable ? 2 : undefined,
          };
        });
        const contentTops = new Map<number, number>();
        const getLines = (i: number) => {
          const el = children[i];
          if (el.tagName === 'UL' || el.tagName === 'OL') return boxesOf(el, Array.from(el.children), scale);
          const table = tableOf(el);
          if (table) return boxesOf(el, tableRows(table), scale);
          const measured = paragraphLines(el, scale);
          if (!measured) return null;
          contentTops.set(i, measured.contentTop);
          return measured.lines;
        };
        const caretY = caretTop(root);
        const caretAt = caretY === null ? null : (caretY - rootRect.top) / scale;

        const flow = flowPages(blocks, contentHeight, stride, getLines);
        const sel = (i: number) => `[data-kw-paged="${scope}"] > :nth-child(${i + 1})`;
        const rules: string[] = [];
        for (const [i, splits] of flow.splits) {
          const el = children[i];
          const table = tableOf(el);
          if (table) {
            const rows = boxesOf(el, tableRows(table), scale);
            const trs = tableRows(table);
            const tsel = table === el ? sel(i) : `${sel(i)} > table`;
            const breaks = splits.flatMap(({ at, gap }) => {
              const k = rows.findIndex((r) => Math.abs(r.top - at) < 0.5);
              return k > 0 ? [{ k, gap }] : [];
            });
            rules.push(...tableBreakRules(tsel, trs, breaks));
            continue;
          }
          if (el.tagName === 'UL' || el.tagName === 'OL') {
            const items = boxesOf(el, Array.from(el.children), scale);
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
            const y1 = at - contentTop + added + 1;
            const y2 = at - contentTop + added + gap;
            points.push(`0 ${y1.toFixed(2)}px`, `100% ${y1.toFixed(2)}px`, `100% ${y2.toFixed(2)}px`, `0 ${y2.toFixed(2)}px`);
            added += gap;
          }
          const last = points[points.length - 1].split(' ')[1];
          rules.push(`${sel(i)}::before{content:"";float:left;width:100%;height:${last};shape-outside:polygon(${points.join(',')});pointer-events:none}`);
        }
        for (const [i, push] of flow.pushes) {
          const gap = i > 0 ? blocks[i].top - blocks[i - 1].bottom : 0;
          rules.push(`${sel(i)}{margin-top:${(gap + push).toFixed(2)}px !important}`);
        }
        const next = rules.join('\n');
        const changed = next !== css || flow.pages !== pageCount;
        if (next !== css) { css = next; sheet.textContent = css; }
        sheet.disabled = false;
        pageCount = flow.pages;
        // Page and section breaks take no room on the page: they only end it (on while measuring too).
        const nextSize = `[data-kw-paged="${scope}"]{min-height:${((pageCount - 1) * stride + contentHeight).toFixed(2)}px !important}
[data-kw-paged="${scope}"] > .kw-page-break,[data-kw-paged="${scope}"] > .kw-section-break{margin:0 !important;border:0 !important;height:0 !important}`;
        if (nextSize !== sizeCss) { sizeCss = nextSize; sizeSheet.textContent = sizeCss; }
        root.dataset.kwPages = String(pageCount);
        lastWidth = root.offsetWidth;
        setPages(pageCount);
        // Sections: the breaks' settings, and the section each page starts in.
        const breaks: SectionBreakInfo[] = [];
        const childSection: number[] = [];
        for (const child of children) {
          childSection.push(breaks.length);
          const start = child.getAttribute('data-section-break');
          if (start !== null) {
            let settings = {};
            try { settings = normalizeSectionSettings(JSON.parse(child.getAttribute('data-section') ?? '{}')); } catch { /* none */ }
            breaks.push({ start: normalizeSectionStart(start), settings });
          }
        }
        const sectionsOnPages: number[] = [];
        flow.blockPages.forEach((pg, i) => {
          // A break belongs to the section before it; the page goes with the first block on it.
          const sec = children[i].hasAttribute('data-section-break') ? childSection[i] + 1 : childSection[i];
          if (sectionsOnPages[pg - 1] === undefined && !children[i].hasAttribute('data-section-break')) sectionsOnPages[pg - 1] = sec;
        });
        for (let k = 0; k < pageCount; k++) if (sectionsOnPages[k] === undefined) sectionsOnPages[k] = k > 0 ? sectionsOnPages[k - 1] : 0;
        sectionsOnPages.length = pageCount;
        setPageSections((prev) => (prev.join(',') === sectionsOnPages.join(',') ? prev : sectionsOnPages));
        setBreaksKey(JSON.stringify(breaks));
        let current = info.current || 1;
        if (caretAt !== null) {
          // Measured without the gaps: find the caret's block, and its page.
          const idx = blocks.findIndex((b) => b.bottom >= caretAt);
          current = idx >= 0 ? flow.blockPages[idx] : pageCount;
        }
        publish(Math.min(pageCount, current));
        // Page numbers in the contents and cross-references follow the pages.
        if (changed || !locatorSet) {
          locatorSet = true;
          setPageLocator(editor, (el) => {
            const r = editor.getRootElement();
            return r ? String(pageAt(r, el.getBoundingClientRect().top)) : null;
          });
        }
      });
    };

    /**
     * Re-flow once typing pauses (and every so often while it goes on). Long
     * documents take longer to measure, so they wait a little longer.
     */
    const measureSoon = () => {
      const now = performance.now();
      if (!pendingSince) pendingSince = now;
      clearTimeout(timer);
      const blocks = editor.getRootElement()?.childElementCount ?? 0;
      const pause = blocks > 600 ? 450 : blocks > 250 ? 300 : 200;
      const most = blocks > 600 ? 2500 : blocks > 250 ? 1500 : 1000;
      if (now - pendingSince > most) { measure(); return; }
      timer = window.setTimeout(measure, pause);
    };

    measure();
    const root = editor.getRootElement();
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => { const w = editor.getRootElement()?.offsetWidth ?? 0; if (Math.abs(w - lastWidth) > 0.5) measure(); })
      : null;
    if (root) observer?.observe(root);
    window.addEventListener('resize', measure);
    void document.fonts?.ready.then(measure);
    // Pictures change height once loaded.
    const onLoad = (e: Event) => { if ((e.target as Element | null)?.tagName === 'IMG') measureSoon(); };
    root?.addEventListener('load', onLoad, true);
    const unregister = mergeRegister(
      editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
        if (dirtyElements.size || dirtyLeaves.size) measureSoon();
      }),
      editor.registerRootListener((nextRoot) => { if (nextRoot) { observer?.observe(nextRoot); measure(); } }),
      editor.registerCommand(SELECTION_CHANGE_COMMAND, () => { requestAnimationFrame(updateCaretPage); return false; }, COMMAND_PRIORITY_LOW),
    );
    return () => {
      setPageLocator(editor, null);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      root?.removeEventListener('load', onLoad, true);
      unregister();
      sheet.remove();
      sizeSheet.remove();
      const r = editor.getRootElement();
      r?.removeAttribute('data-kw-paged');
      if (r) { delete r.dataset.kwPageStride; delete r.dataset.kwPages; }
      window.dispatchEvent(new CustomEvent<PageInfo | null>(PAGE_INFO_EVENT, { detail: null }));
    };
  }, [editor, scope, contentHeight, stride]);

  const layouts = useMemo(() => sectionLayouts(layout, JSON.parse(breaksKey) as SectionBreakInfo[]), [layout, breaksKey]);
  const numbers = useMemo(() => pageNumbers(pageSections, layouts), [pageSections, layouts]);
  const list = Array.from({ length: pages }, (_, k) => k);
  const textLeft = margins.left;
  const textRight = margins.right;
  const headerTop = Math.max(6, Math.min(HEADER_DISTANCE, margins.top - 24));
  const footerBottom = Math.max(6, Math.min(HEADER_DISTANCE, margins.bottom - 24));
  const date = todayText();
  const paper = pageColor ?? 'var(--bg-paper, #fff)';
  return (
    <>
      <div ref={layerRef} className="kw-page-layer" aria-hidden="true" data-page-count={pages}>
        {list.map((k) => (
          <div key={k} className="kw-page-sheet" data-page={k + 1} style={{ top: k * stride, height, background: paper }}>
            {decor}
            {border && <div className="kw-page-sheet-border" style={{ border }} />}
            {(() => {
              const sec = layouts[pageSections[k] ?? 0] ?? layout;
              const firstOfSection = k === 0 || pageSections[k - 1] !== pageSections[k];
              const { header, footer } = pageHeaderFooter(sec, firstOfSection, numbers[k] ?? k + 1);
              const ctx = { page: formatPageNumber(numbers[k] ?? k + 1, sec.pageNumberFormat), pages, title: title ?? '', date };
              const line = (text: string, cls: string, pos: React.CSSProperties) => {
                if (!text) return null;
                const [a, b, c] = splitParts(fillFields(text, ctx));
                return (
                  <div className={cls} style={{ ...pos, left: textLeft, right: textRight }}>
                    <span>{a}</span><span className="kw-page-center">{b}</span><span className="kw-page-right">{c}</span>
                  </div>
                );
              };
              return (
                <>
                  {line(header, 'kw-page-header', { top: headerTop })}
                  {line(footer, 'kw-page-footer', { bottom: footerBottom })}
                </>
              );
            })()}
          </div>
        ))}
      </div>
      <div className="kw-page-gaps" aria-hidden="true">
        {list.slice(0, -1).map((k) => (
          <div key={k} className="kw-page-gap" style={{ top: k * stride + height, height: PAGE_GAP }} />
        ))}
      </div>
      {showRuler && (
        <VerticalRuler
          top={(Math.min(pages, Math.max(1, caretPage)) - 1) * stride}
          height={height}
          marginTop={margins.top}
          marginBottom={margins.bottom}
          left={0}
        />
      )}
    </>
  );
}
