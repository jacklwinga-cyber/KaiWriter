/**
 * Audience adaptation for an existing presentation (Story Studio stage 4), on this device.
 *
 * reviewForAudience runs the storytelling check against the slides as they are, for a chosen
 * audience and length: the opening and close, the key message, points per slide, terms to
 * explain and the time it takes. The changes below only rearrange or add notes from what is on
 * the slides; they never invent facts, figures, dates or people, and they leave locked slides
 * alone. Rewording a slide's text for an audience is the Assist tab's optional AI action.
 */
import type { Artboard, TextNode } from '../design/model';
import { metaOf, moveSlides, updateSlideMeta, type Presentation } from './model';
import { audienceById, checkStory, type AudienceProfile } from './story';
import { storyFromPresentation } from './storySync';
import { changedSlides, isLocked, type RefreshResult } from './refresh';
import { notesFromSlide, splitSlide } from './slideTools';

export interface AudienceFinding { slideId?: string; slideNumber?: number; message: string }
export interface AudienceReview { audience: AudienceProfile; slides: number; seconds: number; minutes: number; findings: AudienceFinding[] }

const isText = (n: { type: string }): n is TextNode => n.type === 'text';
const visible = (p: Presentation) => p.deck.artboards.filter((a) => !metaOf(p, a.id).hidden);

/** The storytelling check for these slides, for this audience and this many minutes. */
export function reviewForAudience(p: Presentation, audienceId: string, minutes: number): AudienceReview {
  const audience = audienceById(audienceId);
  const shown = visible(p);
  const base = storyFromPresentation({ ...p, deck: { ...p.deck, artboards: shown } });
  const story = { ...base, audience: audience.id, knowledge: audience.knows, minutes, keyMessage: p.story?.keyMessage ?? '', response: p.story?.response ?? '' };
  const number = new Map(p.deck.artboards.map((a, i) => [a.id, i + 1]));
  const findings: AudienceFinding[] = checkStory(story)
    // The storyboard's own key-message and time checks are replaced by the ones below, which know about these slides.
    .filter((f) => !/^There is no key message|^It does not say what the audience|sections take about/.test(f.message))
    .map((f) => {
      const slideId = f.cardId?.slice(1);
      return { ...(slideId ? { slideId, slideNumber: number.get(slideId) } : {}), message: f.message.replace(/\bsections?\b/g, (s) => (s === 'section' ? 'slide' : 'slides')) };
    });
  if (!story.keyMessage) findings.unshift({ message: 'No key message is set. Plan one in the Storyboard: the one thing these listeners should remember.' });
  const seconds = shown.length * audience.secondsPerSlide;
  const est = Math.round(seconds / 6) / 10;
  if (minutes && est > minutes * 1.15) findings.push({ message: `${shown.length} slides take about ${est} minutes for ${audience.label.toLowerCase()} (about ${audience.secondsPerSlide} seconds each), more than the ${minutes} you have. Hide or merge slides.` });
  else if (minutes >= 5 && est < minutes * 0.6) findings.push({ message: `${shown.length} slides take about ${est} minutes; you have ${minutes}. Leave time for questions, or add examples.` });
  const decision = decisionSlide(p);
  if (wantsDecisionFirst(audience) && decision && shown.indexOf(decision) > 1) {
    findings.push({ slideId: decision.id, slideNumber: number.get(decision.id), message: `${audience.label} expect the recommendation or decision near the start. “Put the decision first” moves this slide to just after the title.` });
  }
  return { audience, slides: shown.length, seconds, minutes, findings };
}

const wantsDecisionFirst = (a: AudienceProfile) => a.id === 'management' || a.id === 'investors';
const DECISION = /\b(recommend(ation)?s?|decision|we propose|proposal|the ask|what we need|summary|conclusion|next steps?)\b/i;
const titleOf = (p: Presentation, a: Artboard) => {
  const roles = metaOf(p, a.id).roles ?? {};
  return a.children.filter(isText).find((n) => roles[n.id] === 'title')?.text.trim() ?? '';
};
/** The slide carrying the recommendation, decision or summary, if there is one (not the title slide). */
function decisionSlide(p: Presentation): Artboard | null {
  const shown = visible(p).slice(1);
  return shown.find((a) => DECISION.test(titleOf(p, a)) && !/thank/i.test(titleOf(p, a))) ?? shown.find((a) => metaOf(p, a.id).layout === 'conclusion') ?? null;
}

const res = (before: Presentation, after: Presentation, skipped: number, did: string, none: string): RefreshResult => {
  const changed = changedSlides(before, after);
  const lock = skipped ? ` ${skipped} locked slide${skipped === 1 ? ' was' : 's were'} left unchanged.` : '';
  return { presentation: after, changed, skippedLocked: skipped, message: (changed.length ? `${did}.` : none) + lock };
};

/** Moves the recommendation or decision slide to just after the title, for listeners who want it first. */
export function decisionFirst(p: Presentation): RefreshResult {
  const d = decisionSlide(p);
  if (!d) return res(p, p, 0, '', 'No slide carries a recommendation, decision or summary to move.');
  if (isLocked(p, d.id)) return res(p, p, 1, '', 'The decision slide is locked, so it stays where it is.');
  const firstShown = visible(p)[0];
  const at = p.deck.artboards.filter((a) => a.id !== d.id).findIndex((a) => a.id === firstShown.id) + 1;
  const next = moveSlides(p, [d.id], at);
  return res(p, next, 0, `Moved “${titleOf(p, d) || d.name}” to just after the title`, 'The decision is already near the start.');
}

/** Splits unlocked slides whose lists have more points than this audience follows comfortably. */
export function splitForAudience(p: Presentation, audienceId: string): RefreshResult {
  const a = audienceById(audienceId);
  let next = p;
  let skipped = 0;
  for (const s of p.deck.artboards) {
    const roles = metaOf(p, s.id).roles ?? {};
    const longest = Math.max(0, ...s.children.filter(isText).filter((n) => roles[n.id] !== 'title' && !/-kpm-/.test(n.id)).map((n) => n.text.split('\n').filter((l) => l.trim()).length));
    if (longest <= a.maxPoints) continue;
    if (isLocked(p, s.id)) { skipped++; continue; }
    const r = splitSlide(next, s.id);
    if (r) next = r.presentation;
  }
  return res(p, next, skipped, `Split slides with more than ${a.maxPoints} points, for ${a.label.toLowerCase()}`, `No slide has more than ${a.maxPoints} points.`);
}

/** Speaker notes from each unlocked slide's own text, with the audience's advice and timing. Existing notes are never replaced. */
export function notesForAudience(p: Presentation, audienceId: string): RefreshResult {
  const a = audienceById(audienceId);
  let next = p;
  let skipped = 0;
  for (const s of p.deck.artboards) {
    if (metaOf(p, s.id).notes.trim()) continue;
    if (isLocked(p, s.id)) { skipped++; continue; }
    const base = notesFromSlide(p, s.id);
    if (!base) continue;
    next = updateSlideMeta(next, [s.id], { notes: `${base}\n\nFor ${a.label.toLowerCase()}: ${a.tip} Allow about ${a.secondsPerSlide} seconds.` });
  }
  return res(p, next, skipped, `Wrote speaker notes for ${a.label.toLowerCase()} from each slide’s own text`, 'Every slide already has speaker notes (they are never replaced).');
}
