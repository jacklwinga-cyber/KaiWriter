/** Which travel workspace this tab is using, if any (kept small: it loads with the app). */
const SESSION_KEY = 'kaiwriter-travel-session';
export const TRAVEL_CHANGE_EVENT = 'kaiwriter-travel-change';

export interface TravelSession { scope: string; fileName: string; startedAt: number; savedAt?: number }

export const isTravelScope = (scope: string) => scope.startsWith('travel:');

export function activeTravel(): TravelSession | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    return s && typeof s.scope === 'string' && isTravelScope(s.scope) && typeof s.fileName === 'string' ? s : null;
  } catch { return null; }
}

export function setTravelSession(next: TravelSession | null) {
  try {
    if (next) sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch { /* the session still works in memory */ }
  window.dispatchEvent(new CustomEvent(TRAVEL_CHANGE_EVENT, { detail: next }));
}

/**
 * Finishing erases the travel workspace when the app next starts, before any screen can open it:
 * an editor that is still open saves once more as the page closes, which would bring it back.
 */
const ERASE_KEY = 'kaiwriter-travel-erase';
export function scheduleTravelErase(scope: string) {
  if (!isTravelScope(scope)) return;
  try { sessionStorage.setItem(ERASE_KEY, scope); } catch { /* the leftover check offers it instead */ }
  setTravelSession(null);
}
export function pendingTravelErase(): string | null {
  try { const s = sessionStorage.getItem(ERASE_KEY); return s && isTravelScope(s) ? s : null; } catch { return null; }
}
export function clearPendingTravelErase() { try { sessionStorage.removeItem(ERASE_KEY); } catch { /* nothing kept */ } }
