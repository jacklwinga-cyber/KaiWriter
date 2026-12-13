/**
 * Keeps table formula results up to date: after any edit (as a spreadsheet would) and on F9
 * (Word's Update Field). Results are shaded like Word's field shading.
 */
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister } from '@lexical/utils';
import { COMMAND_PRIORITY_LOW, KEY_DOWN_COMMAND, TextNode, $getNodeByKey, $isTextNode } from 'lexical';
import { $formulaResult, $getFormulaField, $recalculateFormulas } from './formulaField';

const TAG = 'kw-formula';

export function FormulaFieldsPlugin(): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    const fields = new Set<string>();
    const recalc = (history: boolean) => {
      if (!fields.size || !editor.isEditable()) return;
      // Only start an update when a result is out of date, so this never loops.
      let stale = false;
      editor.getEditorState().read(() => {
        for (const key of fields) {
          const node = $getNodeByKey(key);
          if (!$isTextNode(node)) continue;
          const field = $getFormulaField(node);
          const now = field && $formulaResult(node, field);
          if (now !== null && now !== undefined && now !== node.getTextContent()) { stale = true; break; }
        }
      });
      if (stale) editor.update(() => { $recalculateFormulas(fields); }, { tag: history ? TAG : ['history-merge', TAG] });
    };
    return mergeRegister(
      editor.registerMutationListener(TextNode, (mutations) => {
        editor.getEditorState().read(() => {
          for (const [key, kind] of mutations) {
            if (kind === 'destroyed') { fields.delete(key); continue; }
            const node = $getNodeByKey(key);
            const isField = !!node && !!$getFormulaField(node);
            if (isField) fields.add(key); else fields.delete(key);
            const dom = editor.getElementByKey(key);
            if (dom) {
              if (isField) { dom.dataset.kwField = 'formula'; dom.title = 'Formula field: updates as the table changes (F9 updates it now)'; }
              else if (dom.dataset.kwField) { delete dom.dataset.kwField; dom.removeAttribute('title'); }
            }
          }
        });
      }, { skipInitialization: false }),
      editor.registerUpdateListener(({ tags, dirtyElements, dirtyLeaves }) => {
        if (tags.has(TAG) || !fields.size || (dirtyElements.size === 0 && dirtyLeaves.size === 0)) return;
        // After the current update has finished.
        queueMicrotask(() => recalc(false));
      }),
      editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
        if (event.key !== 'F9' || event.ctrlKey || event.metaKey || event.altKey) return false;
        event.preventDefault();
        recalc(true);
        return true;
      }, COMMAND_PRIORITY_LOW),
    );
  }, [editor]);
  return null;
}
