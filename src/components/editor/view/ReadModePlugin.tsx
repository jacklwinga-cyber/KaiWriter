import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { BookOpen, PencilLine } from 'lucide-react';
import { useEditorPreferences } from '../../../contexts/useEditorPreferences';

/**
 * Read Mode locks typing on screen only. It leaves Lexical's own editable flag
 * alone, so saving, conflict locks and the read-only lock keep working as before.
 */
export function ReadModePlugin() {
  const [editor] = useLexicalComposerContext();
  const { viewMode } = useEditorPreferences();
  const reading = viewMode === 'read';

  useEffect(() => {
    if (!reading) return;
    const apply = (root: HTMLElement | null) => {
      if (!root) return;
      root.contentEditable = 'false';
      root.setAttribute('aria-readonly', 'true');
    };
    apply(editor.getRootElement());
    const offRoot = editor.registerRootListener((root) => apply(root));
    const offEditable = editor.registerEditableListener(() => apply(editor.getRootElement()));
    return () => {
      offRoot();
      offEditable();
      const root = editor.getRootElement();
      if (root) {
        root.contentEditable = editor.isEditable() ? 'true' : 'false';
        root.removeAttribute('aria-readonly');
      }
    };
  }, [editor, reading]);

  return null;
}

export function ReadModeBar() {
  const { viewMode, setViewMode } = useEditorPreferences();
  if (viewMode !== 'read') return null;
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 16px', fontSize: 13, background: 'var(--accent-light)', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-color, rgba(0,0,0,.08))' }}>
      <BookOpen size={15} aria-hidden />
      <span>Read Mode — editing is paused.</span>
      <button type="button" onClick={() => setViewMode('print')}
        style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 6, border: '1px solid var(--accent-primary)', background: 'var(--accent-primary)', color: 'var(--on-accent)', fontFamily: 'inherit', fontSize: 12, cursor: 'pointer' }}>
        <PencilLine size={14} aria-hidden /><span>Edit Document</span>
      </button>
    </div>
  );
}
