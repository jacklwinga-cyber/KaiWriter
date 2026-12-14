/**
 * Which picture the Picture Format tab works on: the selected one, or the one
 * selected last while the tab is open (clicking the ribbon must not lose it).
 */
import { $getNodeByKey, $getSelection, $isNodeSelection, type LexicalEditor, type NodeKey } from 'lexical';
import { useEffect, useState } from 'react';
import { $isImageNode } from '../nodes/ImageNode';

let lastPicture: NodeKey | null = null;

/** The picture selected right now, if exactly one is. */
export function $selectedPictureKey(): NodeKey | null {
  const selection = $getSelection();
  if (!$isNodeSelection(selection)) return null;
  const nodes = selection.getNodes();
  return nodes.length === 1 && $isImageNode(nodes[0]) ? nodes[0].getKey() : null;
}

/** [selected now, picture the tab should format] */
export function usePictureSelection(editor: LexicalEditor): [NodeKey | null, NodeKey | null] {
  const [state, setState] = useState<[NodeKey | null, NodeKey | null]>([null, null]);
  useEffect(() => {
    const read = () => {
      const [now, remembered] = editor.read(() => {
        const key = $selectedPictureKey();
        if (key) lastPicture = key;
        const last = lastPicture && $isImageNode($getNodeByKey(lastPicture)) ? lastPicture : null;
        return [key, last] as [NodeKey | null, NodeKey | null];
      });
      setState((prev) => (prev[0] === now && prev[1] === remembered ? prev : [now, remembered]));
    };
    read();
    return editor.registerUpdateListener(() => { read(); });
  }, [editor]);
  return state;
}

/** A picture's size on the page in CSS px (saved size, or as shown when it has none). */
export function pictureSize(editor: LexicalEditor, key: NodeKey): { width: number; height: number } | null {
  const saved = editor.read(() => { const n = $getNodeByKey(key); return $isImageNode(n) ? n.getDimensions() : null; });
  if (!saved) return null;
  if (typeof saved.width === 'number' && typeof saved.height === 'number' && saved.width > 0 && saved.height > 0) {
    return { width: saved.width, height: saved.height };
  }
  const img = editor.getElementByKey(key)?.querySelector('img');
  return img && img.offsetWidth > 0 && img.offsetHeight > 0 ? { width: img.offsetWidth, height: img.offsetHeight } : null;
}
