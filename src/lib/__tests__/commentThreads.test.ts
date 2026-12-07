import { describe, expect, it } from 'vitest';
import { buildThreads, orderThreads, stackCards } from '../commentThreads';
import type { DocumentComment } from '../commentStore';

const c = (id: string, createdAt: number, parentId?: string): DocumentComment => ({ id, documentId: 'd', authorName: 'A', body: id, resolved: false, createdAt, ...(parentId ? { parentId } : {}) });

describe('comment threads', () => {
  it('groups replies under their first comment, in time order', () => {
    const threads = buildThreads([c('r2', 4, 'a'), c('a', 1), c('b', 2), c('r1', 3, 'a'), c('rr', 5, 'r1'), c('lost', 6, 'gone')]);
    expect(threads.map((t) => [t.root.id, t.replies.map((r) => r.id)])).toEqual([['a', ['r1', 'r2', 'rr']], ['b', []], ['lost', []]]);
  });

  it('orders anchored threads by document position; old comments stay unanchored', () => {
    const { anchored, unanchored } = orderThreads(buildThreads([c('a', 1), c('b', 2), c('old', 0)]), ['b', 'a']);
    expect(anchored.map((t) => t.root.id)).toEqual(['b', 'a']);
    expect(unanchored.map((t) => t.root.id)).toEqual(['old']);
  });

  it('stacks margin cards without overlap', () => {
    const tops = stackCards([{ id: 'x', top: 100, height: 80 }, { id: 'y', top: 120, height: 40 }, { id: 'z', top: 400, height: 10 }]);
    expect([...tops]).toEqual([['x', 100], ['y', 188], ['z', 400]]);
  });
});
