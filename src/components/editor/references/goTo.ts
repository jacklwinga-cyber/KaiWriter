/** Moving the caret to a reference target and showing it. */
import { $getNodeByKey, $isDecoratorNode, $isElementNode, type LexicalEditor, type NodeKey } from 'lexical';
import { smooth } from '../../../lib/ui/motion';

export function goToNode(editor: LexicalEditor, key: NodeKey): boolean {
  let found = false;
  editor.update(() => {
    const node = $getNodeByKey(key);
    if (!node) return;
    found = true;
    if ($isElementNode(node)) node.selectStart();
    else if ($isDecoratorNode(node)) node.selectNext(0, 0);
  });
  const el = editor.getElementByKey(key);
  el?.scrollIntoView({ block: 'center', behavior: smooth() });
  if (el) {
    el.setAttribute('data-kw-flash', '');
    window.setTimeout(() => el.removeAttribute('data-kw-flash'), 1200);
  }
  return found;
}

/** Note ids whose editor should open as soon as they are shown (just inserted). */
export const notesToOpen = new Set<string>();
