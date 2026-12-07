/** Whether the Keyboard Shortcuts dialog is open (opened by Ctrl+/, the File menu or Tell me). */
import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let open = false;

export function setShortcutsDialogOpen(next: boolean): void {
  open = next;
  listeners.forEach((l) => l());
}

export function useShortcutsDialogOpen(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => open);
}
