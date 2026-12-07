/** Ask a picture to open one of its panels (from the right-click menu). */
import type { NodeKey } from 'lexical';

export const OPEN_IMAGE_PANEL_EVENT = 'kaiwriter:open-image-panel';

export function openImagePanel(key: NodeKey, panel: 'wrap' | 'picture'): void {
  window.dispatchEvent(new CustomEvent(OPEN_IMAGE_PANEL_EVENT, { detail: { key, panel } }));
}
