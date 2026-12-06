/** Whether the Accessibility pane is open (shared by the ribbon, the status bar and the pane). */
import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let open = false;

export function setAccessibilityPaneOpen(next: boolean): void {
  open = next;
  listeners.forEach((l) => l());
}

export function useAccessibilityPaneOpen(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => open);
}
