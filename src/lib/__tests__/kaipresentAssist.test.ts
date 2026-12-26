import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import type { TextNode } from '../design/model';
import { checkSlideReply, requestOutline, requestSlideHelp, slideMessage, type SlideRequest } from '../present/aiPresent';
import { blockedReason, MIN_GAP_MS, readUsage, setDailyLimit, unverifiedFigures, figures } from '../present/aiUsage';
import { presentationFromOutline } from '../present/generate';
import { SLIDE_SIZES, metaOf } from '../present/model';
import { validateOutline } from '../present/outline';
import { reviewPresentation } from '../present/review';
import { conclusionFromSlides, notesFromSlide, splitSlide, suggestLayout } from '../present/slideTools';

/** A stand-in for the Anthropic client: records what is sent and replies with fixed JSON. */
function fakeClient(reply: unknown) {
  const create = vi.fn(async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(reply) }] }));
  return { client: { beta: { messages: { create } } } as unknown as Anthropic, create };
}
const req: SlideRequest = { action: 'shorten', title: 'Scope of works', boxes: [{ id: 'b1', role: 'body', text: 'Strip out the old kitchen units and take them away\nFit new units' }], notes: '' };

beforeEach(() => { localStorage.clear(); vi.useRealTimers(); });

describe('AI usage controls', () => {
  it('counts requests against a daily limit and spaces them out', async () => {
    setDailyLimit(2);
    const { client, create } = fakeClient({ boxes: [{ id: 'b1', text: 'Remove old units\nFit new units' }], notes: '', summary: 'Shortened.' });
    const t0 = Date.now();
    vi.useFakeTimers({ now: t0, toFake: ['Date'] });
    await requestSlideHelp('anthropic', req, { client });
    expect(blockedReason()).toMatch(/Wait \d+ more second/);
    await expect(requestSlideHelp('anthropic', { ...req, title: 'Other' }, { client })).rejects.toThrow(/Wait/);
    vi.setSystemTime(t0 + MIN_GAP_MS + 1);
    await requestSlideHelp('anthropic', { ...req, title: 'Other' }, { client });
    vi.setSystemTime(t0 + 2 * MIN_GAP_MS + 2);
    expect(blockedReason()).toMatch(/limit of 2 AI requests/);
    expect(create).toHaveBeenCalledTimes(2);
    expect(readUsage().history.map((h) => h.outcome)).toEqual(['ok', 'ok']);
    setDailyLimit(0);
    expect(blockedReason()).toMatch(/turned off/);
  });

  it('reuses the reply to an identical request instead of sending it again', async () => {
    const { client, create } = fakeClient({ boxes: [{ id: 'b1', text: 'Short' }], notes: '', summary: '' });
    const one = await requestSlideHelp('anthropic', { ...req, title: 'Cache me' }, { client });
    const two = await requestSlideHelp('anthropic', { ...req, title: 'Cache me' }, { client });
    expect(create).toHaveBeenCalledTimes(1);
    expect([one.fromCache, two.fromCache]).toEqual([false, true]);
    expect(readUsage().used).toBe(1);
  });

  it('sends exactly the text shown to the person, and nothing else from the presentation', async () => {
    const { client, create } = fakeClient({ boxes: [{ id: 'b1', text: 'x' }], notes: '', summary: '' });
    await requestSlideHelp('anthropic', { ...req, title: 'Shown' }, { client });
    const sent = (create.mock.calls[0] as unknown as [{ messages: Array<{ content: string }> }])[0].messages[0].content;
    expect(sent).toBe(slideMessage({ ...req, title: 'Shown' }));
  });
});

describe('checking AI replies', () => {
  it('keeps only boxes that were sent, as plain text', () => {
    const r = checkSlideReply(JSON.stringify({ boxes: [{ id: 'b1', text: '<b>Fit</b> units' }, { id: 'zz', text: 'new box' }, { id: 'b1', text: 'dup' }], notes: 'Say <i>this</i>', summary: 's' }), req);
    expect(r.boxes).toEqual([{ id: 'b1', text: 'Fit units' }]);
    expect(r.notes).toBe('Say this');
    expect(() => checkSlideReply('not json', req)).toThrow(/couldn’t be read/);
    expect(() => checkSlideReply(JSON.stringify({ boxes: [{ id: 'zz', text: 'x' }], notes: '' }), req)).toThrow(/no usable/);
  });

  it('flags figures the AI added that were not in what was sent', () => {
    expect(figures('Costs £4,500 over 6 weeks, 20% less')).toEqual(['£4,500', '6', '20%']);
    expect(unverifiedFigures('About £4,500 and 12 days', 'The quote is £4,500')).toEqual(['12']);
  });

  it('turns an AI outline into slides whose invented figures the review asks to check', async () => {
    const { client } = fakeClient({ title: 'Loft conversion', subtitle: '', slides: [
      { kind: 'title', title: 'Loft conversion', message: '', points: [], points2: [], labels: [], table: [], notes: '' },
      { kind: 'content', title: 'Cost', message: '', points: ['Around £38,000 in total', 'Takes 8 weeks'], points2: [], labels: [], table: [], notes: '' },
    ] });
    const brief = 'A short presentation about a loft conversion that takes 8 weeks';
    const o = await requestOutline('anthropic', brief, 6, { client });
    const p = presentationFromOutline(o, SLIDE_SIZES[0], { checkAgainst: brief });
    expect(metaOf(p, p.deck.artboards[1].id).check).toEqual(['£38,000']);
    expect(reviewPresentation(p).filter((i) => i.kind === 'figure').map((i) => i.message)).toEqual([expect.stringContaining('£38,000')]);
  });
});

describe('offline slide helpers', () => {
  const deck = () => presentationFromOutline(validateOutline({ title: 'Kitchen', slides: [
    { kind: 'title', title: 'Kitchen refit', message: 'For Mrs Patel' },
    { kind: 'content', title: 'Scope', points: ['Strip out', 'New units', 'Worktops', 'Tiling', 'Lighting'] },
    { kind: 'content', title: 'Timeline', points: ['Week 1', 'Week 2', 'Week 3'] },
  ] })!, SLIDE_SIZES[0]);

  it('writes speaker notes from the slide’s own points', () => {
    const p = deck();
    const notes = notesFromSlide(p, p.deck.artboards[1].id);
    expect(notes).toContain('Introduce “Scope”.');
    expect(notes).toContain('5. Lighting');
  });

  it('splits a crowded slide into two, keeping the title', () => {
    const p = deck();
    const r = splitSlide(p, p.deck.artboards[1].id)!;
    const texts = (i: number) => r.presentation.deck.artboards[i].children.filter((n): n is TextNode => n.type === 'text').map((n) => n.text);
    expect(texts(1)).toContain('Strip out\nNew units\nWorktops');
    expect(texts(2)).toEqual(expect.arrayContaining(['Scope (continued)', 'Tiling\nLighting']));
    expect(r.presentation.deck.artboards).toHaveLength(4);
  });

  it('suggests a layout and builds a summary from the slide titles', () => {
    const p = deck();
    expect(suggestLayout(p, p.deck.artboards[2].id)?.layout).toBe('three-column');
    const c = conclusionFromSlides(p)!;
    const last = c.presentation.deck.artboards[c.presentation.deck.artboards.length - 1];
    expect(last.children.filter((n): n is TextNode => n.type === 'text').map((n) => n.text)).toEqual(expect.arrayContaining(['Summary', 'Scope\nTimeline']));
  });
});
