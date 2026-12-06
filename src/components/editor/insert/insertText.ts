import { $getSelection, $isRangeSelection, type LexicalEditor } from 'lexical';
import { rememberSymbol } from '../../../lib/symbols';

/** Types a character at the caret (replacing any selection), as Word's Insert Symbol does. */
export function insertCharacter(editor: LexicalEditor, char: string): void {
  editor.update(() => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) selection.insertText(char);
  });
  rememberSymbol(char);
}

