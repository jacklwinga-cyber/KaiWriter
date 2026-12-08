/**
 * The recipient list for the open document, kept in memory only: it is never saved, synced or sent.
 * It survives switching ribbon tabs, and is cleared when a different document opens or the page reloads.
 */
import { useSyncExternalStore } from 'react';
import type { Recipient } from './mailMerge';

export interface MailMergeState {
  documentId: string | null;
  recipients: Recipient[];
  /** Recipients left out of the merge, by row number. */
  excluded: number[];
  /** The recipient shown by Preview Results (an index into the included list). */
  current: number;
  previewing: boolean;
  highlight: boolean;
}

const initial: MailMergeState = { documentId: null, recipients: [], excluded: [], current: 0, previewing: false, highlight: false };
let state: MailMergeState = initial;
const listeners = new Set<() => void>();

export function updateMailMerge(patch: Partial<MailMergeState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
/** Starts afresh when another document opens, so one document's list never leaks into another. */
export function setMailMergeDocument(documentId: string | null) {
  if (state.documentId !== documentId) updateMailMerge({ ...initial, documentId, highlight: state.highlight });
}
export function useMailMerge(): MailMergeState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state, () => state);
}
export function includedRecipients(s: MailMergeState): Recipient[] {
  return s.recipients.filter((_, i) => !s.excluded.includes(i));
}
export function recipientColumns(s: MailMergeState): string[] {
  return Object.keys(s.recipients[0] ?? {});
}
