import { isTauri, invoke } from '@tauri-apps/api/core';

/** The desktop app's share command takes one file of these types. */
const DESKTOP_TYPES = /\.(pdf|docx|txt|png|jpe?g|webp|html|md|odt|epub|eml|xlsx|csv)$/i;

/** Whether this device can hand these files to its share menu. */
export function canShareFiles(files: File[]): boolean {
  if (!files.length) return false;
  try {
    if (isTauri()) return files.length === 1 && DESKTOP_TYPES.test(files[0].name);
    return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files });
  } catch { return false; }
}

/**
 * Open the device share menu with the files attached. It never sends anything:
 * the person picks the app and the recipient. Must be called from a click.
 */
export async function shareFiles(files: File[], title: string): Promise<'shared' | 'cancelled' | 'unavailable'> {
  if (!canShareFiles(files)) return 'unavailable';
  if (isTauri()) {
    await invoke('share_document', { name: files[0].name, bytes: Array.from(new Uint8Array(await files[0].arrayBuffer())) });
    return 'shared';
  }
  try { await navigator.share({ files, title }); return 'shared'; }
  catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'; throw error; }
}
