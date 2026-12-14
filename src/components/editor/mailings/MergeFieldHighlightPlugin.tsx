import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useMailMerge } from '../../../lib/mailMergeStore';

const NAME = 'kw-merge-field';
type HighlightRegistry = { set(name: string, h: unknown): void; delete(name: string): void };
type HighlightCtor = new (...ranges: Range[]) => unknown;

/** Mailings ▸ Highlight Merge Fields: shades every {{field}} on screen, as Word does. The text itself is untouched. */
export function MergeFieldHighlightPlugin() {
  const [editor] = useLexicalComposerContext();
  const { highlight } = useMailMerge();
  useEffect(() => {
    const registry = (globalThis.CSS as unknown as { highlights?: HighlightRegistry } | undefined)?.highlights;
    const Highlight = (globalThis as unknown as { Highlight?: HighlightCtor }).Highlight;
    if (!highlight || !registry || !Highlight) return;
    const paint = () => {
      const root = editor.getRootElement();
      if (!root) return;
      const ranges: Range[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node && ranges.length < 2000; node = walker.nextNode()) {
        const text = node.nodeValue ?? '';
        for (const m of text.matchAll(/\{\{[^{}]+\}\}/g)) {
          const r = document.createRange();
          r.setStart(node, m.index ?? 0);
          r.setEnd(node, (m.index ?? 0) + m[0].length);
          ranges.push(r);
        }
      }
      registry.set(NAME, new Highlight(...ranges));
    };
    paint();
    // Lexical treats a value returned by a listener as its clean-up, so return nothing.
    const off = editor.registerUpdateListener(() => { requestAnimationFrame(paint); });
    return () => { off(); registry.delete(NAME); };
  }, [editor, highlight]);
  return null;
}
