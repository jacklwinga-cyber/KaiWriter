/** Insert ▸ Equation: a new equation (Alt+=) or one of Word's built-in equations. */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Sigma } from 'lucide-react';
import { Dropdown } from '../ribbon/PageBackgroundMenus';
import { BUILT_IN_EQUATIONS } from '../../../lib/equationTemplates';
import { INSERT_EQUATION_COMMAND } from './EquationNode';
import { renderLatex, useKatex } from './katexLoader';

const item: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', border: 0, background: 'none', color: 'inherit', cursor: 'pointer', borderRadius: 6, fontSize: 13 };

export function EquationMenu() {
  const [editor] = useLexicalComposerContext();
  const katex = useKatex();
  return (
    <Dropdown label="Equation" icon={<Sigma size={24} style={{ color: 'var(--brand-primary)' }} />}>
      {(close) => (
        <div style={{ width: 360, maxHeight: 420, overflowY: 'auto' }}>
          <button type="button" style={{ ...item, fontWeight: 600 }} onMouseDown={(e) => e.preventDefault()}
            onClick={() => { editor.dispatchCommand(INSERT_EQUATION_COMMAND, { latex: '', display: true }); close(); }}>Insert New Equation (Alt+=)</button>
          <button type="button" style={item} onMouseDown={(e) => e.preventDefault()}
            onClick={() => { editor.dispatchCommand(INSERT_EQUATION_COMMAND, { latex: '', display: false }); close(); }}>Insert equation in the line of text</button>
          <div style={{ fontSize: 11, opacity: 0.7, padding: '8px 10px 2px' }}>Built-In</div>
          {BUILT_IN_EQUATIONS.map((eq) => (
            <button key={eq.name} type="button" style={item} title={eq.latex} onMouseDown={(e) => e.preventDefault()}
              onClick={() => { editor.dispatchCommand(INSERT_EQUATION_COMMAND, { latex: eq.latex, display: true }); close(); }}>
              <span style={{ display: 'block', fontSize: 12, opacity: 0.75 }}>{eq.name}</span>
              {katex ? <span style={{ display: 'block', overflowX: 'hidden' }} dangerouslySetInnerHTML={{ __html: renderLatex(katex, eq.latex, false) }} /> : <code>{eq.latex}</code>}
            </button>
          ))}
        </div>
      )}
    </Dropdown>
  );
}
