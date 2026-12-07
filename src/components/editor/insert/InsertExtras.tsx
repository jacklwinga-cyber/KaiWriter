/**
 * Insert tab extras: Cover Page, Blank Page, Drop Cap, Screenshot and Draw Table.
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createParagraphNode, $getNearestNodeFromDOMNode, $getRoot, $getSelection, $isRangeSelection, type LexicalNode } from 'lexical';
import { $insertNodeToNearestRoot } from '@lexical/utils';
import { $isTableRowNode } from '@lexical/table';
import { BookImage, CaseSensitive, FilePlus2, MonitorUp } from 'lucide-react';
import { Dropdown } from '../ribbon/PageBackgroundMenus';
import { Shell } from '../dialogShell';
import { button, field, primary } from '../dialogStyles';
import { $createPageBreakNode } from '../nodes/PageBreakNode';
import { INSERT_IMAGE_COMMAND, reportImageError } from '../imageInsert';
import { $selectedBlocks } from '../shortcuts/paragraphShortcuts';
import { $getBlockStyle, $setBlockStyle } from '../paragraphStyleState';
import { $createDesignedTable } from '../table/tableActions';
import { buildParagraphStyle, parseParagraphStyle, type DropCap } from '../../../lib/paragraphFormat';
import { formatDate } from '../../../lib/dateFormat';
import { $insertCoverPage, $removeCoverPage, COVER_DESIGNS, type CoverDesign } from './coverPage';
import styles from '../../layout/MainLayout.module.css';

const blue = { color: 'var(--brand-primary)' };
const menuItem: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 };
const small: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, padding: '3px 6px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' };

/** A small ribbon button: icon and label on one line (Word's stacked buttons). */
export function SmallButton({ icon, label, title, onClick, preventFocus }: { icon: React.ReactNode; label: string; title?: string; onClick: () => void; preventFocus?: boolean }) {
  return (
    <button type="button" title={title} style={small} className={styles.smallRibbonBtn}
      onMouseDown={preventFocus ? (e) => e.preventDefault() : undefined} onClick={onClick}>
      {icon}<span>{label}</span>
    </button>
  );
}

/** The text width of the page, for things drawn full width. */
function textWidth(root: HTMLElement | null): number {
  if (!root) return 600;
  const cs = getComputedStyle(root);
  return root.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
}

function CoverThumb({ design, accent }: { design: CoverDesign; accent: string }) {
  const line = (w: string, h: number, color: string, extra: React.CSSProperties = {}) => <div style={{ width: w, height: h, background: color, borderRadius: 1, ...extra }} />;
  const center = design === 'classic';
  return (
    <div aria-hidden style={{ width: 76, height: 100, background: '#FFFFFF', border: '1px solid #BFBFBF', display: 'flex', flexDirection: 'column', alignItems: center ? 'center' : 'flex-start', padding: 8, gap: 3, boxSizing: 'border-box' }}>
      <div style={{ height: design === 'minimal' ? 46 : 22 }} />
      {design === 'banded' ? line('calc(100% + 16px)', 16, accent, { marginLeft: -8 }) : null}
      {design === 'sideline' ? line('40%', 3, accent) : null}
      {design !== 'banded' ? line('80%', 6, accent) : null}
      {line('55%', 3, '#A6A6A6')}
      <div style={{ flex: 1 }} />
      {line('35%', 2, '#7F7F7F')}
      {line('25%', 2, '#A6A6A6')}
    </div>
  );
}

function CoverDialog({ design, onClose }: { design: CoverDesign; onClose: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [info, setInfo] = useState({ title: '', subtitle: '', author: '', date: formatDate(Date.now()) });
  const label = COVER_DESIGNS.find((d) => d.design === design)?.label ?? 'Cover';
  const insert = () => {
    const width = textWidth(editor.getRootElement());
    editor.update(() => $insertCoverPage(design, { ...info, title: info.title.trim() || 'Document title' }, width));
    onClose();
    editor.getRootElement()?.scrollIntoView({ block: 'start' });
  };
  const input = (key: keyof typeof info, text: string, placeholder: string) => (
    <label style={{ display: 'grid', gridTemplateColumns: '80px 1fr', alignItems: 'center', gap: 8 }}>
      {text}
      <input style={field} value={info[key]} placeholder={placeholder} autoFocus={key === 'title'} onChange={(e) => setInfo({ ...info, [key]: e.target.value })} />
    </label>
  );
  return (
    <Shell title={`Cover Page: ${label}`} onClose={onClose}>
      <form style={{ display: 'flex', flexDirection: 'column', gap: 8 }} onSubmit={(e) => { e.preventDefault(); insert(); }}>
        {input('title', 'Title', 'Document title')}
        {input('subtitle', 'Subtitle', 'Subtitle (optional)')}
        {input('author', 'Author', 'Author (optional)')}
        {input('date', 'Date', 'DD/MM/YYYY')}
        <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>The cover page goes before the first page and replaces any cover page already there. You can edit its text on the page afterwards.</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" style={button} onClick={onClose}>Cancel</button>
          <button type="submit" style={primary}>Insert</button>
        </div>
      </form>
    </Shell>
  );
}

export function CoverPageMenu() {
  const [editor] = useLexicalComposerContext();
  const [design, setDesign] = useState<CoverDesign | null>(null);
  return (
    <>
      <Dropdown label="Cover Page" icon={<BookImage size={24} style={blue} />} title="Add a designed cover page at the start of the document">
        {(close) => (
          <div role="menu" aria-label="Cover Page">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 92px)', gap: 6 }}>
              {COVER_DESIGNS.map((d) => (
                <button key={d.design} type="button" role="menuitem" title={d.hint}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: 6, border: 0, borderRadius: 6, background: 'none', color: 'inherit', cursor: 'pointer', fontSize: 12 }}
                  onClick={() => { close(); setDesign(d.design); }}>
                  <CoverThumb design={d.design} accent={d.accent} />
                  {d.label}
                </button>
              ))}
            </div>
            <div style={{ height: 1, background: 'var(--border-color)', margin: '8px 0' }} />
            <button type="button" role="menuitem" style={menuItem}
              onClick={() => {
                let removed = false;
                editor.update(() => { removed = $removeCoverPage(); }, { onUpdate: () => { if (!removed) reportImageError('This document has no cover page inserted from Insert ▸ Cover Page.'); } });
                close();
              }}>
              Remove Current Cover Page
            </button>
          </div>
        )}
      </Dropdown>
      {design && <CoverDialog design={design} onClose={() => setDesign(null)} />}
    </>
  );
}

/** Insert ▸ Blank Page: a whole empty page at the cursor (two page breaks). */
function $insertBlankPage(): void {
  const selection = $getSelection();
  const before = $createPageBreakNode();
  const blank = $createParagraphNode();
  const after = $createPageBreakNode();
  if ($isRangeSelection(selection)) {
    $insertNodeToNearestRoot(before);
    before.insertAfter(blank);
    blank.insertAfter(after);
  } else {
    $getRoot().append(before, blank, after);
  }
  blank.selectStart();
}

export function DropCapMenu() {
  const [editor] = useLexicalComposerContext();
  const [current, setCurrent] = useState<DropCap | undefined>(undefined);
  const apply = (dropCap: DropCap | undefined) => editor.update(() => {
    for (const block of $selectedBlocks()) $setBlockStyle(block, buildParagraphStyle({ dropCap }, $getBlockStyle(block)));
  });
  const options: Array<[DropCap | undefined, string, string]> = [
    [undefined, 'None', 'No drop cap'],
    ['dropped', 'Dropped', 'A large first letter in the paragraph'],
    ['margin', 'In Margin', 'A large first letter in the left margin'],
  ];
  return (
    <div onPointerDownCapture={() => editor.read(() => {
      const block = $selectedBlocks()[0];
      setCurrent(block ? parseParagraphStyle($getBlockStyle(block)).dropCap : undefined);
    })}>
      <Dropdown small label="Drop Cap" icon={<CaseSensitive size={14} style={blue} aria-hidden />} active={Boolean(current)} title="A large capital letter at the start of a paragraph">
        {(close) => (
          <div role="menu" aria-label="Drop Cap">
            {options.map(([value, label, hint]) => (
              <button key={label} type="button" role="menuitemradio" aria-checked={current === value} title={hint}
                style={{ ...menuItem, fontWeight: current === value ? 600 : 400 }} onMouseDown={(e) => e.preventDefault()}
                onClick={() => { apply(value); close(); }}>
                {label}
              </button>
            ))}
          </div>
        )}
      </Dropdown>
    </div>
  );
}

/** Insert ▸ Screenshot: the browser asks which screen, window or tab to share; one frame is inserted as a picture. */
export function ScreenshotButton() {
  const [editor] = useLexicalComposerContext();
  const capture = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      reportImageError('This browser cannot take screenshots. Paste a screenshot instead (Print Screen, then Ctrl+V).');
      return;
    }
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const video = document.createElement('video');
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')?.drawImage(video, 0, 0);
      const width = Math.min(600, canvas.width);
      const height = Math.round(canvas.height * (width / Math.max(1, canvas.width)));
      editor.dispatchCommand(INSERT_IMAGE_COMMAND, { src: canvas.toDataURL('image/png'), altText: 'Screenshot', width, height });
    } catch (e) {
      if ((e as DOMException)?.name !== 'NotAllowedError') reportImageError('The screenshot could not be taken.');
    } finally {
      stream?.getTracks().forEach((t) => t.stop());
    }
  };
  return <SmallButton icon={<MonitorUp size={14} style={blue} aria-hidden />} label="Screenshot" title="Insert a picture of a window, tab or screen (your browser asks which)" onClick={() => void capture()} />;
}

export function BlankPageButton() {
  const [editor] = useLexicalComposerContext();
  return <SmallButton preventFocus icon={<FilePlus2 size={14} style={blue} aria-hidden />} label="Blank Page" title="Insert a blank page at the cursor" onClick={() => editor.update($insertBlankPage)} />;
}

/**
 * Table ▸ Draw Table: drag a rectangle on the page; a table of that size goes
 * there, about one row per 28 px and one column per 120 px.
 */
export function DrawTableOverlay({ onDone }: { onDone: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [rect, setRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const finish = (r: NonNullable<typeof rect>, overlay: HTMLElement) => {
    const w = Math.abs(r.x1 - r.x0);
    const h = Math.abs(r.y1 - r.y0);
    onDone();
    if (w < 20 || h < 12) return;
    overlay.style.pointerEvents = 'none';
    const hit = document.elementFromPoint(Math.min(r.x0, r.x1) + 2, Math.min(r.y0, r.y1) + 2);
    const root = editor.getRootElement();
    const cols = Math.max(1, Math.min(30, Math.round(w / 120)));
    const rows = Math.max(1, Math.min(60, Math.round(h / 28)));
    const maxW = textWidth(root);
    editor.update(() => {
      let anchor: LexicalNode | null = hit && root?.contains(hit) ? $getNearestNodeFromDOMNode(hit) : null;
      while (anchor && anchor.getParent() && !anchor.getParent()!.is($getRoot())) anchor = anchor.getParent();
      const table = $createDesignedTable(rows, cols, false);
      const width = Math.min(maxW, w);
      table.setColWidths(Array.from({ length: cols }, () => Math.round(width / cols)));
      table.getChildren().forEach((row) => { if ($isTableRowNode(row)) row.setHeight(Math.max(20, Math.round(h / rows))); });
      if (anchor && anchor.getParent()) anchor.insertAfter(table);
      else $insertNodeToNearestRoot(table);
      table.selectStart();
    });
  };
  return createPortal(
    <div role="application" aria-label="Draw a table: drag a rectangle on the page. Press Escape to stop." tabIndex={-1}
      ref={(el) => el?.focus()}
      onKeyDown={(e) => { if (e.key === 'Escape') onDone(); }}
      onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); setRect({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY }); }}
      onPointerMove={(e) => { if (rect) setRect({ ...rect, x1: e.clientX, y1: e.clientY }); }}
      onPointerUp={(e) => { if (rect) finish({ ...rect, x1: e.clientX, y1: e.clientY }, e.currentTarget); else onDone(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 950, cursor: 'crosshair', outline: 'none' }}>
      <div style={{ position: 'fixed', top: 8, left: '50%', transform: 'translateX(-50%)', background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 6, padding: '4px 10px', fontSize: 12, pointerEvents: 'none' }}>
        Drag to draw the table · Esc to cancel
      </div>
      {rect && (
        <div style={{ position: 'fixed', left: Math.min(rect.x0, rect.x1), top: Math.min(rect.y0, rect.y1), width: Math.abs(rect.x1 - rect.x0), height: Math.abs(rect.y1 - rect.y0), border: '1px solid #000', pointerEvents: 'none',
          backgroundImage: `repeating-linear-gradient(90deg, transparent 0 ${Math.max(1, Math.abs(rect.x1 - rect.x0) / Math.max(1, Math.round(Math.abs(rect.x1 - rect.x0) / 120))) - 1}px, rgba(0,0,0,0.4) 0 ${Math.max(1, Math.abs(rect.x1 - rect.x0) / Math.max(1, Math.round(Math.abs(rect.x1 - rect.x0) / 120)))}px)` }} />
      )}
    </div>,
    document.body,
  );
}
