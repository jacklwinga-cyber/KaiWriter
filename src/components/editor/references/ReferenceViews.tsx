/** How reference nodes look and behave in the editor. */
import { focusThen } from '../focusThen';
import { useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, type NodeKey } from 'lexical';
import { crossRefText, type CrossRefShow, type CrossRefTarget, type NoteKind, type TocEntry } from '../../../lib/references';
import { pageOfElement, targetKey, usePageVersion, useReferenceIndex } from './referenceStore';
import { goToNode, notesToOpen } from './goTo';
import { OPEN_NOTE_EVENT } from './noteMeasure';
import { $isCrossRefNode, $isNoteNode, UPDATE_TOC_COMMAND } from './ReferenceNodes';
import styles from './references.module.css';

export function BookmarkView({ name }: { name: string }) {
  return <span className={styles.bookmark} title={`Bookmark: ${name}`} aria-label={`Bookmark ${name}`} />;
}

export function CaptionNumberView({ captionId }: { captionId: string }) {
  const [editor] = useLexicalComposerContext();
  const index = useReferenceIndex(editor);
  // Same look as the caption text around it (small, italic, blue-grey, as Word's Caption style).
  return <span style={{ fontSize: 12, fontStyle: 'italic', color: '#44546a' }}>{index.captions.get(captionId)?.number ?? '?'}</span>;
}

export function NoteView({ nodeKey, noteId, kind, text }: { nodeKey: NodeKey; noteId: string; kind: NoteKind; text: string }) {
  const [editor] = useLexicalComposerContext();
  const index = useReferenceIndex(editor);
  const mark = index.notes.get(noteId)?.mark ?? '?';
  const [open, setOpen] = useState(() => notesToOpen.has(noteId));
  const [draft, setDraft] = useState(text);
  useEffect(() => { notesToOpen.delete(noteId); }, [noteId]);
  useEffect(() => {
    const onOpen = (e: Event) => { if ((e as CustomEvent<string>).detail === noteId) { setDraft(text); setOpen(true); } };
    window.addEventListener(OPEN_NOTE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_NOTE_EVENT, onOpen);
  }, [noteId, text]);
  const box = useRef<HTMLSpanElement>(null);
  // A note opened straight after inserting it: the editor takes focus back, so ask for it again.
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => { const ta = box.current?.querySelector('textarea'); if (ta && document.activeElement !== ta) ta.focus(); }, 60);
    return () => window.clearTimeout(t);
  }, [open]);
  const label = `${kind === 'endnote' ? 'Endnote' : 'Footnote'} ${mark}`;

  const save = (value: string) => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if ($isNoteNode(node) && node.getText() !== value) node.setText(value);
    });
  };
  const close = () => {
    save(draft);
    setOpen(false);
    // Carry on typing after the mark.
    window.setTimeout(() => {
      focusThen(editor, () => editor.update(() => { $getNodeByKey(nodeKey)?.selectNext(0, 0); }));
    }, 0);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) { save(draft); setOpen(false); } };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  });

  const toggle = () => {
    if (open) close();
    else { setDraft(text); setOpen(true); }
  };

  return (
    <span ref={box} style={{ position: 'relative' }}>
      <span
        className={styles.noteMark}
        role="button"
        tabIndex={0}
        aria-label={`${label}: ${text || 'empty'}`}
        title={text || `${label} (empty): click to write it`}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(); }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}
      >{mark}</span>
      {open && (
        <span className={styles.notePopover} role="dialog" aria-label={label} contentEditable={false} style={{ top: '1.6em', left: 0 }}
          onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onBeforeInput={(e) => e.stopPropagation()}>
          <strong style={{ display: 'block', marginBottom: 6 }}>{label}</strong>
          <textarea
            autoFocus
            aria-label={`${label} text`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.preventDefault(); close(); }
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); close(); }
            }}
          />
          <span style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            <button type="button" onClick={close}>Done</button>
            <button type="button" onClick={() => {
              editor.update(() => { const n = $getNodeByKey(nodeKey); if ($isNoteNode(n)) n.setText(draft).setKind(kind === 'endnote' ? 'footnote' : 'endnote'); });
              setOpen(false);
            }}>Convert to {kind === 'endnote' ? 'footnote' : 'endnote'}</button>
            <button type="button" onClick={() => { editor.update(() => { $getNodeByKey(nodeKey)?.remove(); }); }}>Delete</button>
          </span>
        </span>
      )}
    </span>
  );
}

export function CrossRefView({ nodeKey, target, show, cached }: { nodeKey: NodeKey; target: CrossRefTarget; show: CrossRefShow; cached: string }) {
  const [editor] = useLexicalComposerContext();
  const index = useReferenceIndex(editor);
  usePageVersion(editor);
  const key = index.keys.get(targetKey(target.kind, target.id));
  const page = show === 'page' && key ? pageOfElement(editor, editor.getElementByKey(key)) : null;
  const live = crossRefText(index, target, show, page ?? undefined);
  const text = live ?? cached;

  // Keep the last result, for Word and in case the target is deleted.
  useEffect(() => {
    if (live === null || live === cached) return;
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if ($isCrossRefNode(node)) node.setCached(live);
    }, { tag: 'history-merge' });
  }, [editor, live, cached, nodeKey]);

  return (
    <span
      className={`${styles.crossRef} ${live === null ? styles.missing : ''}`}
      role="link"
      tabIndex={0}
      title={live === null ? 'Error! Reference source not found.' : 'Cross-reference: click to go there'}
      onClick={(e) => { e.preventDefault(); if (key) goToNode(editor, key); }}
      onKeyDown={(e) => { if (e.key === 'Enter' && key) { e.preventDefault(); goToNode(editor, key); } }}
    >{text || (live === null ? 'Error! Reference source not found.' : '')}</span>
  );
}

export function TocView({ nodeKey, entries }: { nodeKey: NodeKey; entries: TocEntry[] }) {
  const [editor] = useLexicalComposerContext();
  const index = useReferenceIndex(editor);
  const [asking, setAsking] = useState(false);
  const go = (e: TocEntry) => {
    const key = e.anchor ? index.keys.get(targetKey('heading', e.anchor)) : undefined;
    if (key) { goToNode(editor, key); return; }
    // Imported tables may have no anchors yet: find the heading by its text.
    for (const [anchor, h] of index.headings) {
      if (h.text === e.text) { const k = index.keys.get(targetKey('heading', anchor)); if (k) { goToNode(editor, k); return; } }
    }
  };
  return (
    <div className={styles.toc} contentEditable={false} role="navigation" aria-label="Table of contents">
      <div className={styles.tocBar}>
        <button type="button" onClick={() => setAsking(true)}>Update Table…</button>
        <button type="button" onClick={() => editor.update(() => { $getNodeByKey(nodeKey)?.remove(); })}>Remove</button>
      </div>
      {asking && (
        <div role="dialog" aria-label="Update Table of Contents" className={styles.notePopover} style={{ top: 0, left: 0 }}>
          <strong style={{ display: 'block', marginBottom: 6 }}>Update Table of Contents</strong>
          <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => { editor.dispatchCommand(UPDATE_TOC_COMMAND, 'pages'); setAsking(false); }}>Update page numbers only</button>
            <button type="button" onClick={() => { editor.dispatchCommand(UPDATE_TOC_COMMAND, 'all'); setAsking(false); }}>Update entire table</button>
            <button type="button" onClick={() => setAsking(false)}>Cancel</button>
          </span>
        </div>
      )}
      <div className={styles.tocTitle}>Contents</div>
      {entries.length === 0 && <p className={styles.tocEmpty}>No table of contents entries found. Add headings (Heading 1–3), then Update Table.</p>}
      {entries.map((e, i) => (
        <div
          key={i}
          className={styles.tocEntry}
          role="link"
          tabIndex={0}
          style={{ paddingLeft: (e.level - 1) * 24, fontWeight: e.level === 1 ? 600 : 400 }}
          onClick={() => go(e)}
          onKeyDown={(ev) => { if (ev.key === 'Enter') go(e); }}
        >
          <span className={styles.tocText}>{e.text}</span>
          <span className={styles.tocLeader} aria-hidden="true" />
          <span>{e.page}</span>
        </div>
      ))}
    </div>
  );
}
