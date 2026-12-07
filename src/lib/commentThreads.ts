/** Comments grouped into threads (a first comment and its replies). */
import type { DocumentComment } from './commentStore';

export interface CommentThread {
  root: DocumentComment;
  replies: DocumentComment[];
}

/** Threads in the order their first comments were made; a reply whose thread is gone becomes a thread. */
export function buildThreads(comments: DocumentComment[]): CommentThread[] {
  const ids = new Set(comments.map((c) => c.id));
  const byTime = [...comments].sort((a, b) => a.createdAt - b.createdAt);
  const threads = new Map<string, CommentThread>();
  for (const c of byTime) if (!c.parentId || !ids.has(c.parentId)) threads.set(c.id, { root: c, replies: [] });
  for (const c of byTime) {
    if (!c.parentId || !ids.has(c.parentId)) continue;
    // Replies to replies (from Word) join the thread of their first comment.
    let root = comments.find((x) => x.id === c.parentId)!;
    const seen = new Set<string>();
    while (root.parentId && ids.has(root.parentId) && !seen.has(root.id)) { seen.add(root.id); root = comments.find((x) => x.id === root.parentId)!; }
    threads.get(root.id)?.replies.push(c);
  }
  return [...threads.values()];
}

/** Threads in document order (anchored ones by where their text is), then the rest. */
export function orderThreads(threads: CommentThread[], anchorOrder: string[]): { anchored: CommentThread[]; unanchored: CommentThread[] } {
  const rank = new Map(anchorOrder.map((id, i) => [id, i]));
  const anchored = threads.filter((t) => rank.has(t.root.id)).sort((a, b) => rank.get(a.root.id)! - rank.get(b.root.id)!);
  const unanchored = threads.filter((t) => !rank.has(t.root.id));
  return { anchored, unanchored };
}

/** Margin cards stacked so they don't overlap: each as near its text as it can be. */
export function stackCards(cards: Array<{ id: string; top: number; height: number }>, gap = 8): Map<string, number> {
  const out = new Map<string, number>();
  let bottom = -Infinity;
  for (const c of [...cards].sort((a, b) => a.top - b.top)) {
    const top = Math.max(c.top, bottom + gap);
    out.set(c.id, top);
    bottom = top + c.height;
  }
  return out;
}
