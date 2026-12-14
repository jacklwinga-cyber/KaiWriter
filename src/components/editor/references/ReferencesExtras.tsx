/**
 * The References tab in this editor's continuous page view:
 * - page numbers for contents and "page" cross-references, estimated the same
 *   way as the Navigation pane's Pages list (page height plus page breaks);
 * - footnotes and endnotes listed below the text (Word puts footnotes at the
 *   foot of each page; the Word and PDF exports do too).
 */
import { useEffect } from 'react';
import { typingDebounce } from '../typingOnly';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { setPageLocator, targetKey, useReferenceIndex } from './referenceStore';
import { goToNode } from './goTo';
import { OPEN_NOTE_EVENT } from './noteMeasure';

/** The page an element sits on: its height down the sheet, plus page breaks before it. */
function estimatePage(root: HTMLElement, el: Element): string {
  const rect = root.getBoundingClientRect();
  const scale = rect.width / (root.offsetWidth || rect.width || 1) || 1;
  const css = getComputedStyle(root);
  const height = Math.max(100, (parseFloat(css.getPropertyValue('--page-min-height')) || 1122) - 2 * (parseFloat(css.getPropertyValue('--page-padding')) || 96));
  let breaks = 0;
  for (const br of Array.from(root.querySelectorAll('.kw-page-break'))) {
    if (br.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) breaks++;
  }
  const top = (el.getBoundingClientRect().top - rect.top) / scale;
  return String(Math.max(1, Math.floor(top / height) + 1 + breaks));
}

export function PageNumberEstimatePlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    let frame = 0;
    const refresh = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = editor.getRootElement();
        setPageLocator(editor, root ? (el) => estimatePage(root, el) : null);
      });
    };
    refresh();
    const [refreshSoon, cancelRefresh] = typingDebounce(refresh);
    const off = editor.registerUpdateListener(refreshSoon);
    window.addEventListener('resize', refresh);
    return () => { off(); cancelRefresh(); window.removeEventListener('resize', refresh); cancelAnimationFrame(frame); setPageLocator(editor, null); };
  }, [editor]);
  return null;
}

/** Footnotes, then endnotes, below the text; click one to edit it. */
export function NotesList() {
  const [editor] = useLexicalComposerContext();
  const index = useReferenceIndex(editor);
  const notes = Array.from(index.notes.entries()).map(([id, n]) => ({ id, ...n }));
  if (!notes.length) return null;
  const open = (id: string) => {
    const key = index.keys.get(targetKey('note', id));
    if (key) goToNode(editor, key);
    window.dispatchEvent(new CustomEvent(OPEN_NOTE_EVENT, { detail: id }));
  };
  const group = (kind: 'footnote' | 'endnote', title: string) => {
    const list = notes.filter((n) => n.kind === kind);
    if (!list.length) return null;
    return (
      <section aria-label={title} data-notes-list={kind} style={{ marginTop: 18 }}>
        {kind === 'footnote'
          ? <div aria-hidden="true" style={{ width: '33%', borderTop: '1px solid currentColor', opacity: 0.6, margin: '0 0 6px' }} />
          : <div style={{ fontWeight: 600, margin: '0 0 4px' }}>{title}</div>}
        {list.map((n) => (
          <div key={n.id} role="button" tabIndex={0} title="Click to edit this note" onClick={() => open(n.id)} onKeyDown={(e) => { if (e.key === 'Enter') open(n.id); }}
            style={{ cursor: 'pointer', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', marginBottom: 2 }}>
            <sup>{n.mark}</sup> {n.text || <em style={{ opacity: 0.6 }}>(empty note)</em>}
          </div>
        ))}
      </section>
    );
  };
  return (
    <div contentEditable={false} style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--text-paper, #172b42)', marginTop: 24, userSelect: 'none' }}>
      {group('footnote', 'Footnotes')}
      {group('endnote', 'Endnotes')}
    </div>
  );
}
