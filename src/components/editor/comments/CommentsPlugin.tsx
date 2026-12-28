/**
 * Comments on text, as in Word: New Comment (Ctrl+Alt+M) highlights the
 * selection and opens a card in the margin beside the page, level with the
 * text. Cards hold the thread (replies, resolve, reopen, delete). Putting the
 * cursor in commented text brings its card forward.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { typingDebounce } from '../typingOnly';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister, $findMatchingParent } from '@lexical/utils';
import { $isMarkNode } from '@lexical/mark';
import {
  $getSelection, $isRangeSelection, COMMAND_PRIORITY_EDITOR, COMMAND_PRIORITY_LOW, KEY_DOWN_COMMAND,
  SELECTION_CHANGE_COMMAND, type NodeKey,
} from 'lexical';
import { stackCards, type CommentThread } from '../../../lib/commentThreads';
import { FOCUS_COMMENT_COMMAND, NEW_COMMENT_COMMAND } from './commentCommands';
import { $anchorComment, $commentAnchors, $removeCommentMarks, $selectCommentText } from './commentMarks';
import { useCommentThreads, type CommentActions } from './useCommentThreads';
import { DraftCard, ThreadCard } from './ThreadCard';
import { useMarkupView } from '../review/markupView';
import styles from './comments.module.css';

export function CommentsPlugin({ documentId, author, userId }: { documentId: string; author: string; userId?: string | null }) {
  const [editor] = useLexicalComposerContext();
  const { threads, actions } = useCommentThreads(documentId, author, userId);
  const markup = useMarkupView();
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [anchors, setAnchors] = useState<Map<string, NodeKey[]>>(new Map());
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ id: string; quote: string } | null>(null);
  const cards = useRef(new Map<string, HTMLDivElement>());
  const state = useRef({ threads, anchors, active, draft });
  useLayoutEffect(() => { state.current = { threads, anchors, active, draft }; });
  const setCard = useCallback((id: string, el: HTMLDivElement | null) => { if (el) cards.current.set(id, el); else cards.current.delete(id); }, []);

  // The page the margin sits beside.
  useEffect(() => editor.registerRootListener((root) => setContainer(root?.parentElement?.parentElement ?? null)), [editor]);

  // Where threads are anchored, and the highlight on their text.
  const paint = useCallback(() => {
    const { threads: all, anchors: marks, active: current, draft: pending } = state.current;
    const byId = new Map(all.map((t) => [t.root.id, t]));
    const rank = { none: 0, open: 1, active: 2 } as const;
    // A mark with several threads shows the liveliest one.
    const looks = new Map<NodeKey, keyof typeof rank>();
    for (const [id, keys] of marks) {
      const t = byId.get(id);
      const look = pending?.id === id || (current === id && t) ? 'active' : t && !t.root.resolved ? 'open' : 'none';
      for (const key of keys) if (rank[look] >= rank[looks.get(key) ?? 'none']) looks.set(key, look);
    }
    for (const [key, look] of looks) {
      const el = editor.getElementByKey(key);
      if (el && el.dataset.comment !== look) el.dataset.comment = look;
    }
  }, [editor]);

  // Typing never adds or removes comment marks: the anchors are re-read once typing pauses.
  useEffect(() => {
   const [anchorsSoon, cancelAnchors] = typingDebounce(() => {
    const next = editor.getEditorState().read($commentAnchors);
    setAnchors((prev) => (JSON.stringify([...prev]) === JSON.stringify([...next]) ? prev : next));
    paint();
   });
   // Read them once now too: a document that opens with comments has had no update yet.
   const first = window.setTimeout(() => { const next = editor.getEditorState().read($commentAnchors); if (next.size) { setAnchors(next); paint(); } }, 0);
   return mergeRegister(
    () => window.clearTimeout(first),
    cancelAnchors,
    editor.registerUpdateListener(anchorsSoon),
    editor.registerCommand(NEW_COMMENT_COMMAND, () => {
      const id = crypto.randomUUID();
      const quote = $anchorComment(id);
      if (quote) {
        setDraft({ id, quote });
        setActive(id);
      }
      return true;
    }, COMMAND_PRIORITY_EDITOR),
    editor.registerCommand(FOCUS_COMMENT_COMMAND, (id) => {
      setActive(id);
      $selectCommentText(id);
      return true;
    }, COMMAND_PRIORITY_EDITOR),
    editor.registerCommand(KEY_DOWN_COMMAND, (e) => {
      // Ctrl+Alt+M (⌘+Option+M on Mac), as in Word.
      if (e.code === 'KeyM' && e.altKey && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
        e.preventDefault();
        editor.dispatchCommand(NEW_COMMENT_COMMAND, undefined);
        return true;
      }
      return false;
    }, COMMAND_PRIORITY_LOW),
    // The cursor in commented text brings its card forward.
    editor.registerCommand(SELECTION_CHANGE_COMMAND, () => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return false;
      const mark = $findMatchingParent(selection.anchor.getNode(), $isMarkNode);
      if ($isMarkNode(mark)) {
        const known = new Set(state.current.threads.map((t) => t.root.id));
        const id = mark.getIDs().find((x) => known.has(x));
        if (id) setActive(id);
      }
      return false;
    }, COMMAND_PRIORITY_LOW),
   );
  }, [editor, paint]);

  useEffect(() => { paint(); }, [threads, active, draft, paint]);

  // Delete a thread: its highlight goes too.
  const marginActions: CommentActions = {
    ...actions,
    remove: async (comment, thread) => {
      if (comment.id === thread.root.id) editor.update(() => $removeCommentMarks(thread.root.id));
      await actions.remove(comment, thread);
    },
  };

  const showMargin = markup !== 'none' && markup !== 'original';
  const anchored: CommentThread[] = threads.filter((t) => anchors.has(t.root.id)).sort((a, b) => [...anchors.keys()].indexOf(a.root.id) - [...anchors.keys()].indexOf(b.root.id));
  const hasCards = showMargin && (anchored.length > 0 || draft !== null);

  useEffect(() => {
    if (!container) return;
    container.toggleAttribute('data-comments', hasCards);
    return () => container.removeAttribute('data-comments');
  }, [container, hasCards]);

  // Cards level with their text, pushed down where they would overlap.
  const layout = useCallback(() => {
    if (!container) return;
    const box = container.getBoundingClientRect();
    const scale = container.offsetWidth ? box.width / container.offsetWidth : 1;
    const wanted: Array<{ id: string; top: number; height: number }> = [];
    for (const [id, el] of cards.current) {
      const key = state.current.anchors.get(id)?.[0];
      const mark = key ? editor.getElementByKey(key) : null;
      if (!mark) continue;
      wanted.push({ id, top: (mark.getBoundingClientRect().top - box.top) / scale, height: el.offsetHeight });
    }
    // The card being worked on sits exactly beside its text; the others make room.
    const focus = state.current.draft?.id ?? state.current.active;
    const tops = stackCards(wanted);
    const f = wanted.find((w) => w.id === focus);
    if (f && tops.get(f.id)! > f.top) {
      const shift = tops.get(f.id)! - f.top;
      for (const w of wanted) if (tops.get(w.id)! <= tops.get(f.id)!) tops.set(w.id, tops.get(w.id)! - shift);
      // Keep cards above from overlapping after the shift: restack upward.
      const above = wanted.filter((w) => tops.get(w.id)! < tops.get(f.id)!).sort((a, b) => tops.get(b.id)! - tops.get(a.id)!);
      let limit = f.top;
      for (const w of above) { const t = Math.min(tops.get(w.id)!, limit - 8 - w.height); tops.set(w.id, t); limit = t; }
    }
    for (const [id, el] of cards.current) {
      const t = tops.get(id);
      el.style.setProperty('top', `${t ?? 0}px`);
      el.style.setProperty('visibility', t === undefined ? 'hidden' : 'visible');
    }
  }, [container, editor]);

  useLayoutEffect(() => { layout(); });
  useEffect(() => {
    let frame = 0;
    const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(layout); };
    const off = editor.registerUpdateListener(later);
    window.addEventListener('resize', later);
    const observer = new ResizeObserver(later);
    if (container) observer.observe(container);
    for (const el of cards.current.values()) observer.observe(el);
    return () => { off(); window.removeEventListener('resize', later); observer.disconnect(); cancelAnimationFrame(frame); };
  });

  // Clicking elsewhere on the page puts cards back to rest.
  useEffect(() => {
    if (!container) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('mark') && !target.closest(`.${styles.margin}`) && !state.current.draft) setActive(null);
    };
    container.addEventListener('mousedown', onDown);
    return () => container.removeEventListener('mousedown', onDown);
  }, [container]);

  if (!container || !hasCards) return null;
  return createPortal(
    <div className={styles.margin} aria-label="Comments" role="complementary">
      {anchored.map((t) => (
        <div key={t.root.id} ref={(el) => setCard(t.root.id, el)} className={styles.marginCard}>
          <ThreadCard thread={t} actions={marginActions} active={active === t.root.id}
            onActivate={() => { if (active !== t.root.id) editor.dispatchCommand(FOCUS_COMMENT_COMMAND, t.root.id); }} />
        </div>
      ))}
      {draft && (
        <div key={draft.id} ref={(el) => setCard(draft.id, el)} className={styles.marginCard}>
          <DraftCard author={author}
            onPost={(body) => { void actions.post(draft.id, body, draft.quote); setDraft(null); }}
            onCancel={() => { editor.update(() => $removeCommentMarks(draft.id)); setDraft(null); setActive(null); }} />
        </div>
      )}
    </div>,
    container,
  );
}
