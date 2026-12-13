/** Insert ▸ Equation: a new equation (Alt+=) or one of Word's built-in equations. */
import { focusThen } from '../focusThen';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Sigma } from 'lucide-react';
import { Dropdown } from '../ribbon/RibbonDropdown';
import { BUILT_IN_EQUATIONS } from '../../../lib/equationTemplates';
import { INSERT_EQUATION_COMMAND } from './EquationNode';
import { renderLatex, useKatex } from './katexLoader';

const item: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', border: 0, background: 'none', color: 'inherit', cursor: 'pointer', borderRadius: 6, fontSize: 13 };

export function EquationMenu({ small = false, disabled = false }: { small?: boolean; disabled?: boolean }) {
  const [editor] = useLexicalComposerContext();
  const katex = useKatex();
  const insert = (latex: string, display: boolean, close: () => void) => {
    close();
    focusThen(editor, () => editor.dispatchCommand(INSERT_EQUATION_COMMAND, { latex, display }));
  };
  return (
    <Dropdown small={small} label="Equation" disabled={disabled} icon={<Sigma size={small ? 14 : 24} aria-hidden />} title="Insert an equation (Alt+=)">
      {(close) => (
        <div role="menu" aria-label="Equation" style={{ width: 360, maxHeight: 440, overflowY: 'auto' }}>
          <button type="button" role="menuitem" style={{ ...item, fontWeight: 600 }} onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert('', true, close)}>Insert New Equation (Alt+=)</button>
          <button type="button" role="menuitem" style={item} onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert('', false, close)}>Insert equation in the line of text</button>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', padding: '8px 10px 2px', borderTop: '1px solid var(--border-color)', marginTop: 4 }}>Built-In</div>
          {BUILT_IN_EQUATIONS.map((eq) => (
            <button key={eq.name} type="button" role="menuitem" style={item} title={eq.latex} onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(eq.latex, true, close)}>
              <span style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)' }}>{eq.name}</span>
              {katex ? <span style={{ display: 'block', overflowX: 'hidden' }} dangerouslySetInnerHTML={{ __html: renderLatex(katex, eq.latex, false) }} /> : <code>{eq.latex}</code>}
            </button>
          ))}
        </div>
      )}
    </Dropdown>
  );
}
