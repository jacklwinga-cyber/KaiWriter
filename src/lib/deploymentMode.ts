/** Personal release: cloud services remain disabled even when hosted credentials exist. */
export const LOCAL_ONLY = true;
export const LOCAL_WORKSPACE_KEY = 'kaiwriter-local-workspace';
export function preferredLocalWorkspace(): string {
  try {
    const saved = localStorage.getItem(LOCAL_WORKSPACE_KEY);
    if (saved === 'guest' || saved?.startsWith('cloud:') || saved?.startsWith('pin:')) return saved;
    const cached = JSON.parse(sessionStorage.getItem('kaiwriter-auth-session') || 'null');
    if (cached?.accountType === 'cloud' && typeof cached.id === 'string') return `cloud:${cached.id}`;
  } catch { /* Storage restrictions must not block the workspace. */ }
  return 'guest';
}
export async function localWorkspaces(): Promise<string[]> {
  const scopes = new Set(['guest', preferredLocalWorkspace()]);
  if (typeof indexedDB.databases === 'function') {
    for (const db of await indexedDB.databases()) {
      if (db.name?.startsWith('kaiwriter:cloud:') || db.name?.startsWith('kaiwriter:pin:')) scopes.add(db.name.slice('kaiwriter:'.length));
    }
  }
  return [...scopes];
}
