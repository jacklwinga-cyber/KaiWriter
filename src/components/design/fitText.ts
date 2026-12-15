import { cssFont, layoutText, verticalLayout, type Measure } from '../../lib/design/render';
import type { TextNode } from '../../lib/design/model';
import { scaleRunSizes } from '../../lib/design/richText';

/**
 * Fits a text node's box to its text: the height follows the lines (or, with auto-fit, the
 * font size changes so the text fills the box); vertical and curved text size their own box.
 */
export function fitText(n: TextNode, measure: Measure): TextNode {
  if (n.vertical && !n.textPath) {
    const v = verticalLayout(n);
    const w = Math.max(1, v.cols.length) * v.adv, h = Math.max(1, ...v.cols.map((c) => c.length)) * v.step;
    return Math.abs(w - n.w) > 0.01 || Math.abs(h - n.h) > 0.01 ? { ...n, w, h } : n;
  }
  if (n.textPath?.kind === 'arc') {
    const h = n.fontSize * 1.25 + Math.abs(Math.max(-100, Math.min(100, n.textPath.bend)) / 100) * (n.w / 2);
    return Math.abs(h - n.h) > 0.01 ? { ...n, h } : n;
  }
  if (n.textPath) return n;
  if (n.autoFit) {
    // The largest size (to 0.1 pt) whose lines fit the box without breaking words.
    const words = n.text.split(/\s+/).filter(Boolean);
    // Mixed sizes grow and shrink with the box's own size, keeping their proportions.
    const at = (s: number): TextNode => ({ ...n, fontSize: s, runs: scaleRunSizes(n.runs, s / n.fontSize) });
    const fits = (s: number) => layoutText(at(s), measure).height <= n.h + 0.01;
    const wordsWhole = (s: number) => words.every((w) => measure(n.transform === 'uppercase' ? w.toUpperCase() : w, cssFont({ ...n, fontSize: s }), n.letterSpacing) <= n.w + 0.01);
    let lo = 1, hi = 2000;
    for (let i = 0; i < 28; i++) { const mid = (lo + hi) / 2; if (fits(mid) && wordsWhole(mid)) lo = mid; else hi = mid; }
    const size = Math.floor(lo * 10) / 10;
    return Math.abs(size - n.fontSize) > 0.05 ? at(size) : n;
  }
  const h = layoutText(n, measure).height;
  return Math.abs(h - n.h) > 0.01 ? { ...n, h } : n;
}
