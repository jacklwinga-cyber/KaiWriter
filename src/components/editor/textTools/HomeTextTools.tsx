/** Home tab extras: Format Painter, Change Case and the Font dialog launcher. */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { CaseSensitive, Paintbrush, Type } from 'lucide-react';
import { Dropdown } from '../ribbon/RibbonDropdown';
import { CHANGE_CASE_COMMAND, FORMAT_PAINTER_COMMAND, usePainterState } from './formatPainter';
import { CASE_MODES } from './textCase';
import { OPEN_FONT_DIALOG_COMMAND } from './fontSettings';
import styles from '../../layout/MainLayout.module.css';

const menuItem: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 };

export function FormatPainterButton() {
  const [editor] = useLexicalComposerContext();
  const painter = usePainterState();
  return (
    <button type="button" className={`${styles.toolbarBtn} ${painter.active ? styles.toolbarBtnActive : ''}`}
      title="Format Painter: copy formatting, then select text to apply it. Double-click to keep it on (Esc to stop)."
      aria-label="Format Painter" aria-pressed={painter.active} data-caption="Painter"
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail <= 1) editor.dispatchCommand(FORMAT_PAINTER_COMMAND, { sticky: false }); }}
      onDoubleClick={() => editor.dispatchCommand(FORMAT_PAINTER_COMMAND, { sticky: true })}>
      <Paintbrush size={14} />
    </button>
  );
}

export function ChangeCaseMenu() {
  const [editor] = useLexicalComposerContext();
  return (
    <Dropdown small label="Case" icon={<CaseSensitive size={14} aria-hidden />} title="Change Case (Shift+F3)">
      {(close) => (
        <div role="menu" aria-label="Change Case">
          {CASE_MODES.map(({ mode, label }) => (
            <button key={mode} type="button" role="menuitem" style={menuItem} onMouseDown={(e) => e.preventDefault()}
              onClick={() => { close(); editor.dispatchCommand(CHANGE_CASE_COMMAND, mode); }}>{label}</button>
          ))}
        </div>
      )}
    </Dropdown>
  );
}

export function FontDialogButton() {
  const [editor] = useLexicalComposerContext();
  return (
    <button type="button" className={styles.toolbarBtn} title="Font: effects, small caps, all caps and character spacing (Ctrl+D)"
      aria-label="Font settings" data-caption="Font…" onMouseDown={(e) => e.preventDefault()}
      onClick={() => editor.dispatchCommand(OPEN_FONT_DIALOG_COMMAND, undefined)}>
      <Type size={14} />
    </button>
  );
}
