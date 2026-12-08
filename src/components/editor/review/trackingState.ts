/**
 * Review ▸ Track Changes: on or off for each document (as Word keeps it in the
 * file), remembered on this device.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'kaiwriter.trackChanges.';
const listeners = new Set<() => void>();
let documentId: string | null = null;
let enabled = false;

function read(id: string): boolean {
  try { return localStorage.getItem(KEY + id) === '1'; } catch { return false; }
}

/** The open document (set by the Track Changes plugin). */
export function setTrackingDocument(id: string | null): void {
  documentId = id;
  enabled = id ? read(id) : false;
  listeners.forEach((l) => l());
}

export function isTrackChangesOn(): boolean {
  return enabled;
}

export function setTrackChanges(on: boolean): void {
  enabled = on;
  if (documentId) {
    try { if (on) localStorage.setItem(KEY + documentId, '1'); else localStorage.removeItem(KEY + documentId); } catch { /* this session only */ }
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useTrackChangesOn(): boolean {
  return useSyncExternalStore(subscribe, isTrackChangesOn, isTrackChangesOn);
}
