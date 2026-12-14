/**
 * The Mathematics tab's equation tools, as in Word's Equation tab: new
 * equations, symbols and structures (they go into the equation being edited,
 * or start a new one), display or inline, and Calculate.
 */
import { focusThen } from '../focusThen';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Calculator, ChevronDown, Equal, TextCursorInput } from 'lucide-react';
import { useState } from 'react';
import { EQUATION_STRUCTURES, SYMBOL_GROUPS, type EquationItem } from '../../../lib/equationTemplates';
import { Dropdown } from '../ribbon/RibbonDropdown';
import { EquationMenu } from './EquationMenu';
import { INSERT_EQUATION_COMMAND } from './EquationNode';
import { getActiveEquation, useActiveEquation } from './equationBus';
import { renderLatex, useKatex } from './katexLoader';
import './equations.css';

const QUICK_SYMBOLS = SYMBOL_GROUPS[0].items.slice(0, 20);
/** What a structure looks like in its menu: empty boxes where things go. */
const looks = (latex: string) => latex.replace('□', '\\square').replace(/\{\}/g, '{\\square}');

function Item({ item, onPick, big }: { item: EquationItem; onPick: (latex: string) => void; big?: boolean }) {
  const katex = useKatex();
  let html: string | null = null;
  if (katex && big) { try { html = renderLatex(katex, looks(item.latex), false); } catch { html = null; } }
  return (
    <button type="button" className={big ? 'kw-mt-structure' : 'kw-mt-symbol'} title={item.title} aria-label={item.title}
      onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(item.latex)}>
      {html ? <span dangerouslySetInnerHTML={{ __html: html }} /> : item.label}
    </button>
  );
}

export function EquationTools({ disabled = false }: { disabled?: boolean }) {
  const [editor] = useLexicalComposerContext();
  const active = useActiveEquation();
  const [group, setGroup] = useState(0);
  /** Into the open equation, else a new equation (on its own line) holding it. */
  const put = (latex: string) => {
    const current = getActiveEquation();
    if (current) { current.insert(latex); return; }
    if (disabled) return;
    focusThen(editor, () => editor.dispatchCommand(INSERT_EQUATION_COMMAND, { latex: latex.replace('□', ''), display: true }));
  };
  return (
    <>
      <div className="kw-mt-group" role="group" aria-label="Tools">
        <EquationMenu disabled={disabled} />
        <div className="kw-mt-stack">
          <button type="button" className="kw-mt-small" aria-pressed={active?.display === true} disabled={!active}
            title="Show the equation on its own line, centred" onMouseDown={(e) => e.preventDefault()} onClick={() => active?.setDisplay(true)}>
            <Equal size={14} aria-hidden /> Display
          </button>
          <button type="button" className="kw-mt-small" aria-pressed={active?.display === false} disabled={!active}
            title="Show the equation in the line of text" onMouseDown={(e) => e.preventDefault()} onClick={() => active?.setDisplay(false)}>
            <TextCursorInput size={14} aria-hidden /> Inline
          </button>
        </div>
      </div>
      <div className="kw-mt-group" role="group" aria-label="Symbols">
        <div className="kw-mt-symbols">
          {QUICK_SYMBOLS.map((item) => <Item key={item.title} item={item} onPick={put} />)}
        </div>
        <Dropdown small label="More" icon={<ChevronDown size={12} aria-hidden />} title="All symbols, by category">{(close) => (
          <div style={{ width: 380 }}>
            <div role="tablist" aria-label="Symbol categories" className="kw-mt-tabs">
              {SYMBOL_GROUPS.map((g, i) => <button key={g.name} type="button" role="tab" aria-selected={group === i} onMouseDown={(e) => e.preventDefault()} onClick={() => setGroup(i)}>{g.name}</button>)}
            </div>
            <div className="kw-mt-symbols kw-mt-symbols-all" role="tabpanel" aria-label={SYMBOL_GROUPS[group].name}>
              {SYMBOL_GROUPS[group].items.map((item) => <Item key={item.title} item={item} onPick={(l) => { put(l); close(); }} />)}
            </div>
          </div>
        )}</Dropdown>
      </div>
      <div className="kw-mt-group" role="group" aria-label="Structures">
        {EQUATION_STRUCTURES.map((s) => (
          <Dropdown key={s.name} label={s.name} caption={s.name.includes(' ') ? <>{s.name.split(' ')[0]}<br />{s.name.split(' ').slice(1).join(' ')}</> : undefined}
            icon={<span className="kw-mt-glyph" aria-hidden>{GLYPHS[s.name]}</span>} title={s.title}>{(close) => (
            <div role="menu" aria-label={s.name} className="kw-mt-structures">
              {s.items.map((item) => <Item key={item.title} big item={item} onPick={(l) => { put(l); close(); }} />)}
            </div>
          )}</Dropdown>
        ))}
      </div>
      <div className="kw-mt-group" role="group" aria-label="Calculate">
        <button type="button" className="kw-mt-large" disabled={!active} title={active ? 'Work out the arithmetic in this equation and add “= answer”' : 'Click an equation first'}
          onMouseDown={(e) => e.preventDefault()} onClick={() => active?.calculate()}>
          <Calculator size={24} aria-hidden /><span>Calculate</span>
        </button>
      </div>
    </>
  );
}

const GLYPHS: Record<string, string> = {
  Fraction: 'x⁄y', Script: 'eˣ', Radical: 'ⁿ√x', Integral: '∫', 'Large Operator': '∑', Bracket: '{()}',
  Function: 'sinθ', Accent: 'ä', 'Limit and Log': 'lim', Operator: '≜', Matrix: '[⋮]',
};
