/**
 * The Comments pane: every thread in document order, then comments not tied
 * to any text (comments made before comments could be anchored, and threads
 * whose text was deleted). Clicking a thread selects its text.
 */
import { useEffect, useState } from 'react';
import { MessageSquare, MessageSquarePlus, X } from 'lucide-react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import styles from '../../layout/MainLayout.module.css';
import { useAuth } from '../../../contexts/useAuth';
import { orderThreads } from '../../../lib/commentThreads';
import { useCommentThreads, type CommentActions } from '../comments/useCommentThreads';
import { ThreadCard } from '../comments/ThreadCard';
import { FOCUS_COMMENT_COMMAND, NEW_COMMENT_COMMAND } from '../comments/commentCommands';
import { $commentAnchors, $removeCommentMarks } from '../comments/commentMarks';

interface CommentsSidebarPluginProps {
  documentId: string;
  onClose?: () => void;
  onCommentsChange?: () => void;
}

export function CommentsSidebarPlugin({ documentId, onClose, onCommentsChange }: CommentsSidebarPluginProps) {
  const [editor] = useLexicalComposerContext();
  const { user, isCloudAccount } = useAuth();
  const author = user?.displayName ?? 'Guest';
  const { threads, loaded, actions } = useCommentThreads(documentId, author, isCloudAccount ? user?.id : null);
  const [order, setOrder] = useState<string[]>(() => editor.getEditorState().read(() => [...$commentAnchors().keys()]));
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  useEffect(() => editor.registerUpdateListener(({ editorState }) => {
    const next = editorState.read(() => [...$commentAnchors().keys()]);
    setOrder((prev) => (prev.join() === next.join() ? prev : next));
  }), [editor]);
  useEffect(() => { onCommentsChange?.(); }, [threads, onCommentsChange]);

  const paneActions: CommentActions = {
    ...actions,
    remove: async (comment, thread) => {
      if (comment.id === thread.root.id) editor.update(() => $removeCommentMarks(thread.root.id));
      await actions.remove(comment, thread);
    },
  };
  const { anchored, unanchored } = orderThreads(threads, order);
  const openCount = threads.filter((t) => !t.root.resolved).length;
  const addDocumentComment = () => {
    if (!draft.trim()) return;
    void actions.post(crypto.randomUUID(), draft, '');
    setDraft('');
  };

  return (
    <div className={styles.navigationPane}>
      <div className={styles.paneHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <MessageSquare size={16} />
          <span>Comments {openCount > 0 ? `(${openCount})` : ''}</span>
        </div>
        {onClose && (
          <button type="button" className={styles.paneCloseBtn} onClick={onClose} aria-label="Close comments">
            <X size={16} />
          </button>
        )}
      </div>

      <div style={{ padding: '12px', borderBottom: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.dispatchCommand(NEW_COMMENT_COMMAND, undefined)}
          title="Comment on the selected text (Ctrl+Alt+M)"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px', borderRadius: '4px', border: 'none', background: 'var(--accent-primary)', color: 'white', cursor: 'pointer' }}>
          <MessageSquarePlus size={15} /> New comment on selection
        </button>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Or a comment on the whole document…"
          aria-label="Comment on the whole document"
          rows={2}
          style={{ width: '100%', resize: 'vertical', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '13px', boxSizing: 'border-box' }}
        />
        {draft.trim() && (
          <button type="button" onClick={addDocumentComment}
            style={{ padding: '6px', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', cursor: 'pointer' }}>
            Add document comment
          </button>
        )}
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
        {!loaded && <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Loading…</p>}
        {loaded && threads.length === 0 && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
            No comments yet. Select some text and choose New comment (Ctrl+Alt+M).
          </p>
        )}
        {anchored.map((t) => (
          <ThreadCard key={t.root.id} thread={t} actions={paneActions} active={active === t.root.id} showQuote
            onActivate={() => { setActive(t.root.id); editor.dispatchCommand(FOCUS_COMMENT_COMMAND, t.root.id); }} />
        ))}
        {unanchored.length > 0 && (
          <>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginTop: 6 }}>Not attached to text</div>
            {unanchored.map((t) => (
              <ThreadCard key={t.root.id} thread={t} actions={paneActions} active={active === t.root.id} showQuote
                onActivate={() => setActive(t.root.id)} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
