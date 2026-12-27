/**
 * Rehearsal (Story Studio module 14), entirely on this device.
 *
 * A rehearsal is the time spent on each slide during a practice run of the slideshow. This file
 * turns those times into a report (each slide, each section, the total, against the time you
 * have), estimates speaking time from the words on the slide and in the notes, plans a practice
 * at a different length, and suggests questions to prepare for. The suggested questions come
 * from fixed rules about what is on the slides; they are labelled as suggestions, never as
 * feedback from a real audience. Nothing here listens to a microphone.
 */
import { metaOf, updateSlideMeta, visibleSlides, type Presentation } from './model';
import { slideBody, slideTitle } from './exportPresentation';
import { audienceById } from './story';

/** A finished practice run: seconds spent on each slide shown. */
export type Rehearsal = NonNullable<Presentation['rehearsal']>;

/** Speaking pace used for estimates, in words per minute (a steady, clear presenting pace). */
export const WORDS_PER_MINUTE = 130;
const MIN_SLIDE_SECONDS = 15;
const MAX_SLIDE_SECONDS = 60 * 30;

const countWords = (s: string) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;

/** Notes at least this long are treated as a script to be spoken; shorter notes are prompts. */
const SCRIPT_WORDS = 40;

/**
 * About how long a slide takes to present: its notes at a steady pace when they are written out
 * as a script, otherwise the usual time per slide for the audience the talk is planned for.
 */
export function estimateSeconds(p: Presentation, slideId: string): number {
  const a = p.deck.artboards.find((x) => x.id === slideId);
  if (!a) return 0;
  const words = countWords(metaOf(p, slideId).notes);
  if (words >= SCRIPT_WORDS) return Math.max(MIN_SLIDE_SECONDS, Math.round((words / WORDS_PER_MINUTE) * 60));
  return audienceById(p.story?.audience ?? 'general').secondsPerSlide;
}

export interface SlideTime { slideId: string; number: number; title: string; seconds: number; estimate: number; section: string }
export interface SectionTime { name: string; seconds: number; slides: number }
export interface RehearsalReport {
  slides: SlideTime[];
  sections: SectionTime[];
  total: number;
  estimate: number;
  /** The minutes you have (0 when not set). */
  target: number;
  findings: string[];
}

const sectionOf = (p: Presentation) => {
  const starts = new Map(p.sections.map((s) => [s.startSlideId, s.name]));
  const out = new Map<string, string>();
  let current = '';
  for (const a of p.deck.artboards) { current = starts.get(a.id) ?? current; out.set(a.id, current); }
  return out;
};

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

/** The report for a practice run (or, with no run, for the estimates alone). */
export function rehearsalReport(p: Presentation, run: Rehearsal | null, targetMinutes: number): RehearsalReport {
  const shown = visibleSlides(p);
  const sec = sectionOf(p);
  const number = new Map(p.deck.artboards.map((a, i) => [a.id, i + 1]));
  const slides: SlideTime[] = shown.map((a) => ({
    slideId: a.id, number: number.get(a.id) ?? 0, title: slideTitle(p, a) || a.name,
    seconds: Math.round(run?.seconds[a.id] ?? 0), estimate: estimateSeconds(p, a.id), section: sec.get(a.id) ?? '',
  }));
  const sections: SectionTime[] = [];
  for (const s of slides) {
    const last = sections[sections.length - 1];
    if (last && last.name === s.section) { last.seconds += run ? s.seconds : s.estimate; last.slides++; }
    else sections.push({ name: s.section, seconds: run ? s.seconds : s.estimate, slides: 1 });
  }
  const total = slides.reduce((n, s) => n + s.seconds, 0);
  const estimate = slides.reduce((n, s) => n + s.estimate, 0);
  const target = Math.max(0, targetMinutes) * 60;
  const findings: string[] = [];
  const timed = run ? total : estimate;
  const what = run ? 'The run took' : 'Speaking every slide takes about';
  if (target) {
    if (timed > target * 1.1) findings.push(`${what} ${clock(timed)}, ${clock(timed - target)} over the ${targetMinutes} minutes you have. Shorten the slides marked as long, or hide some.`);
    else if (timed < target * 0.8) findings.push(`${what} ${clock(timed)}, ${clock(target - timed)} under your ${targetMinutes} minutes. Leave time for questions, or slow down.`);
    else findings.push(`${what} ${clock(timed)}, within your ${targetMinutes} minutes.`);
  }
  if (run) {
    const missed = slides.filter((s) => s.seconds < 3);
    if (missed.length) findings.push(`${missed.length === 1 ? `Slide ${missed[0].number} was` : `${missed.length} slides were`} passed in under 3 seconds. Practise ${missed.length === 1 ? 'it' : 'them'}, or hide ${missed.length === 1 ? 'it' : 'them'} if not needed.`);
    const avg = total / Math.max(1, slides.filter((s) => s.seconds >= 3).length);
    for (const s of slides) if (s.seconds > Math.max(90, avg * 2)) findings.push(`Slide ${s.number}, “${s.title}”, took ${clock(s.seconds)}, much longer than the others. Split it or trim what you say.`);
  }
  return { slides, sections, total, estimate, target: targetMinutes, findings };
}

/**
 * A plan for practising at a different length: seconds per slide, shared out by each slide's
 * estimate (or by a real run's times, when there is one), so the total matches the minutes chosen.
 */
export function practicePlan(p: Presentation, minutes: number, run: Rehearsal | null): Record<string, number> {
  const shown = visibleSlides(p);
  // A slide passed quickly in the run is planned from its estimate instead, so a skipped slide still gets time.
  const weight = (id: string) => { const r = run?.seconds[id] ?? 0; return r >= 3 ? r : estimateSeconds(p, id); };
  const sum = shown.reduce((n, a) => n + weight(a.id), 0) || 1;
  return Object.fromEntries(shown.map((a) => [a.id, Math.max(5, Math.round((weight(a.id) / sum) * minutes * 60))]));
}

/** Uses a run's (or a plan's) times as each slide's automatic advance, rounded to whole seconds. Undo reverses it. */
export function keepTimings(p: Presentation, seconds: Record<string, number>): Presentation {
  let next = p;
  for (const a of p.deck.artboards) {
    const s = seconds[a.id];
    if (s === undefined) continue;
    next = updateSlideMeta(next, [a.id], { advanceAfter: Math.min(MAX_SLIDE_SECONDS, Math.max(1, Math.round(s))) });
  }
  return next;
}

// ---- Questions to prepare for -----------------------------------------------------------------------

export interface PracticeQuestion { slideId?: string; slideNumber?: number; question: string }

const FIGURE = /(?:[£$€]\s?\d[\d,.]*\s?(?:k|m|bn)?|\b\d[\d,.]*\s?%|\b\d{1,3}(?:,\d{3})+\b|\b\d+(?:\.\d+)?\s?(?:k|m|bn)\b)/i;
const DATE = /\b(?:\d{1,2}\/\d{1,2}\/\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|q[1-4]\s+\d{4}|by\s+(?:the\s+end\s+of\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\b20\d{2}\b)/i;
const COST = /\b(cost|price|budget|fee|invest|spend|saving)/i;
const RISK = /\b(risk|issue|delay|problem|concern|challenge)/i;
const CHANGE = /\b(new|change|replace|move|switch|introduce|upgrade|launch)/i;
const DECIDE = /\b(recommend|propos|decision|option|ask|approve)/i;

/**
 * Questions an audience may ask, from what is on the slides and from the chosen audience.
 * These are suggestions to prepare for, not real audience feedback, and they invent no facts.
 */
export function practiceQuestions(p: Presentation, audienceId: string): PracticeQuestion[] {
  const out: PracticeQuestion[] = [];
  const seen = new Set<string>();
  const add = (q: PracticeQuestion) => { if (!seen.has(q.question)) { seen.add(q.question); out.push(q); } };
  const number = new Map(p.deck.artboards.map((a, i) => [a.id, i + 1]));
  for (const a of visibleSlides(p)) {
    const title = slideTitle(p, a) || a.name;
    const text = [title, ...slideBody(p, a)].join('\n');
    const at = { slideId: a.id, slideNumber: number.get(a.id) };
    const fig = text.match(FIGURE)?.[0];
    if (fig) add({ ...at, question: `Where does ${fig.trim()} come from, and how up to date is it?` });
    const date = text.match(DATE)?.[0];
    if (date) add({ ...at, question: `How sure are you of ${date.trim()}? What could make it slip?` });
    if (COST.test(text)) add({ ...at, question: `What exactly is included in the cost on “${title}”, and what is not?` });
    if (RISK.test(text)) add({ ...at, question: `What will you do if the risk on “${title}” happens?` });
    if (DECIDE.test(title)) add({ ...at, question: 'What happens if we do not go ahead? What are the alternatives?' });
    else if (CHANGE.test(title) && at.slideNumber !== 1) add({ ...at, question: `Who does “${title}” affect, and how will they be supported?` });
    if (out.length >= 12) break;
  }
  const a = audienceById(audienceId);
  add({ question: `${a.label} usually want ${a.expects.toLowerCase()}. Which slide answers each of those?` });
  add({ question: 'What is the one thing you want them to remember, and can you say it in a sentence?' });
  return out;
}
