/**
 * KaiAcademy 2.0, Milestone 5 (Module 4): structured learning paths.
 *
 * A path is an ordered list of the existing, checked guides, grouped under the topics the
 * brief asks for, and a final project. A topic with no guide yet is listed honestly
 * under `notYet`; it is never filled with a placeholder. Final projects are checked by
 * `assess.ts`, which only measures things that can be measured.
 */
import { lessonById } from './courses';
import type { PracticeSpec } from './practice';
import { PROOFREAD_PRACTICE } from './assess';
import type { Progress } from './progress';
import type { Learner, PathRecord } from './learner';

/** Which check a final project uses, and what it reads. */
export type AssessKind = 'letter' | 'proposal' | 'proofread' | 'poster' | 'pitch' | 'backup';
export const ASSESS_SOURCE: Record<AssessKind, 'practice' | 'document' | 'design' | 'presentation' | 'tutorial'> = {
  letter: 'practice', proofread: 'practice', proposal: 'document', poster: 'design', pitch: 'presentation', backup: 'tutorial',
};

export interface PathStep { topic: string; lesson: string }
export interface FinalProject {
  title: string;
  brief: string;
  assess: AssessKind;
  /** The practice document made for the project, when it starts from one. */
  practice?: PracticeSpec;
}
export interface LearningPath {
  id: string;
  title: string;
  /** Who it is for. */
  audience: string;
  steps: PathStep[];
  /** Topics the brief lists that have no KaiAcademy guide yet. */
  notYet: string[];
  final?: FinalProject;
}

export const PATHS: LearningPath[] = [
  {
    id: 'path-beginner', title: 'Beginner', audience: 'New to KaiWriter: everyday documents from start to finish.',
    steps: [
      { topic: 'Understanding the KaiWriter workspace', lesson: 'gs-recents-trash' },
      { topic: 'Creating and saving documents', lesson: 'qg-new-document' },
      { topic: 'Basic text formatting', lesson: 'doc-format-text' },
      { topic: 'Inserting images', lesson: 'img-insert' },
      { topic: 'Creating tables', lesson: 'qg-insert-table' },
      { topic: 'Checking spelling and grammar', lesson: 'pr-spelling' },
      { topic: 'Using templates', lesson: 'qg-template' },
      { topic: 'Exporting documents', lesson: 'files-formats' },
      { topic: 'Preparing email attachments', lesson: 'qg-send' },
      { topic: 'Backing up work', lesson: 'gs-backup' },
    ],
    notYet: [],
    final: { title: 'A professional business letter', brief: 'Create, proofread, format and export a business letter with a logo and a small table. Start from the practice letter, fill it in, then prepare it as a PDF.', assess: 'letter', practice: { template: 'business-letter' } },
  },
  {
    id: 'path-business', title: 'Professional business', audience: 'Quotations, proposals, reports and branded correspondence.',
    steps: [
      { topic: 'Business correspondence', lesson: 'qg-template' },
      { topic: 'Quotations and proposals', lesson: 'biz-proposal' },
      { topic: 'Customer reports', lesson: 'biz-report' },
      { topic: 'Professional formatting', lesson: 'doc-styles' },
      { topic: 'Headers and footers', lesson: 'doc-header-footer' },
      { topic: 'Company branding', lesson: 'brand-document' },
      { topic: 'Tables and formulas', lesson: 'tbl-formula' },
      { topic: 'PDF preparation', lesson: 'doc-print' },
      { topic: 'Presentation generation', lesson: 'hub-quote-slides' },
      { topic: 'Comments and revisions', lesson: 'rv-track' },
    ],
    notYet: ['Mail merge (the Mailings tab works; its guide is not written yet)'],
    final: { title: 'A customer renovation proposal', brief: 'Prepare a proposal with the approved quotation figures, the specification, site photographs, your branding and a PDF. Start from your KaiInvoice quotation or the Proposal template, then choose the document here to check it.', assess: 'proposal' },
  },
  {
    id: 'path-creative', title: 'Creative designer', audience: 'Vector design, illustration, logos and brand identity in KaiStudio.',
    steps: [
      { topic: 'Fundamental vector design', lesson: 'ks-vector-basics' },
      { topic: 'Shapes and geometric construction', lesson: 'ks-arrange' },
      { topic: 'Bézier paths', lesson: 'ks-pen' },
      { topic: 'Shape combinations', lesson: 'ks-combine-cut' },
      { topic: 'Colour theory', lesson: 'ks-colour' },
      { topic: 'Typography', lesson: 'ks-typography' },
      { topic: 'Gradients', lesson: 'ks-gradients' },
      { topic: 'Layer management and original illustration', lesson: 'ks-illustration' },
      { topic: 'Logo creation', lesson: 'logo-variants' },
      { topic: 'Brand identity', lesson: 'brand-apply' },
      { topic: 'Artwork exporting', lesson: 'ks-export-prep' },
    ],
    notYet: [],
    final: { title: 'An illustrated poster and a matching logo', brief: 'Create an original illustrated poster in KaiStudio, and a matching logo in the Logo designer. Choose the poster design here to check how it is built.', assess: 'poster' },
  },
  {
    id: 'path-presentation', title: 'Presentation designer', audience: 'Planning, designing and delivering clear presentations.',
    steps: [
      { topic: 'Understanding the audience and storytelling', lesson: 'story-board' },
      { topic: 'Planning a clear message and outlines', lesson: 'kp-plan' },
      { topic: 'Slide composition, images and speaker notes', lesson: 'kp-blank' },
      { topic: 'Visual hierarchy and typography', lesson: 'ks-typography' },
      { topic: 'Diagrams and tables', lesson: 'kp-diagram' },
      { topic: 'Themes and branding', lesson: 'brand-apply' },
      { topic: 'Animations and transitions', lesson: 'kp-animate' },
      { topic: 'Presenting with notes', lesson: 'kp-play' },
      { topic: 'Refreshing an existing presentation', lesson: 'kp-refresh' },
      { topic: 'Presentation exporting', lesson: 'kp-files' },
    ],
    notYet: ['Charts on slides (they work; their guide is not written yet)'],
    final: { title: 'A customer pitch for a renovation project', brief: 'Build a pitch with a consistent theme and a clear story: who the customer is, the problem, your plan, the price and the next step. Choose the presentation here to check it.', assess: 'pitch' },
  },
  {
    id: 'path-writing', title: 'Advanced writing and language', audience: 'Grammar, vocabulary and clear, professional writing.',
    steps: [
      { topic: 'Grammar, punctuation and common spelling mistakes', lesson: 'pr-spelling' },
      { topic: 'Sentence construction, clarity and formal writing', lesson: 'pr-suggestions' },
      { topic: 'Professional vocabulary, synonyms and antonyms', lesson: 'pr-thesaurus' },
      { topic: 'Readability', lesson: 'pr-word-count' },
      { topic: 'AI-assisted proofreading, reviewed by you', lesson: 'off-ai' },
    ],
    notYet: ['British English settings (UK English is the default; its guide is not written yet)', 'Personal dictionary management (Add to dictionary works; its guide is not written yet)'],
    final: { title: 'Correct a report with deliberate mistakes', brief: 'The practice report has eight mistakes in it on purpose: spelling, grammar, a confused word and a repeated word. Correct them all without changing what the report says.', assess: 'proofread', practice: { lines: PROOFREAD_PRACTICE } },
  },
  {
    id: 'path-ai', title: 'AI productivity', audience: 'Using optional Kai AI help carefully and privately.',
    steps: [
      { topic: 'Local and online AI processing, privacy and consent', lesson: 'off-ai' },
      { topic: 'Generating presentation outlines', lesson: 'kp-plan' },
      { topic: 'Improving existing content', lesson: 'pr-suggestions' },
      { topic: 'Vocabulary enhancement', lesson: 'pr-thesaurus' },
    ],
    notYet: [
      'Writing effective instructions for Kai AI',
      'Summarising reports',
      'Professional email writing with AI',
      'Reviewing AI-generated output and spotting inaccurate claims',
    ],
  },
  {
    id: 'path-privacy', title: 'Privacy and data protection', audience: 'Keeping your work safe, private and recoverable.',
    steps: [
      { topic: 'Working offline and local storage', lesson: 'off-work' },
      { topic: 'Where your text goes', lesson: 'off-ai' },
      { topic: 'File safety', lesson: 'files-safety' },
      { topic: 'Encrypted backups and complete workspace exports', lesson: 'gs-backup' },
      { topic: 'Restoring workspaces and moving between devices', lesson: 'bk-restore' },
      { topic: 'Recovering earlier versions', lesson: 'files-history' },
      { topic: 'Clearing clutter safely', lesson: 'bk-trash-clean' },
    ],
    notYet: [],
    final: { title: 'Back up and restore a workspace', brief: 'Make a protected backup with the guided tutorial, then restore it in a private browser window and open your documents to check them.', assess: 'backup' },
  },
];

export const pathById = (id: string) => PATHS.find((p) => p.id === id);

export interface PathState {
  done: number;
  total: number;
  /** The first guide not finished yet, in path order. */
  next: string | null;
  finalPassed: boolean;
  complete: boolean;
}

export function pathState(path: LearningPath, progress: Progress, learner: Learner): PathState {
  const lessons = [...new Set(path.steps.map((s) => s.lesson))];
  const done = lessons.filter((l) => progress[l]?.done).length;
  const rec: PathRecord | undefined = learner.paths[path.id];
  const finalPassed = !path.final || !!rec?.attempts.some((a) => a.total > 0 && a.passed === a.total);
  return { done, total: lessons.length, next: lessons.find((l) => !progress[l]?.done) ?? null, finalPassed, complete: done === lessons.length && finalPassed };
}

/** Recommendations from the paths the person started: the next guide in each, then its final project. */
export function pathRecommendations(progress: Progress, learner: Learner, max = 3): { path: string; lesson?: string; why: string }[] {
  const out: { path: string; lesson?: string; why: string }[] = [];
  for (const p of PATHS) {
    if (!learner.paths[p.id]) continue;
    const s = pathState(p, progress, learner);
    if (s.next) out.push({ path: p.id, lesson: s.next, why: `Next in your ${p.title} path (${s.done} of ${s.total} guides done).` });
    else if (!s.finalPassed && p.final) out.push({ path: p.id, why: `Every guide in your ${p.title} path is done: try the final project, “${p.final.title}”.` });
  }
  return out.slice(0, max);
}

/** Every path guide that exists (a unit test checks this). */
export const missingPathLessons = () => PATHS.flatMap((p) => p.steps.filter((s) => !lessonById(s.lesson)).map((s) => `${p.id}: ${s.lesson}`));
