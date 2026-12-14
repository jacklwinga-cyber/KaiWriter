/**
 * Insert tab extras: Cover Page, Drop Cap and Screenshot, and the small
 * stacked ribbon button they share.
 */
import { useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getSelection, $isRangeSelection, type ElementNode } from 'lexical';
import { BookImage, CaseSensitive, MonitorUp } from 'lucide-react';
import { Dropdown } from '../ribbon/RibbonDropdown';
import { Shell } from '../dialogShell';
import { button, field, primary } from '../dialogStyles';
import { INSERT_IMAGE_COMMAND } from '../editorCommands';
import { showEditorNotice as reportImageError } from '../editorNotice';
import { getParagraphStyle, paragraphTarget, setParagraphFormat } from '../../../lib/paragraphStyleState';
import { parseParagraphStyle, type DropCap } from '../../../lib/paragraphFormat';
import { formatDate } from '../../../lib/dateFormat';
import { $removeCoverPage, COVER_DESIGNS, insertCoverPage, type CoverDesign } from './coverPage';
import styles from '../../layout/MainLayout.module.css';

/** The paragraphs the selection touches. */
function $selectedBlocks(): ElementNode[] {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return [];
  const blocks = new Map<string, ElementNode>();
  for (const node of [selection.anchor.getNode(), ...selection.getNodes()]) {
    const block = paragraphTarget(node);
    if (block) blocks.set(block.getKey(), block);
  }
  return [...blocks.values()];
}

const blue = { color: 'var(--accent-primary)' };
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
    void insertCoverPage(editor, design, { ...info, title: info.title.trim() || 'Document title' }, width).catch(() => reportImageError('The cover page could not be inserted.'));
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
                let told = false; // Lexical can run onUpdate twice.
                editor.update(() => { removed = $removeCoverPage(); }, { onUpdate: () => { if (!removed && !told) { told = true; reportImageError('This document has no cover page inserted from Insert ▸ Cover Page.'); } } });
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

export function DropCapMenu() {
  const [editor] = useLexicalComposerContext();
  const [current, setCurrent] = useState<DropCap | undefined>(undefined);
  const apply = (dropCap: DropCap | undefined) => editor.update(() => {
    for (const block of $selectedBlocks()) setParagraphFormat(block, { dropCap });
  });
  const options: Array<[DropCap | undefined, string, string]> = [
    [undefined, 'None', 'No drop cap'],
    ['dropped', 'Dropped', 'A large first letter in the paragraph'],
    ['margin', 'In Margin', 'A large first letter in the left margin'],
  ];
  return (
    <div onPointerDownCapture={() => editor.read(() => {
      const block = $selectedBlocks()[0];
      setCurrent(block ? parseParagraphStyle(getParagraphStyle(block)).dropCap : undefined);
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

