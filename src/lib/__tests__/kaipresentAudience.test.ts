import { describe, expect, it } from 'vitest';
import type { TextNode } from '../design/model';
import { decisionFirst, notesForAudience, reviewForAudience, splitForAudience } from '../present/adapt';
import { slideMessage } from '../present/aiPresent';
import { presentationFromOutline } from '../present/generate';
import { metaOf, SLIDE_SIZES, updateSlideMeta, type Presentation } from '../present/model';
import { validateOutline } from '../present/outline';
import { setLocked } from '../present/refresh';

const deck = () => presentationFromOutline(validateOutline({ title: 'Office move', slides: [
  { kind: 'title', title: 'Moving to the new office', message: 'Board meeting' },
  { kind: 'content', title: 'Why we need to move', points: ['Lease ends in June', 'Team has grown', 'Rent is rising', 'No meeting rooms', 'Poor parking'] },
  { kind: 'content', title: 'Options', points: ['Stay and refit', 'Move to Leeds Dock'] },
  { kind: 'content', title: 'Our recommendation', points: ['Move to Leeds Dock in May'] },
] })!, SLIDE_SIZES[0]);
const titles = (p: Presentation) => p.deck.artboards.map((a) => { const r = metaOf(p, a.id).roles ?? {}; return a.children.find((n): n is TextNode => n.type === 'text' && r[n.id] === 'title')?.text; });

describe('Audience adaptation, on this device', () => {
  it('checks the story for the audience and the time, without changing anything', () => {
    const p = deck();
    const before = JSON.stringify(p);
    const r = reviewForAudience(p, 'management', 10);
    expect(JSON.stringify(p)).toBe(before);
    expect(r.slides).toBe(4);
    expect(r.seconds).toBe(240);
    const all = r.findings.map((f) => f.message).join('\n');
    expect(all).toMatch(/recommendation or decision near the start/);
    expect(all).toMatch(/5 points; for management team keep to 3/);
    expect(all).toMatch(/No key message/);
    // For a general audience the decision order is not raised.
    expect(reviewForAudience(p, 'general', 10).findings.map((f) => f.message).join('\n')).not.toMatch(/decision near the start/);
  });

  it('puts the decision first, unless that slide is locked', () => {
    const p = deck();
    expect(titles(decisionFirst(p).presentation)).toEqual(['Moving to the new office', 'Our recommendation', 'Why we need to move', 'Options']);
    const locked = setLocked(p, [p.deck.artboards[3].id], true);
    const r = decisionFirst(locked);
    expect(r.changed).toEqual([]);
    expect(r.message).toMatch(/locked/);
  });

  it('splits only slides with too many points for the audience, keeping every point', () => {
    const p = deck();
    const r = splitForAudience(p, 'management');
    expect(r.presentation.deck.artboards).toHaveLength(5);
    const text = r.presentation.deck.artboards.flatMap((a) => a.children.filter((n): n is TextNode => n.type === 'text').map((n) => n.text)).join('\n');
    for (const point of ['Lease ends in June', 'Team has grown', 'Rent is rising', 'No meeting rooms', 'Poor parking']) expect(text).toContain(point);
    expect(splitForAudience(p, 'technical').changed).toEqual([]);
  });

  it('writes notes only where there are none, from the slide’s own text', () => {
    let p = deck();
    p = updateSlideMeta(p, [p.deck.artboards[2].id], { notes: 'My own notes.' });
    const r = notesForAudience(p, 'customers').presentation;
    expect(metaOf(r, p.deck.artboards[2].id).notes).toBe('My own notes.');
    const n = metaOf(r, p.deck.artboards[1].id).notes;
    expect(n).toMatch(/Lease ends in June/);
    expect(n).toMatch(/For customers: .*Allow about 75 seconds/);
  });

  it('the optional AI request names the audience and asks to keep every fact', () => {
    const m = slideMessage({ action: 'audience', title: 'Options', boxes: [{ id: 'b', role: 'body', text: 'Stay\nMove' }], notes: '', audience: 'Investors, who want the numbers' });
    expect(m).toMatch(/Keep every fact, figure, date and name exactly; add no new facts\. Audience: Investors, who want the numbers\./);
  });
});
