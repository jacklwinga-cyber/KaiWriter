/** An equation drawn with KaTeX; click it to edit the LaTeX with a live preview. */
import { useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, type NodeKey } from 'lexical';
import 'katex/dist/katex.min.css';
import { EQUATION_PIECES, insertPiece } from '../../../lib/equationTemplates';
import { renderLatex, useKatex } from './katexLoader';
import { equationsToOpen } from './equationOpen';
import { $isEquationNode } from './EquationNode';
import styles from '../references/references.module.css';

export function EquationView({ nodeKey, latex, display }: { nodeKey: NodeKey; latex: string; display: boolean }) {
  const [editor] = useLexicalComposerContext();
  const katex = useKatex();
  const [open, setOpen] = useState(() => equationsToOpen.has(nodeKey));
  const [draft, setDraft] = useState(latex);
  const [asDisplay, setAsDisplay] = useState(display);
  const box = useRef<HTMLSpanElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { equationsToOpen.delete(nodeKey); }, [nodeKey]);

  const save = (value: string, disp: boolean) => editor.update(() => {
    const node = $getNodeByKey(nodeKey);
    if (!$isEquationNode(node)) return;
    if (node.getLatex() !== value) node.setLatex(value);
    if (node.isDisplay() !== disp) node.setDisplay(disp);
  });
  const close = () => {
    save(draft, asDisplay);
    setOpen(false);
    window.setTimeout(() => editor.focus(() => editor.update(() => { $getNodeByKey(nodeKey)?.selectNext(0, 0); })), 0);
  };
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) { save(draft, asDisplay); setOpen(false); } };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  });

  const addPiece = (piece: string) => {
    const el = area.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    const next = insertPiece(draft, start, end, piece);
    setDraft(next.text);
    window.setTimeout(() => { el?.focus(); el?.setSelectionRange(next.caret, next.caret); }, 0);
  };

  const shown = katex ? renderLatex(katex, latex, display) : null;
  const preview = katex && open ? renderLatex(katex, draft, asDisplay) : null;
  return (
    <span ref={box} style={{ position: 'relative', display: display ? 'block' : 'inline-block' }}>
      <span
        role="button"
        tabIndex={0}
        className={styles.equation}
        aria-label={`Equation: ${latex || 'empty'}`}
        title="Equation: click to edit"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (!open) { setDraft(latex); setAsDisplay(display); setOpen(true); } }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setDraft(latex); setAsDisplay(display); setOpen(true); } }}
        style={{ display: display ? 'block' : 'inline-block', textAlign: display ? 'center' : undefined }}
      >
        {!latex ? <span className={styles.equationEmpty}>Type equation here.</span>
          : shown ? <span dangerouslySetInnerHTML={{ __html: shown }} />
            : <code>{latex}</code>}
      </span>
      {open && (
        <span className={styles.notePopover} role="dialog" aria-label="Equation" contentEditable={false} style={{ top: '100%', left: 0, width: 420 }}
          onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onBeforeInput={(e) => e.stopPropagation()}>
          <strong style={{ display: 'block', marginBottom: 6 }}>Equation</strong>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginBottom: 6 }}>
            {EQUATION_PIECES.map((p) => (
              <button key={p.title} type="button" title={p.title} aria-label={p.title} onClick={() => addPiece(p.latex)} style={{ minWidth: 30 }}>{p.label}</button>
            ))}
          </span>
          <textarea
            ref={area}
            autoFocus
            aria-label="Equation in LaTeX"
            spellCheck={false}
            value={draft}
            placeholder="e.g. x = \frac{-b \pm \sqrt{b^2-4ac}}{2a}"
            style={{ fontFamily: 'monospace' }}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); close(); }
            }}
          />
          <span className={styles.equationPreview} aria-live="polite">
            {draft ? (preview ? <span dangerouslySetInnerHTML={{ __html: preview }} /> : 'Loading…') : <span className={styles.equationEmpty}>Preview</span>}
          </span>
          <span style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ display: 'flex', gap: 4, alignItems: 'center', marginRight: 'auto' }}>
              <input type="checkbox" checked={asDisplay} onChange={(e) => setAsDisplay(e.target.checked)} /> On its own line
            </label>
            <button type="button" onClick={() => editor.update(() => { $getNodeByKey(nodeKey)?.remove(); })}>Delete</button>
            <button type="button" onClick={close}>Done</button>
          </span>
        </span>
      )}
    </span>
  );
}
