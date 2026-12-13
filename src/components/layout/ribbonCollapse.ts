/** Word's "Collapse the Ribbon" (Ctrl+F1): only the tab names stay on screen. */
const KEY = 'kaiwriter-ribbon-collapsed';
export const TOGGLE_RIBBON_EVENT = 'kaiwriter-toggle-ribbon';

/** Phones start with the ribbon collapsed so the document keeps most of the screen. */
export function initialRibbonCollapsed(): boolean {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === '1' || stored === '0') return stored === '1';
  } catch { /* storage can be unavailable; fall back to the screen size */ }
  try { return window.matchMedia('(max-width: 600px)').matches; } catch { return false; }
}

export function saveRibbonCollapsed(collapsed: boolean): void {
  try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch { /* a remembered preference only */ }
}

export function toggleRibbon(): void {
  window.dispatchEvent(new Event(TOGGLE_RIBBON_EVENT));
}

/** Ctrl+F1 (and Cmd+F1) toggles the ribbon, as in Word. */
export function isToggleRibbonShortcut(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): boolean {
  return event.key === 'F1' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
}
