/**
 * Styles pane, as in Word: every style in the document with a preview; click
 * to apply. Each style can be modified, updated to match the selection,
 * restored (built-ins) or deleted (custom styles). New styles, and the
 * document theme (heading and body fonts, accent colour).
 */
import { useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { MoreVertical, Plus, X } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { newStyleId, resolveStyle, stylePropsToCss, THEMES, type StyleDef, type ThemeKey } from '../../../lib/documentStyles';
import { $formattingAtSelection, APPLY_STYLE_COMMAND } from '../styles/styleState';
import { StyleDialog } from '../styles/StyleDialog';
import { cssToReact } from '../styles/cssToReact';
import {
  deleteStyleDef,
  inheritedProps,
  previewLook,
  resetStyleDef,
  saveStyleDef,
  setDocumentTheme,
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

  const menuItem: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 };

  return (
    <div className={styles.stylesPane}>
      <div className={styles.paneHeader}>
        <span>Styles</span>
        <button type="button" aria-label="Close styles" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={16} /></button>
      </div>
      <div className={styles.paneContent}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <button type="button" className={styles.toolbarBtn} style={{ border: '1px solid var(--border-color)', flex: 1, gap: 4 }} onClick={newStyle}>
            <Plus size={14} /> New style…
          </button>
        </div>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12, color: 'var(--text-secondary)', fontSize: 12 }}>
          Theme
          <select value={sheet.theme.key} onChange={(e) => setDocumentTheme(editor, e.target.value as ThemeKey)}
            style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
            {THEMES.map((t) => <option key={t.key} value={t.key}>{t.name}{t.headingFont ? ` (${t.headingFont} / ${t.bodyFont})` : ''}</option>)}
          </select>
        </label>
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
