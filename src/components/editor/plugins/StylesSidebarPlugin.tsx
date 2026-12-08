/**
 * Styles pane, as in Word: every style in the document with a preview; click
 * to apply. Each style can be modified, updated to match the selection,
 * restored (built-ins) or deleted (custom styles). New styles, and Clear
 * formatting. (Themes are on the Design tab.)
 */
import { useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { MoreVertical, Plus, X } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { newStyleId, resolveStyle, stylePropsToCss, type StyleDef } from '../../../lib/documentStyles';
import { $getSelection, $isRangeSelection, $isTextNode } from 'lexical';
import { $blockAtSelection, $formattingAtSelection, APPLY_STYLE_COMMAND } from '../styles/styleState';
import { $setBlockStyle } from '../paragraphStyleState';
import { StyleDialog } from '../styles/StyleDialog';
import { cssToReact } from '../styles/cssToReact';
import {
  deleteStyleDef,
  inheritedProps,
  previewLook,
  resetStyleDef,
  saveStyleDef,
  updateStyleToMatch,
  useDocumentStyles,
} from '../styles/useDocumentStyles';

export function StylesSidebarPlugin({ onClose }: { onClose?: () => void }) {
  const [editor] = useLexicalComposerContext();
  const { sheet, currentId } = useDocumentStyles(editor);
  const [dialog, setDialog] = useState<{ def: StyleDef; isNew: boolean } | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const current = currentId ? sheet.byId.get(currentId) : null;

  const apply = (id: string) => {
    editor.dispatchCommand(APPLY_STYLE_COMMAND, id);
    editor.focus();
  };

  const newStyle = () => {
    const base = current ?? sheet.byId.get('Normal')!;
    // Starts from the selection's own formatting, as Word's "Create a Style" does.
    const props = editor.getEditorState().read(() => $formattingAtSelection({}));
    const inherited = resolveStyle(sheet, base.id);
    for (const k of Object.keys(props) as (keyof typeof props)[]) if (props[k] === inherited[k]) delete props[k];
    setDialog({
      isNew: true,
      def: { id: '', name: '', block: base.block, basedOn: base.id, next: null, props, builtIn: false },
    });
  };

  /** Clear Formatting, as in Word: Normal style, no character formatting. */
  const clearFormatting = () => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      for (const node of selection.getNodes()) {
        if ($isTextNode(node)) { node.setFormat(0); node.setStyle(''); }
      }
      const block = $blockAtSelection();
      if (block) { $setBlockStyle(block, ''); block.setFormat(''); }
    });
    editor.dispatchCommand(APPLY_STYLE_COMMAND, 'Normal');
    editor.focus();
  };

  const menuItem: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 };

  return (
    <div className={styles.stylesPane}>
      <div className={styles.paneHeader}>
        <span>Styles</span>
        <button type="button" aria-label="Close styles" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={16} /></button>
      </div>
      <div className={styles.paneContent}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <button type="button" className={styles.toolbarBtn} style={{ border: '1px solid var(--border-color)', flex: 1, gap: 4, whiteSpace: 'nowrap' }} onClick={newStyle}>
            <Plus size={14} /> New style…
          </button>
          <button type="button" className={styles.toolbarBtn} style={{ border: '1px solid var(--border-color)', flex: 1 }} onClick={clearFormatting}
            title="Clear the selection's formatting and paragraph style">
            Clear
          </button>
        </div>
        <div style={{ color: 'var(--text-secondary)', marginBottom: 8, fontSize: 12 }}>
          Current style: <strong style={{ color: 'var(--text-primary)' }}>{current?.name ?? '—'}</strong>
        </div>
        <div role="list" aria-label="Styles">
          {sheet.styles.filter((s) => s.id !== 'ListParagraph').map((s) => {
            const look = previewLook(resolveStyle(sheet, s.id));
            const preview = cssToReact(stylePropsToCss({ ...look, sizePt: look.sizePt ? Math.min(Math.max(look.sizePt, 9), 16) : undefined, spaceBeforePt: undefined, spaceAfterPt: undefined, indentLeftPt: undefined, firstLinePt: undefined, lineHeight: undefined, align: undefined }));
            return (
              <div key={s.id} role="listitem" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => apply(s.id)}
                  className={`${styles.styleItem} ${s.id === currentId ? styles.styleItemActive : ''}`}
                  aria-current={s.id === currentId ? 'true' : undefined}
                  style={{ flex: 1, textAlign: 'left', border: 'none', background: undefined, color: 'inherit', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                  <span style={preview}>{s.name}</span>
                </button>
                <button type="button" aria-label={`${s.name} options`} aria-haspopup="menu" aria-expanded={menuFor === s.id}
                  onClick={() => setMenuFor((m) => (m === s.id ? null : s.id))}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: 4 }}>
                  <MoreVertical size={14} />
                </button>
                {menuFor === s.id && (
                  <div role="menu" aria-label={`${s.name} options`} style={{ position: 'absolute', right: 0, top: '100%', zIndex: 50, minWidth: 210, padding: 4, background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.2)' }}
                    onMouseLeave={() => setMenuFor(null)}>
                    <button type="button" role="menuitem" style={menuItem} onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { setMenuFor(null); updateStyleToMatch(editor, sheet, s.id); }}>Update {s.name} to match selection</button>
                    <button type="button" role="menuitem" style={menuItem}
                      onClick={() => { setMenuFor(null); setDialog({ def: s, isNew: false }); }}>Modify…</button>
                    {s.builtIn ? (
                      <button type="button" role="menuitem" style={menuItem}
                        onClick={() => { setMenuFor(null); resetStyleDef(editor, s.id); }}>Restore original</button>
                    ) : (
                      <button type="button" role="menuitem" style={menuItem}
                        onClick={() => { setMenuFor(null); deleteStyleDef(editor, s.id); }}>Delete {s.name}</button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {dialog && (
        <StyleDialog
          sheet={sheet}
          initial={dialog.def}
          isNew={dialog.isNew}
          inherited={(basedOn) => inheritedProps(sheet, basedOn)}
          onClose={() => setDialog(null)}
          onSave={(def) => {
            const id = dialog.isNew ? newStyleId(sheet, def.name) : def.id;
            saveStyleDef(editor, { ...def, id });
            setDialog(null);
            if (dialog.isNew) apply(id);
          }}
        />
      )}
    </div>
  );
}
