/**
 * The horizontal ruler, as in Word: the text column (white) between the page
 * margins (grey), ticks in inches or centimetres from the left margin, and
 * the selected paragraph's indents and tab stops.
 *
 * - Drag the top triangle for the first-line indent, the bottom one for a
 *   hanging indent, the box under it to move the whole paragraph, and the
 *   right triangle for the right indent. Alt while dragging: no snapping.
 * - Click the ruler to add a tab stop of the kind shown in the corner button
 *   (click that to change it); drag a stop to move it, or off the ruler to
 *   remove it; double-click for the Tabs dialog.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister } from '@lexical/utils';
import { COMMAND_PRIORITY_LOW, SELECTION_CHANGE_COMMAND } from 'lexical';
import { $applyToSelectedBlocks, $blockFormat, $selectedBlocks } from './paragraphBlocks';
import { TabsDialog } from './TabsDialog';
import { normalizeTabs, type TabAlign, type TabStop } from '../../../lib/paragraphFormat';
import { useEditorPreferencesOptional } from '../../../contexts/EditorPreferencesContext';
import styles from './Ruler.module.css';

const RULER_HEIGHT = 24;

interface Measure {
  /** The paragraph's text column, from the ruler's left edge (unzoomed px). */
  left: number;
  right: number;
  /** Indents from the column's left edge. */
  indentLeft: number;
  /** Lexical's Increase Indent padding, part of the left indent. */
  padStart: number;
  firstLine: number;
  indentRight: number;
  tabs: TabStop[];
}

type Drag =
  | { kind: 'first' | 'hanging' | 'left' | 'right'; x: number }
  | { kind: 'tab'; index: number; x: number; off: boolean }
  | { kind: 'new'; x: number; off: boolean };

const TAB_KINDS: TabAlign[] = ['left', 'center', 'right', 'decimal'];
const TAB_LABEL: Record<TabAlign, string> = { left: 'Left tab', center: 'Centre tab', right: 'Right tab', decimal: 'Decimal tab' };

/** A tab stop's mark: └ ┴ ┘ and ┴ with a dot. */
function TabGlyph({ align, size = 10 }: { align: TabAlign; size?: number }) {
  const s = size;
  return (
    <svg width={s} height={s} viewBox="0 0 10 10" aria-hidden="true" style={{ display: 'block' }}>
      <path
        d={align === 'left' ? 'M2 1V8H9' : align === 'right' ? 'M8 1V8H1' : 'M5 1V8M1 8H9'}
        stroke="currentColor" strokeWidth="2" fill="none"
      />
      {align === 'decimal' && <circle cx="8" cy="4" r="1.2" fill="currentColor" />}
    </svg>
  );
}

export function Ruler({ pageWidth, marginLeft, marginRight }: { pageWidth: number; marginLeft: number; marginRight: number }) {
  const [editor] = useLexicalComposerContext();
  const prefs = useEditorPreferencesOptional();
  const metric = (prefs?.localeId ?? 'en-US') !== 'en-US';
  const ref = useRef<HTMLDivElement>(null);
  const [m, setM] = useState<Measure | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [tabKind, setTabKind] = useState<TabAlign>('left');
  const [dialog, setDialog] = useState(false);
  /** The dashed line down the page while dragging (screen position). */
  const [guide, setGuide] = useState<{ left: number; top: number } | null>(null);

  const scaleOf = () => {
    const el = ref.current;
    return el && el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
  };

  /** Read the selected paragraph's place and format. */
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const scale = scaleOf() || 1;
    const rulerLeft = el.getBoundingClientRect().left;
    const next = editor.getEditorState().read(() => {
      const block = $selectedBlocks()[0];
      if (!block) return null;
      const dom = editor.getElementByKey(block.getKey());
      if (!dom) return null;
      const cs = getComputedStyle(dom);
      const rect = dom.getBoundingClientRect();
      const ml = parseFloat(cs.marginLeft) || 0;
      const mr = parseFloat(cs.marginRight) || 0;
      const fmt = $blockFormat(block);
      const padStart = parseFloat(cs.paddingInlineStart || cs.paddingLeft) || 0;
      return {
        left: (rect.left - rulerLeft) / scale - ml,
        right: (rect.right - rulerLeft) / scale + mr,
        indentLeft: ml + padStart,
        padStart,
        firstLine: fmt.firstLine,
        indentRight: mr,
        tabs: fmt.tabs ?? [],
      } satisfies Measure;
    });
    setM((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, [editor]);

  useEffect(() => {
    let frame = 0;
    const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    soon();
    window.addEventListener('resize', soon);
    return mergeRegister(
      editor.registerUpdateListener(soon),
      editor.registerCommand(SELECTION_CHANGE_COMMAND, () => { soon(); return false; }, COMMAND_PRIORITY_LOW),
      () => { cancelAnimationFrame(frame); window.removeEventListener('resize', soon); },
    );
  }, [editor, measure]);

  // Where the page is under the bar (the page scrolls sideways and zooms; the bar doesn't).
  const barRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; scale: number } | null>(null);
  useEffect(() => {
    let frame = 0;
    const scroller = document.querySelector('[data-editor-scroll]');
    const align = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const stack = document.querySelector('[data-page-stack]');
        const bar = barRef.current;
        if (!stack || !bar) return;
        const r = stack.getBoundingClientRect();
        const next = { left: r.left - bar.getBoundingClientRect().left, scale: r.width / pageWidth || 1 };
        setPlace((p) => (p && Math.abs(p.left - next.left) < 0.5 && Math.abs(p.scale - next.scale) < 0.001 ? p : next));
        measure();
      });
    };
    align();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(align) : null;
    const stack = document.querySelector('[data-page-stack]');
    if (stack) ro?.observe(stack);
    if (barRef.current) ro?.observe(barRef.current);
    scroller?.addEventListener('scroll', align, { passive: true });
    window.addEventListener('resize', align);
    // Zoom animates with a transform, which observers don't see.
    const settle = window.setInterval(align, 500);
    return () => {
      cancelAnimationFrame(frame);
      ro?.disconnect();
      scroller?.removeEventListener('scroll', align);
      window.removeEventListener('resize', align);
      window.clearInterval(settle);
    };
  }, [pageWidth, measure]);

  const unit = metric ? 96 / 2.54 : 96;
  const snap = (x: number, free: boolean) => {
    if (free) return Math.round(x * 10) / 10;
    const step = metric ? unit / 4 : unit / 16;
    return Math.round(x / step) * step;
  };
  /** Pointer x in column coordinates (from the column's left edge). */
  const columnX = (clientX: number) => {
    const el = ref.current;
    if (!el || !m) return 0;
    return (clientX - el.getBoundingClientRect().left) / (scaleOf() || 1) - m.left;
  };
  const offRuler = (clientY: number) => {
    const r = ref.current?.getBoundingClientRect();
    return r ? clientY < r.top - 20 || clientY > r.bottom + 20 : false;
  };

  const update = (fn: Parameters<typeof $applyToSelectedBlocks>[0]) => {
    editor.update(() => $applyToSelectedBlocks(fn));
  };

  const commit = (d: Drag) => {
    if (!m) return;
    const width = m.right - m.left;
    const x = Math.max(-m.left, Math.min(width, d.x));
    switch (d.kind) {
      case 'first':
        update(() => ({ firstLine: Math.round(x - m.indentLeft) }));
        break;
      case 'hanging': {
        // The left indent moves; the first line stays where it is.
        const firstAt = m.indentLeft + m.firstLine;
        update(() => ({ indentLeft: Math.round(x - m.padStart), firstLine: Math.round(firstAt - x) }));
        break;
      }
      case 'left':
        update(() => ({ indentLeft: Math.round(x - m.padStart) }));
        break;
      case 'right':
        update(() => ({ indentRight: Math.round(Math.max(-(pageWidth - m.right), width - x)) }));
        break;
      case 'tab': {
        const tabs = m.tabs.filter((_, i) => i !== d.index);
        if (!d.off && x >= 0) tabs.push({ ...m.tabs[d.index], position: x });
        update(() => ({ tabs: normalizeTabs(tabs) }));
        break;
      }
      case 'new':
        if (!d.off && x > 0) update((cur) => ({ tabs: normalizeTabs([...(cur.tabs ?? []), { position: x, align: tabKind }]) }));
        break;
    }
  };

  const startDrag = (e: React.PointerEvent, make: (x: number) => Drag) => {
    if (!m || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    let current = make(snap(columnX(e.clientX), e.altKey));
    const showGuide = (x: number) => {
      const el = ref.current;
      const bar = barRef.current;
      if (!el || !bar || !m) return;
      setGuide({ left: el.getBoundingClientRect().left + (m.left + x) * (scaleOf() || 1), top: bar.getBoundingClientRect().bottom });
    };
    setDrag(current);
    showGuide(current.x);
    const move = (ev: PointerEvent) => {
      const x = snap(columnX(ev.clientX), ev.altKey);
      current = { ...current, x, ...('off' in current ? { off: offRuler(ev.clientY) } : {}) } as Drag;
      setDrag(current);
      showGuide(x);
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', cancel);
      setDrag(null);
      setGuide(null);
      commit(current);
      editor.focus();
    };
    const cancel = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', cancel);
      setDrag(null);
      setGuide(null);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', cancel);
  };

  // Where things are drawn, with the drag applied.
  const textLeft = m ? m.left : marginLeft;
  const textRight = m ? m.right : pageWidth - marginRight;
  let indentLeft = m?.indentLeft ?? 0;
  let firstAt = (m?.indentLeft ?? 0) + (m?.firstLine ?? 0);
  let rightAt = textRight - textLeft - (m?.indentRight ?? 0);
  let tabs = m?.tabs ?? [];
  if (drag && m) {
    if (drag.kind === 'first') firstAt = drag.x;
    if (drag.kind === 'hanging') indentLeft = drag.x;
    if (drag.kind === 'left') { firstAt += drag.x - indentLeft; indentLeft = drag.x; }
    if (drag.kind === 'right') rightAt = drag.x;
    if (drag.kind === 'tab') tabs = tabs.map((t, i) => (i === drag.index ? { ...t, position: drag.x } : t)).filter((_, i) => !(i === drag.index && drag.off));
  }

  // Ticks from the column's left edge, both ways.
  const ticks: Array<{ x: number; size: 'l' | 'm' | 's'; label?: string }> = [];
  const sub = metric ? 4 : 8;
  const step = unit / sub;
  for (let k = Math.ceil(-textLeft / step); k * step <= pageWidth - textLeft; k++) {
    const x = textLeft + k * step;
    if (k % sub === 0) ticks.push({ x, size: 'l', label: k === 0 ? undefined : String(Math.abs(k / sub)) });
    else ticks.push({ x, size: k % (sub / 2) === 0 ? 'm' : 's' });
  }
  const valueLabel = (x: number) => (metric ? `${(x / unit).toFixed(2)} cm` : `${(x / unit).toFixed(2)}"`);

  return (
    <div className={styles.rulerBar} ref={barRef}>
      <div
        ref={ref}
        className={styles.ruler}
        style={{ width: pageWidth, left: place?.left ?? 0, transform: `scale(${place?.scale ?? 1})`, visibility: place ? 'visible' : 'hidden' }}
        role="toolbar"
        aria-label="Ruler"
        onPointerDown={(e) => {
          // Clicking the ruler in the text column adds a tab stop.
          if (!m) return;
          const x = columnX(e.clientX);
          if (x <= 0 || x >= textRight - textLeft) return;
          startDrag(e, (sx) => ({ kind: 'new', x: sx, off: false }));
        }}
        onDoubleClick={() => setDialog(true)}
      >
        <div className={styles.margin} style={{ left: 0, width: Math.max(0, textLeft) }} />
        <div className={styles.margin} style={{ left: textRight, right: 0 }} />
        <svg className={styles.ticks} width={pageWidth} height={RULER_HEIGHT} aria-hidden="true">
          {ticks.map((t, i) => (t.label
            ? <text key={i} x={t.x} y={15} textAnchor="middle">{t.label}</text>
            : <line key={i} x1={t.x} x2={t.x} y1={t.size === 'l' ? 6 : t.size === 'm' ? 9 : 11} y2={t.size === 'l' ? 18 : t.size === 'm' ? 15 : 13} />))}
        </svg>
        <button
          type="button"
          className={styles.tabKind}
          style={{ left: Math.max(2, textLeft - 22) }}
          title={`${TAB_LABEL[tabKind]} — click the ruler to add one; click here to change`}
          aria-label={`Tab stop kind: ${TAB_LABEL[tabKind]}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setTabKind(TAB_KINDS[(TAB_KINDS.indexOf(tabKind) + 1) % TAB_KINDS.length])}
        >
          <TabGlyph align={tabKind} />
        </button>
        {m && (
          <>
            {tabs.map((t, i) => (
              <div
                key={`${i}-${t.position}`}
                className={styles.tabStop}
                style={{ left: textLeft + t.position }}
                title={`${TAB_LABEL[t.align]} at ${valueLabel(t.position)}${t.leader && t.leader !== 'none' ? ` (${t.leader} leader)` : ''}. Drag to move, drag off to remove.`}
                onPointerDown={(e) => startDrag(e, (x) => ({ kind: 'tab', index: i, x, off: false }))}
                onDoubleClick={(e) => { e.stopPropagation(); setDialog(true); }}
              >
                <TabGlyph align={t.align} />
              </div>
            ))}
            <div className={`${styles.marker} ${styles.first}`} style={{ left: textLeft + firstAt }} title={`First line indent: ${valueLabel(firstAt)}`}
              role="slider" aria-label="First line indent" aria-valuenow={Math.round(firstAt)}
              onPointerDown={(e) => startDrag(e, (x) => ({ kind: 'first', x }))} />
            <div className={`${styles.marker} ${styles.hanging}`} style={{ left: textLeft + indentLeft }} title={`Hanging indent: ${valueLabel(indentLeft)}`}
              role="slider" aria-label="Hanging indent" aria-valuenow={Math.round(indentLeft)}
              onPointerDown={(e) => startDrag(e, (x) => ({ kind: 'hanging', x }))} />
            <div className={`${styles.marker} ${styles.leftBox}`} style={{ left: textLeft + indentLeft }} title={`Left indent: ${valueLabel(indentLeft)}`}
              role="slider" aria-label="Left indent" aria-valuenow={Math.round(indentLeft)}
              onPointerDown={(e) => startDrag(e, (x) => ({ kind: 'left', x }))} />
            <div className={`${styles.marker} ${styles.right}`} style={{ left: textLeft + rightAt }} title={`Right indent: ${valueLabel(textRight - textLeft - rightAt)}`}
              role="slider" aria-label="Right indent" aria-valuenow={Math.round(textRight - textLeft - rightAt)}
              onPointerDown={(e) => startDrag(e, (x) => ({ kind: 'right', x }))} />
          </>
        )}
        {drag && m && !('off' in drag && drag.off) && (
          <div className={styles.dragValue} style={{ left: textLeft + drag.x }}>{valueLabel(drag.kind === 'right' ? textRight - textLeft - drag.x : drag.x)}</div>
        )}
      </div>
      {drag && m && guide && <div className={styles.guide} style={{ left: guide.left, top: guide.top }} />}
      {dialog && m && (
        <TabsDialog
          tabs={m.tabs}
          metric={metric}
          onClose={() => { setDialog(false); editor.focus(); }}
          onApply={(next) => update(() => ({ tabs: normalizeTabs(next) }))}
        />
      )}
    </div>
  );
}
