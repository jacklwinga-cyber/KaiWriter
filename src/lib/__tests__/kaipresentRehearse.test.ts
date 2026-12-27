import { describe, expect, it } from 'vitest';
import { presentationFromOutline } from '../present/generate';
import { addSection, metaOf, normalizePresentation, SLIDE_SIZES, updateSlideMeta } from '../present/model';
import { validateOutline } from '../present/outline';
import { estimateSeconds, keepTimings, practicePlan, practiceQuestions, rehearsalReport, WORDS_PER_MINUTE } from '../present/rehearse';

const deck = () => presentationFromOutline(validateOutline({ title: 'Kitchen refit', slides: [
  { kind: 'title', title: 'Your new kitchen', message: 'For the Patel family' },
  { kind: 'content', title: 'What it costs', points: ['Units and worktops £8,400', 'Fitting by 14/03/2027'] },
  { kind: 'content', title: 'Risks', points: ['Delivery delay on worktops'] },
  { kind: 'conclusion', title: 'Our recommendation', points: ['Go ahead with the oak range'] },
] })!, SLIDE_SIZES[0]);

describe('Rehearsal, on this device', () => {
  it('estimates speaking time from the notes, or from the slide text when there are none', () => {
    let p = deck();
    const id = p.deck.artboards[1].id;
    p = updateSlideMeta(p, [id], { notes: Array.from({ length: WORDS_PER_MINUTE }, () => 'word').join(' ') });
    expect(estimateSeconds(p, id)).toBe(60);
    // Short notes are prompts, so the slide gets the audience's usual time.
    expect(estimateSeconds(p, p.deck.artboards[0].id)).toBe(75);
    expect(estimateSeconds({ ...p, story: { ...(p.story ?? {}), audience: 'investors' } as never }, p.deck.artboards[0].id)).toBe(60);
  });

  it('reports each slide, each section and the total against the time you have', () => {
    let p = deck();
    const [a, b, c, d] = p.deck.artboards.map((x) => x.id);
    p = addSection(p, c, 'Detail');
    const run = { at: 1, seconds: { [a]: 20, [b]: 200, [c]: 1, [d]: 40 } };
    const r = rehearsalReport(p, run, 3);
    expect(r.total).toBe(261);
    expect(r.sections.map((s) => [s.name, s.seconds])).toEqual([['', 220], ['Detail', 41]]);
    const all = r.findings.join('\n');
    expect(all).toMatch(/The run took 4:21, 1:21 over the 3 minutes you have/);
    expect(all).toMatch(/Slide 3 was passed in under 3 seconds/);
    expect(all).toMatch(/Slide 2, “What it costs”, took 3:20, much longer than the others/);
  });

  it('plans a practice at another length, and keeps times as automatic advance only when asked', () => {
    const p = deck();
    const plan = practicePlan(p, 5, null);
    const sum = Object.values(plan).reduce((n, s) => n + s, 0);
    expect(Math.abs(sum - 300)).toBeLessThanOrEqual(4);
    expect(metaOf(p, p.deck.artboards[1].id).advanceAfter).toBe(0);
    // A slide skipped in a run still gets its estimated share.
    const fromRun = practicePlan(p, 5, { at: 1, seconds: { [p.deck.artboards[0].id]: 1, [p.deck.artboards[1].id]: 150 } });
    expect(fromRun[p.deck.artboards[0].id]).toBeGreaterThan(30);
    const kept = keepTimings(p, plan);
    expect(metaOf(kept, p.deck.artboards[1].id).advanceAfter).toBe(plan[p.deck.artboards[1].id]);
  });

  it('suggests questions from what is on the slides, without inventing facts', () => {
    const qs = practiceQuestions(deck(), 'customers').map((q) => q.question);
    expect(qs).toContain('Where does £8,400 come from, and how up to date is it?');
    expect(qs).toContain('How sure are you of 14/03/2027? What could make it slip?');
    expect(qs.some((q) => /risk on “Risks”/.test(q))).toBe(true);
    expect(qs).toContain('What happens if we do not go ahead? What are the alternatives?');
    expect(qs.some((q) => /^Customers usually want/.test(q))).toBe(true);
  });

  it('a stored run survives saving and opening, keeping only real slides and sensible numbers', () => {
    const p = deck();
    const [a, b] = p.deck.artboards.map((x) => x.id);
    const back = normalizePresentation(JSON.parse(JSON.stringify({ ...p, rehearsal: { at: 5, seconds: { [a]: 12.4, [b]: -3, nope: 9 } } })))!;
    expect(back.rehearsal).toEqual({ at: 5, seconds: { [a]: 12 } });
    expect(normalizePresentation(JSON.parse(JSON.stringify({ ...p, rehearsal: { at: 'x' } })))!.rehearsal).toBeUndefined();
  });
});
