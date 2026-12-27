import { describe, expect, it } from 'vitest';
import { AUDIENCES, BLUEPRINTS, blankCard, checkStory, emptyAnswers, estimateMinutes, moveCard, newStory, normalizeStory, regenerateCard, storyOutline, type StoryAnswers } from '../present/story';
import { presentationFromStory, slideFingerprint, storyFromPresentation, syncStory } from '../present/storySync';
import { normalizePresentation, SLIDE_SIZES } from '../present/model';
import { slideTitle } from '../present/exportPresentation';
import type { TextNode } from '../design/model';

const answers = (o: Partial<StoryAnswers> = {}): StoryAnswers => ({
  ...emptyAnswers(), blueprint: 'customer-pitch', audience: 'customers', subject: 'A new kitchen for the Patel family',
  keyMessage: 'A kitchen that fits how your family cooks', response: 'Approve the design by Friday', minutes: 12,
  evidence: ['Fitted 40 kitchens in Leeds since 2021', '4.9 stars from 62 reviews'], ...o,
});
const texts = (p: ReturnType<typeof presentationFromStory>, i: number) => p.deck.artboards[i].children.filter((n) => n.type === 'text').map((n) => (n as TextNode).text).join('\n');

describe('Story Studio storyboard', () => {
  it('has the audiences and blueprints the brief asks for, each opening and closing properly', () => {
    expect(AUDIENCES.map((a) => a.id)).toEqual(['customers', 'investors', 'employees', 'management', 'stakeholders', 'students', 'technical', 'partners', 'general']);
    for (const id of ['customer-pitch', 'project-plan', 'investor-pitch', 'team-strategy', 'client-proposal', 'construction', 'business-report', 'product-demo', 'education', 'research', 'marketing', 'training', 'financial-review', 'progress-update']) expect(BLUEPRINTS.some((b) => b.id === id)).toBe(true);
    for (const b of BLUEPRINTS) { expect(b.sections[0].kind).toBe('title'); expect(b.sections.at(-1)!.kind).toBe('conclusion'); }
  });
  it('builds cards from the blueprint, using only the person’s own answers and placeholders', () => {
    const s = newStory(answers());
    expect(s.cards.map((c) => c.role)).toEqual(['opening', 'needs', 'challenges', 'solution', 'benefits', 'evidence', 'price', 'timeline', 'close']);
    expect(s.cards[0]).toMatchObject({ title: 'A new kitchen for the Patel family', message: 'A kitchen that fits how your family cooks' });
    expect(s.cards.at(-1)!.message).toBe('Approve the design by Friday');
    expect(s.cards.find((c) => c.role === 'evidence')!.evidence).toEqual(['Fitted 40 kitchens in Leeds since 2021', '4.9 stars from 62 reviews']);
    // No figure appears that the person did not give.
    const all = JSON.stringify(s.cards, (k, v) => (k === 'id' ? undefined : v));
    for (const n of all.match(/\d[\d,.]*/g) ?? []) expect(['40', '2021', '4.9', '62']).toContain(n);
  });
  it('adapts to the audience: fewer points for investors, explain terms for students, detail for experts', () => {
    const inv = newStory(answers({ blueprint: 'story', audience: 'investors' }));
    expect(Math.max(...inv.cards.map((c) => c.points.length))).toBeLessThanOrEqual(3);
    expect(newStory(answers({ blueprint: 'education', audience: 'students', knowledge: 'new' })).cards[2].notes).toMatch(/Explain any term/);
    expect(newStory(answers({ blueprint: 'research', audience: 'technical', knowledge: 'expert' })).cards[2].notes).toMatch(/skip the basics/);
    expect(estimateMinutes(newStory(answers({ blueprint: 'education', audience: 'students' })))).toBeGreaterThan(estimateMinutes(newStory(answers({ blueprint: 'education', audience: 'investors' }))));
  });
  it('the story check finds what is missing, by rule', () => {
    const bare = newStory(answers({ keyMessage: '', response: '', evidence: [], subject: '' }));
    const found = checkStory(bare).map((f) => f.message).join('\n');
    expect(found).toMatch(/no key message/);
    expect(found).toMatch(/should do afterwards/);
    expect(found).toMatch(/opening has no real title/);
    expect(found).toMatch(/no evidence yet/);
    expect(found).toMatch(/needs your real figures/);
    expect(found).toMatch(/placeholders/);
    let s = newStory(answers());
    s = moveCard(s, s.cards.length - 1, 2);
    expect(checkStory(s).some((f) => /ends on/.test(f.message))).toBe(true);
    s = { ...s, cards: [...s.cards, { ...blankCard('content', 'Our KPIs'), points: ['Lower TCO'] }] };
    expect(checkStory(s).some((f) => /uses TCO, KPI/.test(f.message) || /uses KPI, TCO/.test(f.message))).toBe(true);
    const long = newStory(answers({ blueprint: 'project-plan', minutes: 3 }));
    expect(checkStory(long).some((f) => /more than the 3 you have/.test(f.message))).toBe(true);
  });
  it('starts one section again without touching the others or its slide link', () => {
    const s = newStory(answers());
    const edited = { ...s, cards: s.cards.map((c, i) => (i === 1 || i === 2 ? { ...c, points: ['Mine'], link: { slideId: 'x', made: 'y' } } : c)) };
    const r = regenerateCard(edited, edited.cards[1].id);
    expect(r.cards[1].points).toEqual(['[Their goal]', '[What matters most to them]']);
    expect(r.cards[1].link).toEqual({ slideId: 'x', made: 'y' });
    expect(r.cards[2].points).toEqual(['Mine']);
  });
  it('turns into an outline with notes from the message, evidence and visual idea', () => {
    const o = storyOutline(newStory(answers()));
    expect(o.slides).toHaveLength(9);
    const ev = o.slides[5];
    expect(ev.kind).toBe('quote');
    expect(ev.notes).toMatch(/Evidence: Fitted 40 kitchens/);
    expect(o.slides[6].table[1]).toEqual(['[Item]', '[Your figure]']);
  });
});

describe('Storyboard and slides stay linked without overwriting edits', () => {
  const size = SLIDE_SIZES[0];
  it('makes linked slides and saves the storyboard with the presentation', () => {
    const p = presentationFromStory(newStory(answers()), size);
    expect(p.deck.artboards).toHaveLength(9);
    expect(p.story!.cards.every((c, i) => c.link?.slideId === p.deck.artboards[i].id)).toBe(true);
    const back = normalizePresentation(JSON.parse(JSON.stringify(p)))!;
    expect(back.story!.cards[0].link).toEqual(p.story!.cards[0].link);
    expect(texts(p, 0)).toContain('A kitchen that fits how your family cooks');
  });
  it('updates untouched slides, keeps edited ones, adds new cards and leaves extra slides alone', () => {
    let p = presentationFromStory(newStory(answers()), size);
    // The person edits slide 2 by hand and adds a slide of their own after slide 4.
    const a1 = p.deck.artboards[1];
    p = { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((a) => (a.id === a1.id ? { ...a, children: a.children.map((n) => (n.type === 'text' && (n as TextNode).text.includes('[Their goal]') ? { ...n, text: 'They want a big island' } : n)) } : a)) } };
    const extra = { ...p.deck.artboards[3], id: 'mine', name: 'My own slide' };
    p = { ...p, deck: { ...p.deck, artboards: [...p.deck.artboards.slice(0, 4), extra, ...p.deck.artboards.slice(4)] }, slides: { ...p.slides, mine: p.slides[p.deck.artboards[3].id] } };
    // Then changes the storyboard: new text on cards 2 and 3, a new card, and swaps two cards.
    let story = p.story!;
    story = { ...story, cards: story.cards.map((c, i) => (i === 1 ? { ...c, points: ['Changed in the storyboard'] } : i === 2 ? { ...c, points: ['Planning permission is slow'] } : c)) };
    story = { ...story, cards: [...story.cards.slice(0, -1), { ...blankCard('content', 'Aftercare'), points: ['Two-year guarantee'] }, story.cards.at(-1)!] };
    story = moveCard(story, 3, 4);
    const r = syncStory(p, story);
    expect(r.report.kept).toEqual(['What you need']);
    expect(r.report.updated).toContain('Where things stand today');
    expect(r.report.added).toEqual(['Aftercare']);
    expect(r.report.notInStory).toEqual(['How we would help']);
    const q = r.presentation;
    expect(texts(q, 1)).toContain('They want a big island');
    expect(texts(q, 1)).not.toContain('Changed in the storyboard');
    expect(texts(q, 2)).toContain('Planning permission is slow');
    // The storyboard's order: benefits now comes before the solution; the person's own slide stays after the slide it followed.
    const titles = q.deck.artboards.map((a) => slideTitle(q, a));
    expect(titles.slice(0, 6)).toEqual(['A new kitchen for the Patel family', 'What you need', 'Where things stand today', 'What you gain', 'How we would help', 'How we would help']);
    expect(q.deck.artboards[5].id).toBe('mine');
    expect(titles.slice(-2)).toEqual(['Aftercare', 'Next steps']);
    // Running it again changes nothing, and the edited slide stays protected.
    const again = syncStory(q, r.story);
    expect(again.report.updated).toEqual([]);
    expect(again.report.kept).toEqual(['What you need']);
    expect(again.presentation.deck.artboards.map((a) => a.id)).toEqual(q.deck.artboards.map((a) => a.id));
  });
  it('plans the story of an existing deck without changing it', () => {
    const p = presentationFromStory(newStory(answers()), size);
    const s = storyFromPresentation({ ...p, story: undefined });
    expect(s.cards).toHaveLength(9);
    expect(s.cards[1].title).toBe('What you need');
    expect(s.cards[1].points).toContain('[Their goal]');
    expect(s.cards.every((c, i) => c.link?.made === slideFingerprint(p, p.deck.artboards[i]))).toBe(true);
    expect(syncStory(p, s).report.updated.length).toBeLessThanOrEqual(9);
  });
  it('rejects junk in a saved storyboard', () => {
    expect(normalizeStory({ cards: 'x' })).toBeNull();
    const s = normalizeStory({ blueprint: 'nope', audience: 'aliens', minutes: 9999, cards: [{ kind: 'weird', title: '<b>Hi</b>', points: ['a', 5, null] }] })!;
    expect(s).toMatchObject({ blueprint: 'story', audience: 'general', minutes: 240 });
    expect(s.cards[0]).toMatchObject({ kind: 'content', title: 'Hi', points: ['a', '5'] });
  });
});
