/**
 * KaiAcademy 2.0 (Module 9): every published guide has a functionality status, worked out
 * from facts in the app, never set by hand:
 *
 * - Planned: it names a feature that is not in KaiWriter (a unit test keeps this list empty).
 * - Temporarily unavailable: a feature it needs is switched off in this edition or device.
 * - Experimental: a feature it teaches is experimental.
 * - Requires review: it was checked against another KaiWriter version, or a feature it
 *   teaches has no automated tests.
 * - Verified: checked against this version, and every feature it teaches is available and
 *   has automated tests. Guides that name buttons are also checked by the browser tests.
 */
import { FEATURES } from './featureRegistry';
import type { Lesson } from './courses';

export type LessonStatus = 'verified' | 'review' | 'unavailable' | 'experimental' | 'planned';
export const LESSON_STATUS_LABEL: Record<LessonStatus, string> = {
  verified: 'Verified', review: 'Requires review', unavailable: 'Temporarily unavailable', experimental: 'Experimental', planned: 'Planned',
};
export const LESSON_STATUSES = Object.keys(LESSON_STATUS_LABEL) as LessonStatus[];

/** `appVersion` is the running version; 'development' (or none) skips the version check. */
export function lessonStatus(l: Lesson, appVersion?: string): { status: LessonStatus; reasons: string[] } {
  const feats = l.featureIds.map((id) => ({ id, f: FEATURES.find((x) => x.id === id) }));
  const missing = feats.filter(({ f }) => !f || f.status === 'planned');
  if (missing.length) return { status: 'planned', reasons: missing.map(({ id, f }) => `${f?.name ?? id} is not in KaiWriter yet.`) };
  const off = feats.filter(({ f }) => f!.unavailable);
  if (off.length) return { status: 'unavailable', reasons: off.map(({ f }) => `${f!.name}: ${f!.unavailable}`) };
  const exp = feats.filter(({ f }) => f!.status === 'experimental');
  if (exp.length) return { status: 'experimental', reasons: exp.map(({ f }) => `${f!.name} is experimental.${f!.limits ? ` ${f!.limits}` : ''}`) };
  const reasons: string[] = [];
  const version = appVersion && appVersion !== 'development' ? appVersion.split(' ')[0] : '';
  if (version && version !== l.checkedOn.version) reasons.push(`It was checked against KaiWriter ${l.checkedOn.version}, and this is ${version}.`);
  for (const { f } of feats) if (!f!.tests.length) reasons.push(`${f!.name} has no automated tests.`);
  if (reasons.length) return { status: 'review', reasons };
  return { status: 'verified', reasons: [`Checked against KaiWriter ${l.checkedOn.version} on ${l.checkedOn.date.split('-').reverse().join('/')}, and every feature it teaches has automated tests.`] };
}
