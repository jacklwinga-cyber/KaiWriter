import { describe, expect, it } from 'vitest';
import { addComment, deleteComment, deleteResolved, liveComments, MAX_COMMENTS, CommentLimitError, openCount, replyToComment, setResolved } from '../present/comments';
import { presentationFromOutline } from '../present/generate';
import { normalizePresentation, deleteSlides, SLIDE_SIZES } from '../present/model';
import { readNativeFile, writeNativeFile } from '../present/nativeFile';
import { validateOutline } from '../present/outline';

const deck = () => presentationFromOutline(validateOutline({ title: 'Office move', slides: [
  { kind: 'title', title: 'Moving office', message: 'Board' },
  { kind: 'content', title: 'Options', points: ['Stay', 'Move'] },
] })!, SLIDE_SIZES[0]);

describe('Review comments', () => {
  it('adds, replies, resolves and deletes comments on slides and objects', () => {
    let p = deck();
    const [a, b] = p.deck.artboards;
    const obj = b.children[0].id;
    p = addComment(p, a.id, '  Use our new logo here  ', 'Sam', undefined, 1000);
    p = addComment(p, b.id, 'Is “Move” the right word?', '', obj, 2000);
    expect(addComment(p, b.id, '   ', 'Sam')).toBe(p);
    const [c1, c2] = liveComments(p);
    expect(c1).toMatchObject({ slideId: a.id, author: 'Sam', text: 'Use our new logo here', at: 1000 });
    expect(c2).toMatchObject({ slideId: b.id, objectId: obj, author: 'You', objectGone: false });
    expect(openCount(p)).toBe(2);
    p = setResolved(p, c1.id, true);
    expect(openCount(p)).toBe(1);
    expect(openCount(p, a.id)).toBe(0);
    // A reply reopens a resolved comment.
    p = replyToComment(p, c1.id, 'Done, please check', 'Alex', 3000);
    expect(liveComments(p)[0]).toMatchObject({ resolved: false, replies: [{ author: 'Alex', text: 'Done, please check', at: 3000 }] });
    p = setResolved(p, c1.id, true);
    p = deleteResolved(p);
    expect(liveComments(p).map((c) => c.id)).toEqual([c2.id]);
    p = deleteComment(p, c2.id);
    expect(p.comments).toBeUndefined();
  });

  it('keeps a comment on its slide when its object is deleted, and drops comments with their slide', () => {
    let p = deck();
    const [a, b] = p.deck.artboards;
    p = addComment(p, b.id, 'Check this box', 'Sam', 'not-there');
    expect(liveComments(p)[0].objectGone).toBe(true);
    p = addComment(p, a.id, 'Title too long', 'Sam');
    p = deleteSlides(p, [b.id]);
    expect(liveComments(p).map((c) => c.text)).toEqual(['Title too long']);
    expect(normalizePresentation(JSON.parse(JSON.stringify(p)))!.comments!.map((c) => c.text)).toEqual(['Title too long']);
  });

  it('stops at the comment limit', () => {
    let p = deck();
    const a = p.deck.artboards[0].id;
    p = { ...p, comments: Array.from({ length: MAX_COMMENTS }, (_, i) => ({ id: `c${i}`, slideId: a, author: 'x', text: 't', at: 1, replies: [] })) };
    expect(() => addComment(p, a, 'one more', 'x')).toThrow(CommentLimitError);
  });

  it('opening a file keeps only well-formed comments, as plain text', () => {
    const p = deck();
    const a = p.deck.artboards[0].id;
    const raw = { ...p, comments: [
      { id: 'ok', slideId: a, author: 'Sam\u0007', text: 'Fine <b>text</b>', at: 5, replies: [{ id: 'r', author: '', text: 'Agreed', at: 6 }, { id: 'bad' }], resolved: true },
      { id: 'ok', slideId: a, author: 'Dup', text: 'Same id', at: 5, replies: [] },
      { id: 'gone', slideId: 'missing', author: 'x', text: 'Nope', at: 5, replies: [] },
      { id: 'empty', slideId: a, author: 'x', text: '   ', at: 5, replies: [] },
      'junk',
    ] };
    const back = normalizePresentation(JSON.parse(JSON.stringify(raw)))!;
    expect(back.comments).toEqual([{ id: 'ok', slideId: a, author: 'Sam', text: 'Fine <b>text</b>', at: 5, resolved: true, replies: [{ id: 'r', author: 'You', text: 'Agreed', at: 6 }] }]);
  });

  it('comments and the last rehearsal travel in a .kaipresent file, following the new slide and object ids', async () => {
    let p = deck();
    const [a, b] = p.deck.artboards;
    p = addComment(p, b.id, 'Check the wording', 'Sam', b.children[0].id);
    p = addComment(p, a.id, 'Nice title', 'Sam');
    p = { ...p, rehearsal: { at: 9, seconds: { [a.id]: 30, [b.id]: 45 } } };
    const back = (await readNativeFile(await writeNativeFile(p))).presentation;
    const [na, nb] = back.deck.artboards;
    expect(na.id).not.toBe(a.id);
    const cs = liveComments(back);
    expect(cs.map((c) => [c.slideId, c.text])).toEqual([[nb.id, 'Check the wording'], [na.id, 'Nice title']]);
    expect(cs[0].objectId).toBe(nb.children[0].id);
    expect(cs[0].objectGone).toBe(false);
    expect(back.rehearsal).toEqual({ at: 9, seconds: { [na.id]: 30, [nb.id]: 45 } });
  });
});
