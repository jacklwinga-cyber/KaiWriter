/**
 * The Comments tab: review comments on the current slide, or on the selected object, with
 * replies and resolve. Comments are saved with the presentation and travel with a .kaipresent
 * file; they are shown as plain text and never acted on.
 */
import { useState } from 'react';
import type { Artboard } from '../../lib/design/model';
import type { Presentation } from '../../lib/present/model';
import { addComment, CommentLimitError, deleteComment, deleteResolved, liveComments, replyToComment, setResolved } from '../../lib/present/comments';

const AUTHOR_KEY = 'kw-kp-comment-author';
const readAuthor = () => { try { return localStorage.getItem(AUTHOR_KEY) ?? ''; } catch { return ''; } };
const when = (t: number) => (t ? new Date(t).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }) : '');

export function CommentsPanel({ p, slide, selection, change, status, goTo, select }: {
  p: Presentation; slide: Artboard; selection: string[];
  change: (fn: (p: Presentation) => Presentation) => void;
  status: (s: string) => void;
  goTo: (id: string) => void;
  select: (ids: string[]) => void;
}) {
  const [author, setAuthor] = useState(readAuthor);
  const [text, setText] = useState('');
  const [replying, setReplying] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [scope, setScope] = useState<'slide' | 'all'>('slide');
  const [showResolved, setShowResolved] = useState(false);
  const all = liveComments(p);
  const number = new Map(p.deck.artboards.map((a, i) => [a.id, i + 1]));
  const shown = all.filter((c) => (scope === 'all' || c.slideId === slide.id) && (showResolved || !c.resolved));
  const object = selection.length === 1 ? slide.children.find((n) => n.id === selection[0]) : undefined;
  const objectName = (id: string) => slide.children.find((n) => n.id === id)?.name || 'an object';
  const resolvedCount = all.filter((c) => c.resolved).length;

  const saveAuthor = (v: string) => { setAuthor(v); try { localStorage.setItem(AUTHOR_KEY, v.slice(0, 60)); } catch { /* not saved */ } };
  const guard = (fn: () => void) => { try { fn(); } catch (e) { status(e instanceof CommentLimitError ? e.message : 'That did not work.'); } };
  const add = () => guard(() => {
    if (!text.trim()) return;
    change((pp) => addComment(pp, slide.id, text, author, object?.id));
    setText('');
    status(object ? `Added a comment on ${object.name || 'the selected object'}.` : `Added a comment on slide ${number.get(slide.id)}.`);
  });
  const sendReply = (id: string) => guard(() => {
    if (!reply.trim()) return;
    change((pp) => replyToComment(pp, id, reply, author));
    setReply(''); setReplying(null);
  });

  return (
    <section className="kw-kp-comments" aria-label="Comments">
      <label className="kw-kp-comments-author">Your name<input value={author} maxLength={60} placeholder="You" onChange={(e) => saveAuthor(e.target.value)} /></label>
      <label className="kw-kp-comments-new">
        <span>{object ? `Comment on ${object.name || 'the selected object'}` : `Comment on slide ${number.get(slide.id)}`}</span>
        <textarea value={text} maxLength={2000} rows={3} placeholder="Write a comment for whoever reviews this presentation"
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); } }}
          onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="button" className="kw-ds-primary" disabled={!text.trim()} onClick={add}>Add comment</button>
      <div className="kw-kp-row" role="group" aria-label="Which comments">
        <button type="button" aria-pressed={scope === 'slide'} onClick={() => setScope('slide')}>This slide</button>
        <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>All slides ({all.filter((c) => !c.resolved).length} open)</button>
        <label><input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} /> Show resolved</label>
      </div>
      {shown.length === 0 ? <p className="kw-ds-hint">{scope === 'slide' ? 'No open comments on this slide.' : 'No open comments.'}</p> : (
        <ul className="kw-kp-comment-list" aria-label="Comment threads">
          {shown.map((c) => (
            <li key={c.id} className={c.resolved ? 'is-resolved' : ''} aria-label={`Comment by ${c.author}${c.resolved ? ', resolved' : ''}`}>
              <div className="kw-kp-comment-head">
                <b>{c.author}</b> <span className="kw-ds-hint">{when(c.at)}</span>
                {scope === 'all' && <button type="button" className="kw-kp-link" onClick={() => goTo(c.slideId)}>Slide {number.get(c.slideId)}</button>}
                {c.objectId && (c.objectGone
                  ? <span className="kw-ds-hint"> (on an object since deleted)</span>
                  : c.slideId === slide.id && <button type="button" className="kw-kp-link" onClick={() => select([c.objectId!])}>on {objectName(c.objectId)}</button>)}
              </div>
              <p className="kw-kp-comment-text">{c.text}</p>
              {c.replies.map((r) => (
                <div key={r.id} className="kw-kp-comment-reply"><b>{r.author}</b> <span className="kw-ds-hint">{when(r.at)}</span><p className="kw-kp-comment-text">{r.text}</p></div>
              ))}
              {replying === c.id ? (
                <div>
                  <textarea aria-label={`Reply to ${c.author}`} value={reply} maxLength={2000} rows={2} onChange={(e) => setReply(e.target.value)} />
                  <div className="kw-kp-row">
                    <button type="button" disabled={!reply.trim()} onClick={() => sendReply(c.id)}>Reply</button>
                    <button type="button" onClick={() => { setReplying(null); setReply(''); }}>Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="kw-kp-row">
                  <button type="button" onClick={() => { setReplying(c.id); setReply(''); }}>Reply</button>
                  <button type="button" onClick={() => { change((pp) => setResolved(pp, c.id, !c.resolved)); status(c.resolved ? 'Reopened the comment.' : 'Resolved the comment. Show resolved to see it again.'); }}>{c.resolved ? 'Reopen' : 'Resolve'}</button>
                  <button type="button" onClick={() => { change((pp) => deleteComment(pp, c.id)); status('Deleted the comment. Ctrl+Z brings it back.'); }}>Delete</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {resolvedCount > 0 && <button type="button" onClick={() => { change(deleteResolved); status(`Deleted ${resolvedCount} resolved comment${resolvedCount === 1 ? '' : 's'}. Ctrl+Z brings them back.`); }}>Delete {resolvedCount} resolved</button>}
      <p className="kw-ds-hint">Comments are saved with this presentation and go with it when you export a KaiPresent file to send for review. They are not shown in the slideshow or in PowerPoint, PDF or picture exports.</p>
    </section>
  );
}
