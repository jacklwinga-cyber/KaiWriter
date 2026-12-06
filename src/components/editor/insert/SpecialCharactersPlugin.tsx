/** Word's shortcuts for special characters. */
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { COMMAND_PRIORITY_NORMAL, KEY_DOWN_COMMAND } from 'lexical';
import { specialCharacterFor } from '../../../lib/symbols';
import { insertCharacter } from './insertText';

export function SpecialCharactersPlugin(): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
    const char = specialCharacterFor(event);
    if (!char) return false;
    event.preventDefault();
    insertCharacter(editor, char);
    return true;
  }, COMMAND_PRIORITY_NORMAL), [editor]);
  return null;
}
