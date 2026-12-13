/** Insert ▸ Equation and Alt+=: puts an equation at the cursor (on its own line, or in the text). */
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode, $getRoot, $getSelection, $insertNodes, $isElementNode, $isParagraphNode, $isRangeSelection,
  COMMAND_PRIORITY_EDITOR, COMMAND_PRIORITY_NORMAL, KEY_DOWN_COMMAND, type LexicalNode,
} from 'lexical';
import { $createEquationNode, INSERT_EQUATION_COMMAND } from './EquationNode';
import { equationsToOpen } from './equationBus';

function $topBlock(): LexicalNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const anchor = selection.anchor.getNode();
  return anchor.getTopLevelElement() ?? (anchor.getParent() === null ? null : anchor);
}

export function EquationPlugin(): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => mergeRegister(
    editor.registerCommand(INSERT_EQUATION_COMMAND, ({ latex, display }) => {
      if (!editor.isEditable()) return false;
      const equation = $createEquationNode(latex, display);
      equationsToOpen.add(equation.getKey());
      if (!display) {
        $insertNodes([equation]);
        return true;
      }
      // On its own line: in the current paragraph if it's empty, else in a new one after it.
      const block = $topBlock();
      if (block && $isParagraphNode(block) && block.getChildrenSize() === 0) {
        block.append(equation);
        block.setFormat('center');
      } else {
        const paragraph = $createParagraphNode().append(equation);
        paragraph.setFormat('center');
        if (block && $isElementNode(block)) block.insertAfter(paragraph);
        else $getRoot().append(paragraph);
        // Typing after the equation goes on in a normal paragraph.
        if (!paragraph.getNextSibling()) paragraph.insertAfter($createParagraphNode());
      }
      equation.selectNext(0, 0);
      return true;
    }, COMMAND_PRIORITY_EDITOR),
    editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
      // Alt+= : Insert New Equation (as in Word).
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.code !== 'Equal') return false;
      event.preventDefault();
      return editor.dispatchCommand(INSERT_EQUATION_COMMAND, { latex: '', display: true });
    }, COMMAND_PRIORITY_NORMAL),
  ), [editor]);
  return null;
}
