/** A document's comments as threads, kept current across the margin and the Comments pane. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addComment, deleteComments, listComments, updateComment, type DocumentComment,
} from '../../../lib/commentStore';
import { buildThreads, type CommentThread } from '../../../lib/commentThreads';
import { notifyCommentsChanged, onCommentsChanged } from './commentCommands';

export interface CommentActions {
  post: (id: string, body: string, quote: string) => Promise<void>;
  reply: (thread: CommentThread, body: string) => Promise<void>;
  edit: (comment: DocumentComment, body: string) => Promise<void>;
  setResolved: (thread: CommentThread, resolved: boolean) => Promise<void>;
  /** A thread's first comment removes the whole thread; a reply removes just itself. */
  remove: (comment: DocumentComment, thread: CommentThread) => Promise<void>;
}

export function useCommentThreads(documentId: string, author: string, userId?: string | null) {
  const [comments, setComments] = useState<DocumentComment[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let live = true;
    const load = () => { void listComments(documentId).then((list) => { if (live) { setComments(list); setLoaded(true); } }); };
    load();
    const off = onCommentsChanged(documentId, load);
    return () => { live = false; off(); };
  }, [documentId]);

  const changed = useCallback(() => {
    notifyCommentsChanged(documentId);
    if (userId) void import('../../../lib/cloudSync').then((m) => m.syncCommentsToCloud(userId, documentId)).catch(console.error);
  }, [documentId, userId]);

  const actions: CommentActions = useMemo(() => ({
    post: async (id, body, quote) => { await addComment(documentId, author, body, undefined, { id, quote }); changed(); },
    reply: async (thread, body) => { await addComment(documentId, author, body, undefined, { parentId: thread.root.id }); changed(); },
    edit: async (comment, body) => { await updateComment({ ...comment, body: body.trim() }); changed(); },
    setResolved: async (thread, resolved) => { await updateComment({ ...thread.root, resolved }); changed(); },
    remove: async (comment, thread) => {
      const ids = comment.id === thread.root.id ? [thread.root.id, ...thread.replies.map((r) => r.id)] : [comment.id];
      await deleteComments(ids);
      notifyCommentsChanged(documentId);
      if (userId) void import('../../../lib/cloudSync').then((m) => m.deleteCloudComments(userId, ids)).catch(console.error);
    },
  }), [documentId, author, changed, userId]);

  const threads = useMemo(() => buildThreads(comments), [comments]);
  return { threads, loaded, actions };
}
