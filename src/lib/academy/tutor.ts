/**
 * KaiAcademy 2.0, Milestone 6 (Module 7): the Kai tutor.
 *
 * Every answer starts on this device, from KaiAcademy's own checked content: guides, help
 * answers, proofreading rule explanations, guided tutorials, keyboard shortcuts and the feature
 * registry. That answer is complete on its own and needs no AI service.
 *
 * An AI service is optional and off by default. When the person turns it on, adds their own
 * key and ticks the box for one request, the question goes with the matching KaiAcademy
 * content, through the shared Kai AI usage controls. The reply is checked: it can only point
 * at guides and tutorials that exist, and a planned feature it mentions is flagged. Nothing
 * in a document or design is sent unless the person puts it in the box themselves.
 */
import { getStorageOwner } from '../idb';
import { searchAcademy, type SearchResult } from './academySearch';
import { COURSES, LESSONS, lessonById, type Lesson } from './courses';
import { FEATURES, featureById } from './featureRegistry';
import { answerById, explainFinding, RULE_FAMILIES } from './help';
import { TUTORIALS, tutorialById, tutorialsForLesson } from './tutorials';
import { PATHS } from './paths';
import { RewriteError } from '../aiRewrite';
import { requestStructured, type AiProvider, type RequestOptions } from '../brand/aiStructured';
import { guarded } from '../kaiAI/usage';
import type { Design, DesignNode } from '../design/model';

// ── Modes, goals and settings ───────────────────────────────────────────
export type TutorMode = 'personal' | 'writing' | 'creative' | 'presentation' | 'workflow' | 'troubleshoot';
export const TUTOR_MODES: { id: TutorMode; label: string; about: string; courses: string[] }[] = [
  { id: 'personal', label: 'Personal tutor', about: 'Explains how KaiWriter’s tools work.', courses: [] },
  { id: 'writing', label: 'Writing coach', about: 'Grammar, vocabulary and clearer writing.', courses: ['proofreading', 'review'] },
  { id: 'creative', label: 'Creative coach', about: 'Composition, colour, typography and originality in KaiStudio.', courses: ['kaistudio', 'logo-studio', 'brand-kit'] },
  { id: 'presentation', label: 'Presentation coach', about: 'Storytelling, slide order and speaking to an audience.', courses: ['kaipresent', 'present-advanced', 'storytelling', 'refresh'] },
  { id: 'workflow', label: 'Business workflow coach', about: 'Proposals, reports and organising customer documents.', courses: ['business-workflows', 'documents', 'tables', 'files', 'kaihub'] },
  { id: 'troubleshoot', label: 'Troubleshooting', about: 'Why an export failed, a control is missing or something behaves unexpectedly.', courses: ['files', 'backup-recovery', 'getting-started'] },
];

export type TutorGoal = 'writing' | 'design' | 'presentations' | 'business' | 'pdf' | 'ai' | 'grammar';
export const TUTOR_GOALS: { id: TutorGoal; label: string; paths: string[]; courses: string[] }[] = [
  { id: 'writing', label: 'Improve professional writing', paths: ['path-writing', 'path-business'], courses: ['documents', 'proofreading'] },
  { id: 'design', label: 'Learn graphic design', paths: ['path-creative'], courses: ['kaistudio', 'logo-studio'] },
  { id: 'presentations', label: 'Create presentations', paths: ['path-presentation'], courses: ['kaipresent', 'storytelling'] },
  { id: 'business', label: 'Run a small business', paths: ['path-business', 'path-privacy'], courses: ['business-workflows', 'kaihub'] },
  { id: 'pdf', label: 'Master PDF tools', paths: [], courses: ['reading'] },
  { id: 'ai', label: 'Learn AI productivity', paths: ['path-ai'], courses: ['offline-privacy'] },
  { id: 'grammar', label: 'Improve grammar and vocabulary', paths: ['path-writing'], courses: ['proofreading'] },
];

export type TutorLevel = 'beginner' | 'confident';
export interface TutorTurn { at: number; mode: TutorMode; question: string; answer: string; source: 'kaiacademy' | 'ai'; provider?: string }
export interface TutorSettings {
  /** The optional AI part. Off until the person turns it on. */
  aiEnabled: boolean;
  /** Only ever answer from KaiAcademy on this device (on by default). */
  localOnly: boolean;
  /** Keep questions and answers in a history on this device. */
  keepHistory: boolean;
  level: TutorLevel;
  goals: TutorGoal[];
  history: TutorTurn[];
}
export const TUTOR_HISTORY_LIMIT = 30;
export const DEFAULT_TUTOR: TutorSettings = { aiEnabled: false, localOnly: true, keepHistory: true, level: 'beginner', goals: [], history: [] };
const tutorKey = (scope: string) => `kaiwriter-academy-tutor:${scope}`;
const MODES = new Set(TUTOR_MODES.map((m) => m.id));
const GOALS = new Set(TUTOR_GOALS.map((g) => g.id));

export function cleanTutor(v: unknown): TutorSettings {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v as Partial<Record<keyof TutorSettings, unknown>> : {};
  const history = Array.isArray(o.history)
    ? o.history.filter((t): t is TutorTurn => !!t && typeof t === 'object' && typeof (t as TutorTurn).at === 'number' && typeof (t as TutorTurn).question === 'string' && typeof (t as TutorTurn).answer === 'string' && MODES.has((t as TutorTurn).mode))
      .map((t) => ({ at: t.at, mode: t.mode, question: t.question.slice(0, 2000), answer: t.answer.slice(0, 6000), source: t.source === 'ai' ? 'ai' as const : 'kaiacademy' as const, ...(typeof t.provider === 'string' ? { provider: t.provider.slice(0, 40) } : {}) }))
      .sort((a, b) => b.at - a.at).slice(0, TUTOR_HISTORY_LIMIT)
    : [];
  return {
    aiEnabled: o.aiEnabled === true,
    localOnly: o.localOnly !== false,
    keepHistory: o.keepHistory !== false,
    level: o.level === 'confident' ? 'confident' : 'beginner',
    goals: Array.isArray(o.goals) ? [...new Set(o.goals.filter((g): g is TutorGoal => GOALS.has(g as TutorGoal)))] : [],
    history,
  };
}
export function readTutor(scope = getStorageOwner()): TutorSettings {
  try { return cleanTutor(JSON.parse(localStorage.getItem(tutorKey(scope)) || '{}')); } catch { return cleanTutor({}); }
}
function writeTutor(t: TutorSettings, scope = getStorageOwner()): TutorSettings {
  try { localStorage.setItem(tutorKey(scope), JSON.stringify(t)); } catch { /* storage blocked: settings last for this visit */ }
  return t;
}
export function saveTutor(patch: Partial<Omit<TutorSettings, 'history'>>): TutorSettings {
  const t = readTutor();
  const next = cleanTutor({ ...t, ...patch });
  // Turning history off deletes what was kept.
  if (!next.keepHistory) next.history = [];
  return writeTutor(next);
}
export function recordTurn(turn: Omit<TutorTurn, 'at'>, at = Date.now()): TutorSettings {
  const t = readTutor();
  if (!t.keepHistory) return t;
  return writeTutor(cleanTutor({ ...t, history: [{ ...turn, at }, ...t.history] }));
}
export function deleteConversation(): TutorSettings { return writeTutor({ ...readTutor(), history: [] }); }

/** Learning paths for the goals the person chose themselves. Nothing is guessed about them. */
export function pathsForGoals(goals: TutorGoal[]): string[] {
  return [...new Set(goals.flatMap((g) => TUTOR_GOALS.find((x) => x.id === g)?.paths ?? []))].filter((id) => PATHS.some((p) => p.id === id));
}

// ── The answer from KaiAcademy, on this device ────────────────────────────
export interface TutorSource { kind: SearchResult['kind']; id: string; title: string }
export interface TutorAnswer {
  /** Plain sentences; steps are separate. */
  answer: string[];
  steps: string[];
  lessons: string[];
  tutorial: string | null;
  /** True when KaiAcademy has nothing that clearly answers the question. */
  uncertain: boolean;
  sources: TutorSource[];
  /** Planned features the question is about: not in KaiWriter yet. */
  notAvailable: string[];
  source: 'kaiacademy' | 'ai';
  warnings: string[];
}

const courseOf = (r: SearchResult): string | undefined => r.kind === 'lesson' ? lessonById(r.id)?.courseId : r.kind === 'tutorial' ? lessonById(tutorialById(r.id)?.lessonId ?? '')?.courseId : undefined;

/** Searches KaiAcademy for the question, giving the chosen mode's courses a small lift. */
export function retrieve(question: string, mode: TutorMode, limit = 6): SearchResult[] {
  const courses = new Set(TUTOR_MODES.find((m) => m.id === mode)?.courses ?? []);
  return searchAcademy(question, 20)
    .map((r) => ({ ...r, score: r.score * (courses.size && courses.has(courseOf(r) ?? '') ? 1.25 : 1) }))
    .sort((a, b) => b.score - a.score).slice(0, limit);
}

function lessonText(l: Lesson, level: TutorLevel): { answer: string[]; steps: string[] } {
  const steps = l.steps.map((s) => s.text);
  return { answer: level === 'beginner' ? [l.objective, l.explanation].filter(Boolean) : [l.objective], steps };
}

export function localAnswer(question: string, mode: TutorMode, level: TutorLevel = 'beginner'): TutorAnswer {
  const results = retrieve(question, mode);
  const sources = results.map((r) => ({ kind: r.kind, id: r.id, title: r.title }));
  const q = question.toLowerCase();
  const notAvailable = FEATURES.filter((f) => f.status === 'planned' && f.name.toLowerCase().split(/\W+/).filter((w) => w.length > 4).some((w) => q.includes(w)) && results.every((r) => !(r.kind === 'feature' && r.id !== f.id))).map((f) => f.name);
  const plannedHit = results.find((r) => r.kind === 'feature' && featureById(r.id)?.status === 'planned');
  if (plannedHit && !notAvailable.includes(plannedHit.title)) notAvailable.push(featureById(plannedHit.id)!.name);
  const lessons = [...new Set(results.flatMap((r) => r.kind === 'lesson' ? [r.id] : r.kind === 'tutorial' ? [tutorialById(r.id)?.lessonId ?? ''] : r.kind === 'feature' ? LESSONS.filter((l) => l.featureIds.includes(r.id)).map((l) => l.id) : []).filter((id) => lessonById(id)))].slice(0, 4);
  const top = results[0];
  let answer: string[] = []; let steps: string[] = [];
  if (top?.kind === 'answer') { const a = answerById(top.id)!; answer = [a.question + ':']; steps = a.answer; }
  else if (top?.kind === 'lesson') ({ answer, steps } = lessonText(lessonById(top.id)!, level));
  else if (top?.kind === 'tutorial') { const t = tutorialById(top.id)!; const l = lessonById(t.lessonId); answer = [`There is a guided tutorial for this: “${t.title}”. It highlights each real control in turn and checks each step.`]; if (l) steps = lessonText(l, level).steps; }
  else if (top?.kind === 'rule') { const r = RULE_FAMILIES[Number(top.id.slice(5))]; if (r) answer = [`${r.name}: ${r.rule}`, r.necessity === 'style' ? 'This is a style suggestion: you can keep your wording.' : 'This is usually a real mistake worth correcting.']; }
  else if (top?.kind === 'feature') { const f = featureById(top.id)!; answer = [`${f.name}: ${f.summary}`, f.status === 'available' ? `Where: ${f.where}.` : f.status === 'experimental' ? `This is experimental: ${f.limits ?? 'parts of it are not finished'}.` : 'This is planned and not in KaiWriter yet.']; }
  else if (top?.kind === 'shortcut') answer = [`${top.title}: ${top.detail}`];
  const tutorial = (top?.kind === 'tutorial' ? top.id : null) ?? lessons.flatMap((l) => tutorialsForLesson(l).map((t) => t.id))[0] ?? null;
  const uncertain = !top || top.score < 2;
  if (uncertain) answer = ['KaiAcademy has no guide that clearly answers this. KaiWriter may not have this feature, or it may be called something else.', 'Try other words, or browse the closest guides below.'];
  if (notAvailable.length) answer.push(`Not in KaiWriter yet: ${notAvailable.join(', ')}.`);
  return { answer, steps: uncertain ? [] : steps, lessons, tutorial, uncertain, sources, notAvailable, source: 'kaiacademy', warnings: [] };
}

/** Writing coach on this device: the proofreading engine's own findings and explanations for a sentence the person typed. */
export interface WritingExplanation { original: string; message: string; suggestions: string[]; name: string; rule: string; necessity: 'correction' | 'style'; lesson: string }
export async function explainWriting(text: string): Promise<WritingExplanation[]> {
  const { localGrammarIssues, styleIssues } = await import('../offlineProofreading');
  const issues = [...localGrammarIssues(text), ...styleIssues(text)];
  return issues.slice(0, 12).map((i) => { const h = explainFinding(i); return { original: i.original, message: i.message, suggestions: i.suggestions.slice(0, 3), name: h.name, rule: h.rule, necessity: h.necessity, lesson: h.lesson }; });
}

/** Creative coach on this device: facts about how a design is built, and suggestions that follow from them. */
export interface DesignSummary { objects: number; named: number; groups: number; texts: number; gradients: number; colours: string[]; fonts: string[]; artboards: number }
const DEFAULT_NAME = /^(Rectangle|Ellipse|Polygon|Star|Line|Image|Text|Path|Group|Shape|Layer)( \d+)?$/i;
const walk = (nodes: DesignNode[]): DesignNode[] => nodes.flatMap((n) => [n, ...('children' in n && Array.isArray(n.children) ? walk(n.children) : [])]);
export function summariseDesign(d: Design): DesignSummary {
  const nodes = d.artboards.flatMap((a) => walk(a.children));
  const colours = new Set<string>(); const fonts = new Set<string>();
  for (const n of nodes) {
    const x = n as unknown as { fill?: string | null; stroke?: string | null; fontFamily?: string; fillPaint?: { kind?: string; stops?: { colour?: string }[] } };
    for (const c of [x.fill, x.stroke, ...(x.fillPaint?.stops ?? []).map((s) => s.colour)]) if (typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c)) colours.add(c.toLowerCase().slice(0, 7));
    if (n.type === 'text' && typeof x.fontFamily === 'string') fonts.add(x.fontFamily);
  }
  return {
    objects: nodes.length, named: nodes.filter((n) => n.name && !DEFAULT_NAME.test(n.name.trim())).length, groups: nodes.filter((n) => n.type === 'group').length,
    texts: nodes.filter((n) => n.type === 'text').length,
    gradients: nodes.filter((n) => ['linear', 'radial', 'conic'].includes((n as { fillPaint?: { kind?: string } }).fillPaint?.kind ?? '')).length,
    colours: [...colours].slice(0, 24), fonts: [...fonts].slice(0, 8), artboards: d.artboards.length,
  };
}
export function coachDesign(s: DesignSummary): { point: string; lesson: string }[] {
  const out: { point: string; lesson: string }[] = [];
  if (s.colours.length > 6) out.push({ point: `It uses ${s.colours.length} different colours. A palette of three to five, with one accent, usually looks more deliberate.`, lesson: 'ks-colour' });
  if (s.colours.length > 0 && s.colours.length < 2) out.push({ point: 'It uses a single colour. A second, contrasting colour can make the focal point stand out.', lesson: 'ks-colour' });
  if (s.fonts.length > 2) out.push({ point: `It uses ${s.fonts.length} typefaces. Two (one for headings, one for text) is usually enough.`, lesson: 'ks-typography' });
  if (s.objects >= 6 && s.groups === 0) out.push({ point: 'Nothing is grouped yet. Grouping the parts of each object makes the design easier to move and change.', lesson: 'ks-arrange' });
  if (s.objects >= 6 && s.named < 3) out.push({ point: 'Most layers still have their default names. Naming them (Sky, Sun, Title) helps you and anyone you share it with.', lesson: 'ks-illustration' });
  if (s.gradients === 0 && s.objects >= 4) out.push({ point: 'There are no gradients. A gentle gradient can suggest light and depth.', lesson: 'ks-gradients' });
  if (s.texts === 0) out.push({ point: 'There is no text. A poster or logo usually needs a name or title.', lesson: 'ks-typography' });
  if (!out.length) out.push({ point: 'How it is built looks tidy: a small palette, few typefaces, grouped and named layers. The creative choices are yours to judge.', lesson: 'ks-illustration' });
  return out;
}
export const describeDesign = (s: DesignSummary) => `${s.artboards} artboard(s); ${s.objects} objects (${s.named} named, ${s.groups} groups, ${s.texts} text items, ${s.gradients} with gradients); colours ${s.colours.join(', ') || 'none'}; typefaces ${s.fonts.join(', ') || 'none'}.`;

// ── The optional AI request ──────────────────────────────────────────────
export interface TutorRequest {
  question: string;
  mode: TutorMode;
  level: TutorLevel;
  /** The person's learning context, only when they ticked to include it. */
  context?: string;
  /** Text the person pasted in themselves, to explain or improve. */
  ownText?: string;
}
export const MAX_QUESTION = 600;
export const MAX_OWN_TEXT = 2000;

/** KaiAcademy content sent with the question, so the answer is grounded in what KaiWriter really does. */
export function knowledgeFor(question: string, mode: TutorMode): { text: string; lessons: string[]; tutorials: string[] } {
  const results = retrieve(question, mode, 5);
  const lessons: string[] = []; const tutorials: string[] = []; const parts: string[] = [];
  for (const r of results) {
    if (r.kind === 'lesson') { const l = lessonById(r.id)!; lessons.push(l.id); parts.push(`[guide ${l.id}] ${l.title}: ${l.objective} Steps: ${l.steps.map((s, i) => `${i + 1}. ${s.text}`).join(' ')}`); }
    else if (r.kind === 'answer') { const a = answerById(r.id)!; parts.push(`[answer] ${a.question}: ${a.answer.join(' ')}`); }
    else if (r.kind === 'tutorial') { const t = tutorialById(r.id)!; tutorials.push(t.id); parts.push(`[tutorial ${t.id}] ${t.title}`); }
    else if (r.kind === 'feature') { const f = featureById(r.id)!; parts.push(`[feature, ${f.status}] ${f.name}: ${f.summary} Where: ${f.where}.${f.limits ? ` Limits: ${f.limits}` : ''}`); }
    else if (r.kind === 'rule') { const h = RULE_FAMILIES[Number(r.id.slice(5))]; if (h) parts.push(`[proofreading rule] ${h.name}: ${h.rule}`); }
    else parts.push(`[shortcut] ${r.title}: ${r.detail}`);
  }
  const planned = FEATURES.filter((f) => f.status === 'planned').map((f) => f.name);
  if (planned.length) parts.push(`[not in KaiWriter yet] ${planned.join('; ')}`);
  return { text: parts.join('\n'), lessons, tutorials };
}

export function tutorMessage(r: TutorRequest): string {
  const mode = TUTOR_MODES.find((m) => m.id === r.mode)!;
  const k = knowledgeFor(r.question, r.mode);
  return [
    `Question: ${r.question.slice(0, MAX_QUESTION)}`,
    `Mode: ${mode.label} (${mode.about})`,
    `Explain for: ${r.level === 'beginner' ? 'a beginner, in plain words, step by step' : 'a confident user, briefly'}.`,
    r.context ? `Learning context: ${r.context}` : '',
    r.ownText ? `Text the person pasted in:\n${r.ownText.slice(0, MAX_OWN_TEXT)}` : '',
    `Verified KaiWriter information (use only this for what KaiWriter can do):\n${k.text || '(none found)'}`,
  ].filter(Boolean).join('\n\n');
}

const TUTOR_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['answer', 'steps', 'lessons', 'tutorial', 'uncertain'],
  properties: {
    answer: { type: 'string' }, steps: { type: 'array', items: { type: 'string' } },
    lessons: { type: 'array', items: { type: 'string' } }, tutorial: { type: 'string' }, uncertain: { type: 'boolean' },
  },
};
const SYSTEM = [
  'You are the Kai tutor inside KaiWriter, a document, design and presentation app. You teach; you never act on the person’s files.',
  'Say what KaiWriter can do only from the verified information you are given. If it is not there, say you are not sure and set "uncertain" to true. Never describe a feature listed as not in KaiWriter yet as available.',
  'For an exercise, give a hint that helps the person find the answer rather than the answer itself, unless they ask for the answer.',
  'Explain grammar and design ideas in general terms when asked. Give constructive, specific feedback on creative work and respect the person’s own style.',
  'Plain text only: no HTML, Markdown or emoji. British English. Put numbered actions in "steps", one per item, without numbers.',
  'In "lessons", list only guide ids from the verified information (the [guide id] labels), best first; in "tutorial", one tutorial id from it or an empty string.',
].join(' ');

const strip = (s: string) => s.replace(/<[^>]*>/g, '').replace(/[*_#`]{1,3}/g, '').trim();

/** Checks a tutor reply: plain text, only real guides and tutorials, planned features flagged. */
export function checkTutorReply(raw: string, question: string): TutorAnswer {
  let v: { answer?: unknown; steps?: unknown; lessons?: unknown; tutorial?: unknown; uncertain?: unknown };
  try { v = JSON.parse(raw) as typeof v; } catch { throw new RewriteError('invalid_response', 'The reply couldn’t be read. Try again.'); }
  if (typeof v.answer !== 'string' || !v.answer.trim()) throw new RewriteError('invalid_response', 'The reply had no answer. Try again.');
  const answer = strip(v.answer).slice(0, 4000).split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
  const steps = Array.isArray(v.steps) ? v.steps.filter((s): s is string => typeof s === 'string').map(strip).filter(Boolean).slice(0, 15).map((s) => s.slice(0, 400)) : [];
  const offered = Array.isArray(v.lessons) ? v.lessons.filter((s): s is string => typeof s === 'string') : [];
  const lessons = [...new Set(offered.filter((id) => lessonById(id)))].slice(0, 4);
  const tutorial = typeof v.tutorial === 'string' && tutorialById(v.tutorial) ? v.tutorial : null;
  const warnings: string[] = [];
  if (offered.length > lessons.length) warnings.push('The AI named guides that do not exist; they were left out.');
  if (typeof v.tutorial === 'string' && v.tutorial && !tutorial) warnings.push('The AI named a tutorial that does not exist; it was left out.');
  const said = `${answer.join(' ')} ${steps.join(' ')}`.toLowerCase();
  const notAvailable = FEATURES.filter((f) => f.status === 'planned' && said.includes(f.name.toLowerCase())).map((f) => f.name);
  if (notAvailable.length) warnings.push(`It mentions something not in KaiWriter yet: ${notAvailable.join(', ')}.`);
  const sources = knowledgeFor(question, 'personal').lessons.map((id) => ({ kind: 'lesson' as const, id, title: lessonById(id)!.title }));
  return { answer, steps, lessons, tutorial, uncertain: v.uncertain === true, sources, notAvailable, source: 'ai', warnings };
}

export async function requestTutor(provider: AiProvider, r: TutorRequest, options: RequestOptions = {}): Promise<TutorAnswer & { fromCache: boolean }> {
  if (!r.question.trim()) throw new RewriteError('empty', 'Type a question first.');
  const message = tutorMessage(r);
  const { reply, fromCache } = await guarded({ action: `tutor-${r.mode}`, provider, sent: message }, () => requestStructured(provider, {
    system: SYSTEM, message, schema: TUTOR_SCHEMA, schemaName: 'kai_tutor_answer', purpose: 'answer this question',
  }, options));
  return { ...checkTutorReply(reply, r.question), fromCache };
}

/** Course ids used by the modes and goals (a unit test checks that they all exist). */
export const tutorCourseIds = () => [...TUTOR_MODES.flatMap((m) => m.courses), ...TUTOR_GOALS.flatMap((g) => g.courses)];
export const knownCourse = (id: string) => COURSES.some((c) => c.id === id);
export const knownTutorial = (id: string) => TUTORIALS.some((t) => t.id === id);
