import { DESIGNED } from './templates/designed';

/**
 * "Fill with sample content": a complete fictional example for each template, written
 * with the same layout as its placeholder version (see src/data/templates/designed).
 */
export const TEMPLATE_SAMPLE_CONTENT: Record<string, string> = Object.fromEntries(
  Object.entries(DESIGNED).map(([id, t]) => [id, t.sample]),
);

export function hasSampleContent(templateId: string): boolean {
  return templateId in TEMPLATE_SAMPLE_CONTENT;
}
