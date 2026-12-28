/**
 * Practice documents for KaiAcademy guides. Each one is a new, separate document
 * named "Practice: …", made from a template's sample content or from a few lines
 * of fictional text. Opening a guide's practice again makes a fresh copy, so an
 * exercise can always be repeated. The user's own documents are never opened or
 * changed by a guide.
 */
import { saveDocument } from '../documentStore';
import { getTemplateById, getTemplateContent } from '../../data/templates';
import { lexicalBuilder as b } from '../lexicalBuilder';
import { DEFAULT_PAGE_LAYOUT, normalizePageLayout } from '../pageLayout';
import type { Lesson } from './courses';

export type PracticeLine = string | { heading: string } | { bullets: string[] };
export type PracticeSpec = { template: string } | { lines: PracticeLine[] };

export const PRACTICE_PREFIX = 'Practice: ';

export function practiceName(lesson: Pick<Lesson, 'title'>): string {
  return `${PRACTICE_PREFIX}${lesson.title}`.slice(0, 90);
}

/** The editor content for a practice spec, or null if its template no longer exists. */
export function practiceContent(spec: PracticeSpec): { content: string; templateId?: string; pageLayout?: ReturnType<typeof normalizePageLayout> } | null {
  if ('template' in spec) {
    const t = getTemplateById(spec.template);
    if (!t) return null;
    const content = getTemplateContent(spec.template, 'sample') ?? t.content;
    return { content, templateId: spec.template, ...(t.pageLayout ? { pageLayout: normalizePageLayout({ ...DEFAULT_PAGE_LAYOUT, ...t.pageLayout }) } : {}) };
  }
  const blocks = spec.lines.map((l) => (typeof l === 'string' ? b.paragraph(b.text(l)) : 'heading' in l ? b.heading('h2', l.heading) : b.bulletList(...l.bullets)));
  return { content: b.buildEditorState(...blocks) };
}

/** Makes a new practice document for the lesson and returns its id. */
export async function createPracticeDocument(lesson: Pick<Lesson, "id" | "title" | "practice">, now = Date.now()): Promise<string> {
  if (!lesson.practice) throw new Error('This guide has no practice document.');
  const made = practiceContent(lesson.practice);
  if (!made) throw new Error('The practice document for this guide is not available.');
  const id = `practice-${lesson.id}-${now}`;
  await saveDocument({ id, name: practiceName(lesson), lastModified: now, content: made.content, ...(made.templateId ? { templateId: made.templateId } : {}), ...(made.pageLayout ? { pageLayout: made.pageLayout } : {}) });
  return id;
}
