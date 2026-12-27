/**
 * Contextual help: Tell me also offers the KaiAcademy guide for what you typed
 * ("Learn: Add up a column with a formula"). Choosing one opens the guide in
 * KaiAcademy; the document is already saved on this device as you type.
 */
import { LESSONS } from '../../../lib/academy/courses';
import { FEATURES } from '../../../lib/academy/featureRegistry';
import type { TellMeAction } from './tellMeState';

export const academyGuideUrl = (lessonId: string): string => `/app?view=academy&lesson=${encodeURIComponent(lessonId)}`;

export function academyHelpActions(go: (url: string) => void = (url) => window.location.assign(url)): TellMeAction[] {
  return LESSONS.map((l) => ({
    label: `Learn: ${l.title}`,
    keywords: ['help how guide tutorial learn', ...l.featureIds.map((id) => { const f = FEATURES.find((x) => x.id === id); return f ? `${f.name} ${f.keywords ?? ''}` : ''; })].join(' '),
    run: () => go(academyGuideUrl(l.id)),
  }));
}
