/**
 * Word's Group / Ungroup for pictures, and following a picture's hyperlink.
 * Grouped pictures share a group id: clicking one selects them all, and they
 * move and delete together. Call the $ functions inside an editor read or update.
 */
import { $dfs } from '@lexical/utils';
import { $createNodeSelection, $getNodeByKey, $getSelection, $isNodeSelection, $setSelection, type NodeKey } from 'lexical';
import { $isImageNode, type ImageNode } from './ImageNode';

const $pictures = (): ImageNode[] => $dfs().map((d) => d.node).filter($isImageNode);

/** The picture and every picture grouped with it, in document order. */
export function $groupKeys(key: NodeKey): NodeKey[] {
  const node = $getNodeByKey(key);
  const group = $isImageNode(node) ? node.getGroup() : '';
  if (!group) return [key];
  return $pictures().filter((n) => n.getGroup() === group).map((n) => n.getKey());
}

/** Pictures that move when this one is dragged: the selected pictures and their groups. */
export function $movingKeys(key: NodeKey): NodeKey[] {
  const keys = new Set<NodeKey>($groupKeys(key));
  const selection = $getSelection();
  if ($isNodeSelection(selection) && selection.has(key)) {
    selection.getNodes().forEach((n) => { if ($isImageNode(n)) $groupKeys(n.getKey()).forEach((k) => keys.add(k)); });
  }
  return [...keys];
}

/** The pictures in the current selection (whole groups included). */
export function $selectedPictureKeys(): NodeKey[] {
  const selection = $getSelection();
  if (!$isNodeSelection(selection)) return [];
  const keys = new Set<NodeKey>();
  selection.getNodes().forEach((n) => { if ($isImageNode(n)) $groupKeys(n.getKey()).forEach((k) => keys.add(k)); });
  return [...keys];
}

const newGroupId = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Groups the pictures (at least two). Returns how many were grouped. */
export function $groupPictures(keys: NodeKey[]): number {
  const nodes = keys.map((k) => $getNodeByKey(k)).filter($isImageNode);
  if (nodes.length < 2) return 0;
  const id = newGroupId();
  nodes.forEach((n) => n.setGroup(id));
  const sel = $createNodeSelection();
  nodes.forEach((n) => sel.add(n.getKey()));
  $setSelection(sel);
  return nodes.length;
}

/** Ungroups the picture's group; the pictures stay where they are. */
export function $ungroupPictures(key: NodeKey): number {
  const keys = $groupKeys(key);
  keys.forEach((k) => { const n = $getNodeByKey(k); if ($isImageNode(n)) n.setGroup(''); });
  const sel = $createNodeSelection();
  sel.add(key);
  $setSelection(sel);
  return keys.length;
}

/** Opens a picture's link in a new tab (web, email and phone links only). */
export function followPictureLink(link: string): void {
  if (/^(https?:|mailto:|tel:)/i.test(link)) window.open(link, '_blank', 'noopener,noreferrer');
}

export const OPEN_PICTURE_LINK_EVENT = 'kaiwriter:open-picture-link';

/** Opens the Hyperlink window for a picture (the window lives in ImagesPlugin). */
export function openPictureLink(key: string): void {
  window.dispatchEvent(new CustomEvent(OPEN_PICTURE_LINK_EVENT, { detail: { key } }));
}

