/** Layout ▸ Line Numbers: numbers each line in the left margin, as Word does (not tables). */
import { useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import type { LineNumbering } from '../../../lib/pageLayout';

interface Mark { top: number; left: number; height: number; n: number }

/** Where each line of a block sits on screen: one entry per distinct line box. */
function lineBoxes(block: HTMLElement): DOMRect[] {
  const range = document.createRange();
  range.selectNodeContents(block);
  const rects = Array.from(range.getClientRects()).filter((r) => r.height > 0 && r.width > 0).sort((a, b) => a.top - b.top);
  // A page break marker sits on its own line inside the paragraph; Word does not number it.
  const skip = Array.from(block.querySelectorAll('.kw-page-break'), (e) => e.getBoundingClientRect());
  const lines: DOMRect[] = [];
  for (const r of rects) {
    if (skip.some((k) => (r.top + r.bottom) / 2 >= k.top - 1 && (r.top + r.bottom) / 2 <= k.bottom + 1)) continue;
    const last = lines[lines.length - 1];
    // Same line when this box's middle falls within the last line (inline spans, mixed font sizes).
    const middle = (r.top + r.bottom) / 2;
    if (last && middle > last.top && middle < last.bottom) continue;
    lines.push(r);
  }
  return lines.length ? lines : [block.getBoundingClientRect()];
}

export function LineNumbersPlugin({ mode }: { mode?: LineNumbering }) {
  const [editor] = useLexicalComposerContext();
  const [marks, setMarks] = useState<Mark[]>([]);
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mode) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = editor.getRootElement();
        const host = layer.current?.offsetParent as HTMLElement | null;
        if (!root || !host) return;
        const box = host.getBoundingClientRect();
        // Restart each page: pages are --page-min-height tall on screen.
        const pageHeight = parseFloat(getComputedStyle(root).getPropertyValue('--page-min-height')) || 0;
        const scale = host.offsetWidth ? box.width / host.offsetWidth : 1;
        const next: Mark[] = [];
        let n = 0, page = -1;
        for (const block of Array.from(root.children) as HTMLElement[]) {
          if (block.tagName === 'TABLE' || block.querySelector(':scope > table') || block.hasAttribute('data-lexical-decorator') || block.isContentEditable === false || block.getAttribute('contenteditable') === 'false' || (!block.textContent?.trim() && block.querySelector('.kw-page-break'))) continue;
          const blockLeft = block.getBoundingClientRect().left;
          for (const line of lineBoxes(block)) {
            const top = (line.top - box.top) / scale;
            const thisPage = mode === 'page' && pageHeight > 0 ? Math.floor(top / pageHeight) : 0;
            if (thisPage !== page) { page = thisPage; n = 0; }
            next.push({ top, height: line.height / scale, left: (blockLeft - box.left) / scale - 36, n: ++n });
          }
        }
        setMarks((prev) => (prev.length === next.length && prev.every((m, i) => m.top === next[i].top && m.left === next[i].left && m.n === next[i].n) ? prev : next));
      });
    };
    measure();
    const root = editor.getRootElement();
    const observer = new ResizeObserver(measure);
    if (root) observer.observe(root);
    const off = editor.registerUpdateListener(measure);
    return () => { off(); observer.disconnect(); cancelAnimationFrame(frame); };
  }, [editor, mode]);

  if (!mode) return null;
  return (
    <div ref={layer} aria-hidden="true" data-kw-line-numbers style={{ position: 'absolute', inset: 0, pointerEvents: 'none', userSelect: 'none' }}>
      {marks.map((m, i) => (
        <span key={i} style={{ position: 'absolute', top: m.top, left: m.left, width: 28, height: m.height, lineHeight: `${m.height}px`, textAlign: 'right', fontSize: 10, color: 'var(--text-muted, #8a94a6)', fontFamily: 'system-ui, sans-serif' }}>{m.n}</span>
      ))}
    </div>
  );
}
