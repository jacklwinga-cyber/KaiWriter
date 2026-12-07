/** Insert ▸ Breaks: section breaks (next page, continuous) and column breaks. */
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $insertNodeToNearestRoot, mergeRegister } from '@lexical/utils';
import { $getRoot, $getSelection, $isRangeSelection, COMMAND_PRIORITY_EDITOR, COMMAND_PRIORITY_NORMAL, KEY_ENTER_COMMAND } from 'lexical';
import {
  $createColumnBreakNode,
  $createSectionBreakNode,
  $isSectionBreakNode,
  INSERT_COLUMN_BREAK_COMMAND,
  INSERT_SECTION_BREAK_COMMAND,
} from '../nodes/SectionBreakNode';
import { sectionSetups, type SectionBreakInfo, type SectionSettings } from '../../../lib/sections';
import type { PageSetup } from '../../../lib/pageSetup';

export function SectionsPlugin({ pageSetup }: { pageSetup: PageSetup }) {
  const [editor] = useLexicalComposerContext();
  useEffect(() => mergeRegister(
    editor.registerCommand(INSERT_SECTION_BREAK_COMMAND, (start) => {
      const selection = $getSelection();
      // Like Word, the new section starts with the current section's paper, margins and columns.
      const breaks: SectionBreakInfo[] = [];
      let current = 0;
      const anchorTop = $isRangeSelection(selection) ? selection.anchor.getNode().getTopLevelElement() : null;
      const at = anchorTop ? anchorTop.getIndexWithinParent() : Infinity;
      $getRoot().getChildren().forEach((child, i) => {
        if ($isSectionBreakNode(child)) {
          breaks.push({ start: child.getStart(), settings: child.getSettings() });
          if (i < at) current += 1;
        }
      });
      const setup = sectionSetups(pageSetup, breaks)[current];
      const settings: SectionSettings = {
        pageSize: setup.pageSize,
        orientation: setup.orientation,
        margins: setup.margins,
        ...(setup.margins === 'Custom' ? { customMargins: setup.customMargins } : {}),
        columns: setup.columns ?? { count: 1 },
      };
      $insertNodeToNearestRoot($createSectionBreakNode(start, settings));
      return true;
    }, COMMAND_PRIORITY_EDITOR),
    editor.registerCommand(INSERT_COLUMN_BREAK_COMMAND, () => {
      $insertNodeToNearestRoot($createColumnBreakNode());
      return true;
    }, COMMAND_PRIORITY_EDITOR),
    // Ctrl/Cmd+Shift+Enter: column break, as in Word.
    editor.registerCommand(KEY_ENTER_COMMAND, (event) => {
      if (!event || !(event.ctrlKey || event.metaKey) || !event.shiftKey) return false;
      event.preventDefault();
      return editor.dispatchCommand(INSERT_COLUMN_BREAK_COMMAND, undefined);
    }, COMMAND_PRIORITY_NORMAL),
  ), [editor, pageSetup]);
  return null;
}
