/** Insert tab commands: equations (Alt+= as in Word), date and time, horizontal line. */
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $getRoot,
  $insertNodes,
  $isElementNode,
  $isParagraphNode,
  COMMAND_PRIORITY_EDITOR,
  COMMAND_PRIORITY_NORMAL,
  KEY_DOWN_COMMAND,
} from 'lexical';
import { $createEquationNode, INSERT_EQUATION_COMMAND } from './EquationNode';
import { equationsToOpen } from './equationOpen';
import { $topBlock } from './topBlock';
import { $insertNodeToNearestRoot } from '@lexical/utils';
import { $createHorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { $createTextNode, $getSelection, $isRangeSelection } from 'lexical';
import { formatWordDate } from '../../../lib/dateFormat';
import { $createDateFieldNode } from './DateFieldNode';
import { INSERT_DATE_COMMAND, INSERT_LINE_COMMAND } from './insertCommands';

export function InsertPlugin(): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => mergeRegister(
    editor.registerCommand(INSERT_EQUATION_COMMAND, ({ latex, display }) => {
      const equation = $createEquationNode(latex, display);
      if (!latex) equationsToOpen.add(equation.getKey());
      if (!display) {
        $insertNodes([equation]);
        return true;
      }
      // On its own line: in the current paragraph if it's empty, else in a new one after it.
      const block = $topBlock();
      if (block && $isParagraphNode(block) && block.getTextContentSize() === 0 && block.getChildrenSize() === 0) {
        block.append(equation);
        block.setFormat('center');
      } else {
        const paragraph = $createParagraphNode().append(equation);
        paragraph.setFormat('center');
        if (block && $isElementNode(block)) block.insertAfter(paragraph);
        else $getRoot().append(paragraph);
      }
      equation.selectNext(0, 0);
      return true;
    }, COMMAND_PRIORITY_EDITOR),
    editor.registerCommand(INSERT_DATE_COMMAND, ({ format, auto }) => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return false;
      if (auto) $insertNodes([$createDateFieldNode(format)]);
      else selection.insertNodes([$createTextNode(formatWordDate(new Date(), format))]);
      return true;
    }, COMMAND_PRIORITY_EDITOR),
    editor.registerCommand(INSERT_LINE_COMMAND, () => {
      $insertNodeToNearestRoot($createHorizontalRuleNode());
      return true;
    }, COMMAND_PRIORITY_EDITOR),
    editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
      // Alt+= : Insert New Equation.
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.code !== 'Equal') return false;
      event.preventDefault();
      return editor.dispatchCommand(INSERT_EQUATION_COMMAND, { latex: '', display: true });
    }, COMMAND_PRIORITY_NORMAL),
  ), [editor]);
  return null;
}
