/**
 * KaiAcademy practical projects (KaiWriter 1.0 brief §10.3) and tutorial-driven
 * quality assurance (§10.4).
 *
 * A project is a whole job made from several guides. Each one names the browser
 * test that carries out the same job in the real app (`verifiedBy`, the start of
 * the test's title in e2e/real-world.e2e.mjs). A unit test checks every named
 * test exists, so a project is only shown as checked while a test really does
 * the job. Example data is fictional.
 */
import type { PracticeSpec } from './practice';
import { LESSONS, lessonById, type Lesson } from './courses';

export interface Project {
  id: string;
  title: string;
  level: 1 | 2 | 3 | 4;
  /** What you will have at the end. */
  outcome: string;
  /** The guides to follow, in order. */
  lessons: string[];
  /** Extra steps that join the guides into one job. */
  steps: string[];
  /** How to tell it worked. */
  check: string[];
  /** Browser tests that carry out this job in the real app (the start of each test's title). */
  verifiedBy: string[];
  /** What the project needs that may not be ready, said plainly. */
  needs?: string[];
  practice?: PracticeSpec;
}

export const PROJECTS: Project[] = [
  {
    id: 'proj-cover-letter', title: 'Write a professional invoice cover letter', level: 1,
    outcome: 'A branded one-page letter to send with an invoice, as PDF and Word.',
    lessons: ['qg-template', 'brand-profile', 'brand-document', 'pr-spelling', 'qg-send'],
    steps: ['Start from the Cover letter or Business letter template.', 'Brand it from your brand profile.', 'Say what the invoice is for, its number and total, and when payment is due, copied from the invoice itself.', 'Proofread it, then prepare the PDF and Word files with Send.'],
    check: ['Your company name and logo are at the top of the PDF and in the Word header.', 'The invoice number and total match the invoice exactly.'],
    verifiedBy: ['Brand Studio to a letter'],
    practice: { template: 'business-letter' },
  },
  {
    id: 'proj-proposal', title: 'Produce a renovation quotation proposal', level: 4,
    outcome: 'A branded proposal with the quotation’s exact figures, your own description and site photographs, as PDF and Word.',
    lessons: ['brand-profile', 'biz-proposal', 'pr-spelling', 'qg-send'],
    steps: ['Open the KaiInvoice quotation file.', 'Brand it, fill in every [bracketed] part, and add two or more site photographs.', 'Proofread, then prepare the files; Send warns if any [bracketed] part is left.'],
    check: ['Every figure matches the quotation in KaiInvoice.', 'No [brackets] are left.'],
    verifiedBy: ['Quotation to proposal'],
    needs: ['A KaiQuote file (.kaiquote.json) from KaiInvoice. The KaiInvoice button that saves one is ready but not yet released.'],
  },
  {
    id: 'proj-report', title: 'Prepare a customer report with photographs', level: 3,
    outcome: 'A report with headings, photographs and a table of findings, as a PDF.',
    lessons: ['doc-styles', 'img-insert', 'qg-insert-table', 'biz-report'],
    steps: ['Give each part a heading.', 'Add the photographs and a findings table.', 'Prepare the PDF and check every page.'],
    check: ['The PDF has every photograph and the table.'],
    verifiedBy: ['export with photos and tables', 'A scanned survey becomes an editable technical report'],
  },
  {
    id: 'proj-letterhead', title: 'Create a company letterhead', level: 3,
    outcome: 'A letterhead with your logo and details, used on several documents.',
    lessons: ['brand-logo', 'brand-profile', 'brand-document'],
    steps: ['Make or upload your logo in a brand profile.', 'Brand two or three documents from the same profile.', 'Save each as Word.'],
    check: ['Every Word file has the same logo, the right way up and not stretched.'],
    verifiedBy: ['One company logo reused on three documents'],
    practice: { template: 'letterhead' },
  },
  {
    id: 'proj-logo', title: 'Design an original logo', level: 3,
    outcome: 'Your own logo, saved and used in a brand profile.',
    lessons: ['brand-logo', 'ks-shapes', 'ks-export', 'brand-profile'],
    steps: ['Design the logo in Logo designer, or draw it in KaiStudio.', 'Save it and use it in your brand profile.', 'Export it as SVG for printers and PNG for the web.'],
    check: ['The logo appears in the brand profile and on a branded document.'],
    verifiedBy: ['Brand Studio to a letter', 'KaiStudio vectors'],
  },
  {
    id: 'proj-ten-slides', title: 'Build a ten-slide presentation', level: 2,
    outcome: 'A ten-slide presentation, rehearsed, and saved as PowerPoint.',
    lessons: ['kp-plan', 'story-board', 'kp-blank', 'kp-rehearse', 'kp-files'],
    steps: ['Plan it with the Storyboard or from an idea.', 'Make the slides, then add or remove slides until there are ten.', 'Rehearse once, then save it as PowerPoint with Export / share.'],
    check: ['The PowerPoint file has ten slides.'],
    verifiedBy: ['KaiAcademy project: a ten-slide presentation'],
  },
  {
    id: 'proj-grammar', title: 'Correct a document with grammar errors', level: 1,
    outcome: 'A document with every spelling and grammar mistake found and fixed.',
    lessons: ['pr-spelling', 'pr-suggestions'],
    steps: ['Open the practice document, which has mistakes in it on purpose.', 'Fix each underlined mistake, or open Spelling & Grammar on the Review tab.', 'Check nothing is left underlined.'],
    check: ['No red or blue underlines are left.'],
    verifiedBy: ['spelling and grammar mistakes are underlined as you type'],
    practice: { lines: ['Practice letter (example data)', 'Dear Alex Example,', 'Their is a mistake in this sentense, and we will recieve the parts on monday.', 'We has checked the the measurements twice.', 'Yours sincerely,', 'Sam Sample'] },
  },
  {
    id: 'proj-word', title: 'Export a Word-compatible document', level: 1,
    outcome: 'A Word file of a KaiWriter document, and a Word file opened and saved back without losing any words.',
    lessons: ['qg-new-document', 'gs-open-file', 'files-formats'],
    steps: ['Save a KaiWriter document as Word.', 'Open a document made in Microsoft Word, edit it, and save it as Word again.'],
    check: ['Both Word files open in Word with all their words, tables and pictures.'],
    verifiedBy: ['Documents made in Microsoft Word open through Open', 'export with photos and tables'],
  },
  {
    id: 'proj-recover', title: 'Recover an entire workspace', level: 2,
    outcome: 'Every document, presentation and brand brought back on an empty device from one backup.',
    lessons: ['gs-backup', 'bk-restore'],
    steps: ['Make a backup.', 'Restore it in a different browser or a private window.', 'Open a document, a presentation and your brand profile to check them.'],
    check: ['Your documents, presentations and brand profile are all there, with their pictures.'],
    verifiedBy: ['workspace backup', 'Brand Studio to a letter'],
  },
];

export const projectById = (id: string): Project | undefined => PROJECTS.find((p) => p.id === id);
export const projectLessons = (p: Project): Lesson[] => p.lessons.map((id) => lessonById(id)).filter((l): l is Lesson => !!l);

/**
 * Tutorial QA (§10.4): how a guide's steps are checked. A guide is "checked in
 * the app" when every control it names is found in the running app by the
 * browser test; projects are "checked" when a browser test does the whole job.
 * Nothing is shown as checked on opinion.
 */
export type Verification = 'controls checked' | 'not checked';
export const lessonVerification = (l: Lesson): Verification => (l.ui?.length ? 'controls checked' : 'not checked');

/** A plain-text problem report for one guide or project, reproducible by someone else. */
export function defectReport(input: { kind: 'guide' | 'project'; id: string; appVersion: string; step?: string; happened: string; expected?: string; device?: string }): string {
  const l = input.kind === 'guide' ? lessonById(input.id) : undefined;
  const p = input.kind === 'project' ? projectById(input.id) : undefined;
  const title = l?.title ?? p?.title ?? input.id;
  const steps = l ? l.steps.map((x) => x.text) : p?.steps ?? [];
  const lines = [
    'KaiAcademy problem report',
    `${input.kind === 'guide' ? 'Guide' : 'Project'}: ${title} (${input.id}${l ? `, guide version ${l.version}, checked against KaiWriter ${l.checkedOn.version} on ${l.checkedOn.date}` : ''})`,
    `KaiWriter version: ${input.appVersion}`,
    ...(input.device ? [`Device: ${input.device}`] : []),
    `Step: ${input.step?.trim() || 'not given'}`,
    `What should happen: ${input.expected?.trim() || l?.expected || p?.check.join(' ') || 'not given'}`,
    `What happened: ${input.happened.trim() || 'not given'}`,
    ...(steps.length ? ['', `Steps in the ${input.kind}:`, ...steps.map((x, i) => `${i + 1}. ${x}`)] : []),
  ];
  return lines.join('\n') + '\n';
}

/** The tutorial QA record for every guide and project, written to docs/KAIACADEMY_QA.md by a unit test. */
export function qaReport(): string {
  const rows = LESSONS.map((l) => `| ${l.id} | ${l.title} | ${l.version} | ${l.checkedOn.version} (${l.checkedOn.date}) | ${l.ui?.length ? `Yes, ${l.ui.length} control${l.ui.length === 1 ? '' : 's'}` : 'No (names nothing the browser test can click)'} |`);
  const projects = PROJECTS.map((p) => `| ${p.id} | ${p.title} | ${p.verifiedBy.map((t) => `“${t}…”`).join('<br>')} | ${p.needs?.join(' ') ?? ''} |`);
  return [
    '# KaiAcademy tutorial checks',
    '',
    'Generated by `src/lib/__tests__/kaiacademy.test.ts`; do not edit by hand.',
    'Regenerate with `KW_WRITE_ACADEMY_UI=1 npx vitest run src/lib/__tests__/kaiacademy.test.ts`.',
    '',
    `## Guides (${LESSONS.length})`,
    '',
    '“Controls checked” means the browser test opens the app and finds every button, tab and menu item the guide names. It fails if one is missing.',
    '',
    '| Id | Guide | Guide version | Checked against | Controls checked in the app |',
    '|---|---|---|---|---|',
    ...rows,
    '',
    `## Projects (${PROJECTS.length})`,
    '',
    'Each project is carried out from start to finish by the browser tests named here, which open the files the app makes.',
    '',
    '| Id | Project | Browser tests that do the same job | Needs |',
    '|---|---|---|---|',
    ...projects,
    '',
  ].join('\n');
}
