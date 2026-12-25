import type { WritingIssue } from '../../../lib/writingAssist';

/** Wait this long after typing stops before checking, so underlines don't flicker mid-word. */
export const LIVE_PROOFREAD_DELAY_MS = 900;

/** Live underlines show mistakes only (spelling, grammar, punctuation); style tips stay in Review. */
const LIVE_KINDS = new Set(['spelling', 'grammar', 'punctuation']);

/** Identifies an issue for "Ignore" so it stays ignored when text before it moves. */
export function liveIssueKey(issue: Pick<WritingIssue, 'kind' | 'original' | 'message'>): string {
  return `${issue.kind}\u0000${issue.original.toLowerCase()}\u0000${issue.message}`;
}

export function liveUnderlineIssues(issues: WritingIssue[], ignored: ReadonlySet<string>): WritingIssue[] {
  return issues
    .filter((i) => LIVE_KINDS.has(i.kind) && i.length > 0 && !ignored.has(liveIssueKey(i)))
    .sort((a, b) => a.offset - b.offset);
}

/** The underlined issue under the caret (touching either end counts, as clicking a word's edge does). */
export function liveIssueAt(issues: WritingIssue[], offset: number): WritingIssue | null {
  return issues.find((i) => offset >= i.offset && offset <= i.offset + i.length) ?? null;
}
