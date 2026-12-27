/** Favourite and recently used templates, kept on this device for the signed-in workspace. */
import { getStorageOwner } from '../idb';

const key = (k: 'favourites' | 'recent') => `kaiwriter-kaipresent-templates-${k}:${getStorageOwner()}`;
const read = (k: 'favourites' | 'recent'): string[] => {
  try { const v = JSON.parse(localStorage.getItem(key(k)) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 100) : []; } catch { return []; }
};
const write = (k: 'favourites' | 'recent', v: string[]) => { try { localStorage.setItem(key(k), JSON.stringify(v)); } catch { /* storage full or blocked */ } };

export const favouriteTemplates = () => read('favourites');
export function toggleFavouriteTemplate(id: string): string[] {
  const f = read('favourites');
  const next = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
  write('favourites', next);
  return next;
}
export const recentTemplates = () => read('recent');
/** Records that a template was used: most recent first, at most 8. */
export function noteTemplateUsed(id: string): string[] {
  const next = [id, ...read('recent').filter((x) => x !== id)].slice(0, 8);
  write('recent', next);
  return next;
}
