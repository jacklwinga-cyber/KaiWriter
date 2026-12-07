/** Footnotes at the bottom of a page, and endnotes after the text, as Word shows them. */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { targetKey, useReferenceIndex } from './referenceStore';
import { goToNode } from './goTo';
import { NOTE_FONT_PX, NOTE_LINE, OPEN_NOTE_EVENT } from './noteMeasure';

export interface NotePlacement {
  /** Root coordinates. */
  top: number;
  ids: string[];
  /** A short line above (footnotes) or an "Endnotes" heading. */
  kind: 'footnote' | 'endnote';
}

export function PageNotes({ placements, left, width }: { placements: NotePlacement[]; left: number; width: number }) {
  const [editor] = useLexicalComposerContext();
  const index = useReferenceIndex(editor);
  const open = (id: string) => {
    const key = index.keys.get(targetKey('note', id));
    if (key) goToNode(editor, key);
    window.dispatchEvent(new CustomEvent(OPEN_NOTE_EVENT, { detail: id }));
  };
  return (
    <>
      {placements.map((p, k) => (
        <div key={k} data-page-notes={p.kind} style={{ position: 'absolute', top: p.top, left, width, fontSize: NOTE_FONT_PX, lineHeight: NOTE_LINE, pointerEvents: 'auto' }}>
          {p.kind === 'footnote'
            ? <div aria-hidden="true" style={{ width: '33%', borderTop: '1px solid currentColor', opacity: 0.6, margin: '6px 0 7px' }} />
            : <div style={{ fontWeight: 600, margin: '6px 0 4px' }}>Endnotes</div>}
          {p.ids.map((id) => {
            const n = index.notes.get(id);
            if (!n) return null;
            return (
              <div key={id} role="button" tabIndex={0} title="Click to edit this note" onClick={() => open(id)} onKeyDown={(e) => { if (e.key === 'Enter') open(id); }}
                style={{ cursor: 'pointer', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', marginBottom: 2 }}>
                <sup>{n.mark}</sup> {n.text || <em style={{ opacity: 0.6 }}>(empty note)</em>}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}
