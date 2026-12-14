import { layoutText, type Measure } from '../../lib/design/render';
import type { TextNode } from '../../lib/design/model';

/** Fits a text node's height to its lines. */
export function fitText(n: TextNode, measure: Measure): TextNode {
  const h = layoutText(n, measure).height;
  return Math.abs(h - n.h) > 0.01 ? { ...n, h } : n;
}
