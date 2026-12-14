/** An equation drawn with KaTeX; click it to edit the LaTeX with a live preview. */
import { focusThen } from '../focusThen';
import { useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, type NodeKey } from 'lexical';
import 'katex/dist/katex.min.css';
import './equations.css';
import { EQUATION_PIECES, insertPiece } from '../../../lib/equationTemplates';
import { latexToExpression } from '../../../lib/equationCalc';
import { renderLatex, useKatex } from './katexLoader';
import { clearActiveEquation, equationsToOpen, EQUATION_TOOL_ATTR, setActiveEquation } from './equationBus';
import { answerLatex, calculateExpression } from './calculate';
import { $isEquationNode } from './EquationNode';

export function EquationView({ nodeKey, latex, display }: { nodeKey: NodeKey; latex: string; display: boolean }) {
  const [editor] = useLexicalComposerContext();
  const katex = useKatex();
  const [open, setOpen] = useState(() => equationsToOpen.has(nodeKey) && editor.isEditable());
  const [draft, setDraft] = useState(latex);
  const [asDisplay, setAsDisplay] = useState(display);
  const [message, setMessage] = useState('');
  const box = useRef<HTMLSpanElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const draftRef = useRef(draft);
  useEffect(() => { equationsToOpen.delete(nodeKey); }, [nodeKey]);

  const save = (value: string, disp: boolean) => editor.update(() => {
    const node = $getNodeByKey(nodeKey);
    if (!$isEquationNode(node)) return;
    if (node.getLatex() !== value) node.setLatex(value);
    if (node.isDisplay() !== disp) node.setDisplay(disp);
  });
  const close = (refocus = true) => {
    save(draftRef.current, asDisplay);
    setOpen(false);
    setMessage('');
    if (refocus) window.setTimeout(() => focusThen(editor, () => editor.update(() => { $getNodeByKey(nodeKey)?.selectNext(0, 0); })), 0);
  };
  const begin = () => {
    if (!editor.isEditable() || open) return;
    setDraft(latex); draftRef.current = latex; setAsDisplay(display); setMessage(''); setOpen(true);
  };

  const addPiece = (piece: string) => {
    const el = area.current;
    const current = draftRef.current;
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    const next = insertPiece(current, start, end, piece);
    setDraft(next.text);
    draftRef.current = next.text;
    window.setTimeout(() => { el?.focus(); el?.setSelectionRange(next.caret, next.caret); }, 0);
  };
  const calculate = async () => {
    const expression = latexToExpression(draftRef.current);
    if (!expression) { setMessage('Calculate works out arithmetic with numbers, for example \\frac{3}{4} + 2^{3}. This equation has letters or structures it cannot work out.'); return; }
    setMessage('Calculating…');
    try {
      const { answer } = await calculateExpression(expression);
      const base = draftRef.current.replace(/\s*=\s*$/, '');
      const next = `${base} = ${answerLatex(answer)}`;
      setDraft(next); draftRef.current = next; setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not work this out.');
    }
  };

  // While open, the Mathematics tab's structures and symbols go into this equation.
  useEffect(() => {
    if (!open) { clearActiveEquation(nodeKey); return; }
    setActiveEquation({ key: nodeKey, insert: addPiece, display: asDisplay, setDisplay: setAsDisplay, calculate: () => { void calculate(); } });
    return () => clearActiveEquation(nodeKey);
    // The helpers read the draft from a ref, so only these change what the tab needs.
  }, [open, asDisplay, nodeKey]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (box.current?.contains(target) || target?.closest?.(`[${EQUATION_TOOL_ATTR}]`)) return;
      close(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  });

  const shown = katex && latex ? renderLatex(katex, latex, display) : null;
  const preview = katex && open && draft ? renderLatex(katex, draft, asDisplay) : null;
  return (
    <span ref={box} style={{ position: 'relative', display: display ? 'block' : 'inline-block' }}>
      <span
        role="button"
        tabIndex={0}
        className="kw-eq"
        data-open={open}
        aria-label={`Equation: ${latex || 'empty'}`}
        title={editor.isEditable() ? 'Equation: click to edit' : undefined}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); begin(); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); begin(); } }}
        style={{ display: display ? 'block' : 'inline-block', textAlign: display ? 'center' : undefined }}
      >
        {!latex ? <span className="kw-eq-empty">Type equation here.</span>
          : shown ? <span dangerouslySetInnerHTML={{ __html: shown }} />
            : <code>{latex}</code>}
      </span>
      {open && (
        <span className="kw-eq-pop" role="dialog" aria-label="Equation" contentEditable={false}
          onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onBeforeInput={(e) => e.stopPropagation()}
          onPaste={(e) => e.stopPropagation()} onCopy={(e) => e.stopPropagation()} onCut={(e) => e.stopPropagation()}>
          <strong style={{ display: 'block', marginBottom: 6 }}>Equation</strong>
          <span className="kw-eq-pieces">
            {EQUATION_PIECES.map((p) => (
              <button key={p.title} type="button" title={p.title} aria-label={p.title} onClick={() => addPiece(p.latex)}>{p.label}</button>
            ))}
          </span>
          <textarea
            ref={area}
            autoFocus
            aria-label="Equation in LaTeX"
            spellCheck={false}
            value={draft}
            placeholder="e.g. x = \frac{-b \pm \sqrt{b^2-4ac}}{2a}"
            onChange={(e) => { setDraft(e.target.value); draftRef.current = e.target.value; setMessage(''); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); close(); }
            }}
          />
          <span className="kw-eq-preview" aria-live="polite">
            {draft ? (preview ? <span dangerouslySetInnerHTML={{ __html: preview }} /> : 'Loading…') : <span className="kw-eq-empty">Preview</span>}
          </span>
          {message && <span className="kw-eq-msg" role="status">{message}</span>}
          <span className="kw-eq-actions">
            <label style={{ display: 'flex', gap: 4, alignItems: 'center', marginRight: 'auto' }}>
              <input type="checkbox" checked={asDisplay} onChange={(e) => setAsDisplay(e.target.checked)} /> On its own line
            </label>
            <button type="button" title="Work out the arithmetic and add “= answer”" onClick={() => { void calculate(); }}>= Calculate</button>
            <button type="button" onClick={() => editor.update(() => { $getNodeByKey(nodeKey)?.remove(); })}>Delete</button>
            <button type="button" onClick={() => close()}>Done</button>
          </span>
          <span className="kw-eq-note">More structures and symbols are on the Mathematics tab. Ctrl+Enter or Esc closes.</span>
        </span>
      )}
    </span>
  );
}
