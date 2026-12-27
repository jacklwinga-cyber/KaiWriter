/**
 * Word always keeps a paragraph after a table, so you can click below it, type
 * and paste another table. Without it a pasted or inserted table at the end of
 * the document (or straight after another table) leaves nowhere to put the
 * cursor. This adds an empty paragraph after any table that is the last thing
 * in the document (or in a cell). Tables placed directly one after another, as
 * in several templates, are left as they are. It runs as part of the same edit,
 * so Undo removes both together.
 */
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { TableNode } from '@lexical/table';
import { $createParagraphNode } from 'lexical';
import { $needsParagraphAfter } from '../table/tableSpacing';

export function TableSpacingPlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => editor.registerNodeTransform(TableNode, (table) => {
    if ($needsParagraphAfter(table)) table.insertAfter($createParagraphNode());
  }), [editor]);
  return null;
}
