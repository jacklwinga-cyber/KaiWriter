/**
 * Review comments on slides and on objects within them (Story Studio stage 5, the part that
 * needs no server). Comments live inside the presentation, so they are saved on this device and
 * travel with an exported .kaipresent file to whoever it is sent to.
 *
 * A comment's text is shown as plain text and is never treated as an instruction: nothing here
 * sends comments anywhere, follows links in them, or acts on what they say.
 */
import type { DesignNode } from '../design/model';
import type { Presentation } from './model';

export interface CommentReply { id: string; author: string; text: string; at: number }
export interface SlideComment {
  id: string;
  slideId: string;
  /** The object on the slide the comment is about, if any. */
  objectId?: string;
  author: string;
  text: string;
  at: number;
  resolved?: boolean;
  replies: CommentReply[];
}

export const MAX_COMMENTS = 500;
export const MAX_REPLIES = 50;
export const MAX_COMMENT_TEXT = 2000;
const MAX_AUTHOR = 60;

const uid = () => `cm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
// Control characters (other than tab and line breaks) are dropped from names and comment text.
const isControl = (ch: string) => { const c = ch.charCodeAt(0); return (c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 127; };
const clean = (s: string, max: number) => Array.from(s).filter((ch) => !isControl(ch)).join('').trim().slice(0, max);
const authorOf = (s: string) => clean(s, MAX_AUTHOR) || 'You';

export class CommentLimitError extends Error {
  constructor(message = `A presentation can hold up to ${MAX_COMMENTS} comments. Delete resolved ones to add more.`) { super(message); }
}

const listOf = (p: Presentation): SlideComment[] => p.comments ?? [];
const withList = (p: Presentation, comments: SlideComment[]): Presentation => {
  const next: Presentation = { ...p };
  if (comments.length) next.comments = comments; else delete next.comments;
  return next;
};

/** Adds a comment to a slide, or to one object on it. Empty text adds nothing. */
export function addComment(p: Presentation, slideId: string, text: string, author: string, objectId?: string, now = Date.now()): Presentation {
  const body = clean(text, MAX_COMMENT_TEXT);
  if (!body || !p.deck.artboards.some((a) => a.id === slideId)) return p;
  if (listOf(p).length >= MAX_COMMENTS) throw new CommentLimitError();
  const c: SlideComment = { id: uid(), slideId, author: authorOf(author), text: body, at: now, replies: [], ...(objectId ? { objectId } : {}) };
  return withList(p, [...listOf(p), c]);
}

export function replyToComment(p: Presentation, id: string, text: string, author: string, now = Date.now()): Presentation {
  const body = clean(text, MAX_COMMENT_TEXT);
  if (!body) return p;
  return withList(p, listOf(p).map((c) => {
    if (c.id !== id) return c;
    if (c.replies.length >= MAX_REPLIES) throw new CommentLimitError(`A comment can have up to ${MAX_REPLIES} replies.`);
    return { ...c, resolved: false, replies: [...c.replies, { id: uid(), author: authorOf(author), text: body, at: now }] };
  }));
}

export function setResolved(p: Presentation, id: string, resolved: boolean): Presentation {
  return withList(p, listOf(p).map((c) => (c.id === id ? { ...c, resolved } : c)));
}

export function deleteComment(p: Presentation, id: string): Presentation {
  return withList(p, listOf(p).filter((c) => c.id !== id));
}

export function deleteResolved(p: Presentation): Presentation {
  return withList(p, listOf(p).filter((c) => !c.resolved));
}

const nodeIds = (nodes: DesignNode[], out = new Set<string>()): Set<string> => {
  for (const n of nodes) { out.add(n.id); if ('children' in n && Array.isArray(n.children)) nodeIds(n.children as DesignNode[], out); }
  return out;
};

/**
 * The comments that still belong to the presentation: those on slides that exist, oldest first.
 * A comment on an object that has since been deleted stays, on its slide.
 */
export function liveComments(p: Presentation): Array<SlideComment & { objectGone: boolean }> {
  const slides = new Map(p.deck.artboards.map((a) => [a.id, a]));
  return listOf(p).filter((c) => slides.has(c.slideId)).map((c) => ({ ...c, objectGone: !!c.objectId && !nodeIds(slides.get(c.slideId)!.children).has(c.objectId) }));
}

export function openCount(p: Presentation, slideId?: string): number {
  return liveComments(p).filter((c) => !c.resolved && (!slideId || c.slideId === slideId)).length;
}

/** Keeps only well-formed comments on slides that exist, for opening a saved or received file. */
export function normalizeComments(v: unknown, slideIds: Set<string>): SlideComment[] {
  if (!Array.isArray(v)) return [];
  const out: SlideComment[] = [];
  const seen = new Set<string>();
  const time = (t: unknown) => (typeof t === 'number' && Number.isFinite(t) && t > 0 && t < 1e14 ? t : 0);
  for (const raw of v.slice(0, MAX_COMMENTS)) {
    if (!raw || typeof raw !== 'object') continue;
    const c = raw as Record<string, unknown>;
    if (typeof c.id !== 'string' || seen.has(c.id) || typeof c.slideId !== 'string' || !slideIds.has(c.slideId) || typeof c.text !== 'string') continue;
    const text = clean(c.text, MAX_COMMENT_TEXT);
    if (!text) continue;
    seen.add(c.id);
    const replies = (Array.isArray(c.replies) ? c.replies : []).slice(0, MAX_REPLIES).flatMap((r): CommentReply[] => {
      if (!r || typeof r !== 'object') return [];
      const x = r as Record<string, unknown>;
      const t = typeof x.text === 'string' ? clean(x.text, MAX_COMMENT_TEXT) : '';
      return t && typeof x.id === 'string' ? [{ id: x.id.slice(0, 64), author: authorOf(typeof x.author === 'string' ? x.author : ''), text: t, at: time(x.at) }] : [];
    });
    out.push({
      id: c.id.slice(0, 64), slideId: c.slideId, author: authorOf(typeof c.author === 'string' ? c.author : ''), text, at: time(c.at), replies,
      ...(typeof c.objectId === 'string' && c.objectId ? { objectId: c.objectId.slice(0, 64) } : {}),
      ...(c.resolved === true ? { resolved: true } : {}),
    });
  }
  return out;
}
