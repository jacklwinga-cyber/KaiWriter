/** Ask a picture to open one of its panels (from the right-click menu or the Picture Format tab). */
import type { NodeKey } from 'lexical';

export const OPEN_IMAGE_PANEL_EVENT = 'kaiwriter:open-image-panel';

export type ImagePanel = 'wrap' | 'picture' | 'border' | 'crop' | 'caption';

export function openImagePanel(key: NodeKey, panel: ImagePanel): void {
  window.dispatchEvent(new CustomEvent(OPEN_IMAGE_PANEL_EVENT, { detail: { key, panel } }));
}
