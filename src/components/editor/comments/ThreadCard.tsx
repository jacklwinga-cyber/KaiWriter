/** One comment thread: the comment, its replies, Reply, Resolve/Reopen, Edit and Delete. */
import { useEffect, useRef, useState } from 'react';
import { Check, MessageSquareReply, MoreHorizontal, RotateCcw, Trash2 } from 'lucide-react';
import type { DocumentComment } from '../../../lib/commentStore';
import type { CommentThread } from '../../../lib/commentThreads';
import type { CommentActions } from './useCommentThreads';
import styles from './comments.module.css';
import { formatDate, formatDateTime, formatWordDate } from '../../../lib/dateFormat';

function when(t: number): string {
  const d = new Date(t);
  return d.toDateString() === new Date().toDateString() ? formatWordDate(d, 'HH:mm') : formatDate(d);
}

function Entry({ comment, thread, actions, isRoot }: { comment: DocumentComment; thread: CommentThread; actions: CommentActions; isRoot: boolean }) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className={isRoot ? styles.entry : `${styles.entry} ${styles.reply}`}>
      <div className={styles.entryHead}>
        <span className={styles.avatar} aria-hidden="true">{(comment.authorName || '?').slice(0, 1).toUpperCase()}</span>
        <strong>{comment.authorName}</strong>
        <span className={styles.time} title={formatDateTime(comment.createdAt)}>{when(comment.createdAt)}</span>
        <span style={{ position: 'relative', marginLeft: 'auto' }}>
          <button type="button" className={styles.iconBtn} aria-label="More comment actions" aria-expanded={menu} onClick={(e) => { e.stopPropagation(); setMenu(!menu); }}>
            <MoreHorizontal size={14} />
          </button>
          {menu && (
            <span className={styles.menu} role="menu" onMouseLeave={() => setMenu(false)}>
              <button type="button" role="menuitem" onClick={() => { setEditing(comment.body); setMenu(false); }}>Edit comment</button>
              <button type="button" role="menuitem" onClick={() => { setMenu(false); void actions.remove(comment, thread); }}>
                {isRoot ? 'Delete thread' : 'Delete reply'}
              </button>
            </span>
          )}
        </span>
      </div>
      {editing === null ? (
        <p className={styles.body}>{comment.body}</p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (editing.trim()) void actions.edit(comment, editing); setEditing(null); }}>
          <textarea className={styles.input} aria-label="Edit comment" value={editing} autoFocus onChange={(e) => setEditing(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setEditing(null); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
          <div className={styles.row}>
            <button type="button" className={styles.btn} onClick={() => setEditing(null)}>Cancel</button>
            <button type="submit" className={styles.primary} disabled={!editing.trim()}>Save</button>
          </div>
        </form>
      )}
    </div>
  );
}

export function ThreadCard({ thread, actions, active, onActivate, showQuote }: {
  thread: CommentThread;
  actions: CommentActions;
  active: boolean;
  onActivate?: () => void;
  /** Show the text the comment was made on (in the pane, or once that text is gone). */
  showQuote?: boolean;
}) {
  const [reply, setReply] = useState('');
  const { root, replies } = thread;
  const label = `Comment by ${root.authorName}${root.resolved ? ', resolved' : ''}`;
  if (root.resolved && !active) {
    return (
      <div className={`${styles.card} ${styles.resolved}`} role="article" aria-label={label} onClick={onActivate}>
        <div className={styles.entryHead}><Check size={13} /> <strong>{root.authorName}</strong><span className={styles.time}>Resolved</span></div>
        <p className={styles.body} style={{ WebkitLineClamp: 1 }}>{root.body}</p>
      </div>
    );
  }
  const sendReply = () => { if (reply.trim()) { void actions.reply(thread, reply); setReply(''); } };
  return (
    <div className={`${styles.card} ${active ? styles.active : ''} ${root.resolved ? styles.resolved : ''}`} role="article" aria-label={label}
      onClick={onActivate} onMouseDown={(e) => e.stopPropagation()}>
      {showQuote && root.quote && <blockquote className={styles.quote}>{root.quote}</blockquote>}
      <Entry comment={root} thread={thread} actions={actions} isRoot />
      {replies.map((r) => <Entry key={r.id} comment={r} thread={thread} actions={actions} isRoot={false} />)}
      {active && !root.resolved && (
        <div className={styles.replyBox}>
          <textarea className={styles.input} aria-label="Reply" placeholder="Reply" value={reply} rows={1}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendReply(); } }} />
          {reply.trim() && <button type="button" className={styles.primary} onClick={sendReply}><MessageSquareReply size={13} /> Reply</button>}
        </div>
      )}
      {active && (
        <div className={styles.row}>
          <button type="button" className={styles.btn} onClick={(e) => { e.stopPropagation(); void actions.setResolved(thread, !root.resolved); }}>
            {root.resolved ? <><RotateCcw size={13} /> Reopen</> : <><Check size={13} /> Resolve</>}
          </button>
          <button type="button" className={styles.btn} aria-label="Delete thread" title="Delete thread" onClick={(e) => { e.stopPropagation(); void actions.remove(root, thread); }}>
            <Trash2 size={13} />
          </button>
        </div>
      )}
    </div>
  );
}

/** A new comment being written. */
export function DraftCard({ author, onPost, onCancel }: { author: string; onPost: (body: string) => void; onCancel: () => void }) {
  const [body, setBody] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  // The editor takes focus back after Ctrl+Alt+M, so ask for it again once it has finished.
  useEffect(() => { const t = window.setTimeout(() => input.current?.focus(), 60); return () => window.clearTimeout(t); }, []);
  return (
    <div className={`${styles.card} ${styles.active}`} role="dialog" aria-label="New comment" onMouseDown={(e) => e.stopPropagation()}>
      <div className={styles.entryHead}>
        <span className={styles.avatar} aria-hidden="true">{author.slice(0, 1).toUpperCase()}</span><strong>{author}</strong>
      </div>
      <textarea ref={input} className={styles.input} aria-label="Comment" placeholder="Start a conversation" value={body} autoFocus rows={2}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && body.trim()) { e.preventDefault(); onPost(body); }
        }} />
      <div className={styles.row}>
        <button type="button" className={styles.btn} onClick={onCancel}>Cancel</button>
        <button type="button" className={styles.primary} disabled={!body.trim()} onClick={() => onPost(body)}>Post</button>
      </div>
    </div>
  );
}
