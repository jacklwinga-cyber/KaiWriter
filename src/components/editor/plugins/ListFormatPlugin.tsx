/**
 * List formats on the page, the list commands (format, restart, continue,
 * set value), and Tab / Shift+Tab to demote / promote a list item, as in Word.
 */
import { useEffect, useRef } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ListItemNode, ListNode, $isListNode } from '@lexical/list';
import { mergeRegister } from '@lexical/utils';
import {
  $getNodeByKey,
  $isElementNode,
  type LexicalNode,
  $getRoot,
  $getState,
  $setState,
  COMMAND_PRIORITY_CRITICAL,
  COMMAND_PRIORITY_LOW,
  INDENT_CONTENT_COMMAND,
  KEY_TAB_COMMAND,
  OUTDENT_CONTENT_COMMAND,
} from 'lexical';
import { listRestartState, listStyleInfo, listStyleState } from '../lists/listStyles';
import { $listItemAtSelection, $listItemNumbers, $runListCommand, LIST_FORMAT_COMMAND } from '../lists/listActions';
import { reportImageError as showEditorNotice } from '../imageInsert';

/** Keys of every list in the document. */
function $allListKeys(): string[] {
  const keys: string[] = [];
  const walk = (node: LexicalNode) => {
    if ($isListNode(node)) keys.push(node.getKey());
    if ($isElementNode(node)) node.getChildren().forEach(walk);
  };
  walk($getRoot());
  return keys;
}

export function ListFormatPlugin({ trackChanges }: { trackChanges: boolean }) {
  const [editor] = useLexicalComposerContext();
  const tracking = useRef(trackChanges);
  useEffect(() => { tracking.current = trackChanges; }, [trackChanges]);

  useEffect(() => {
    /** Inside editor.read(). */
    const renumber = (list: ListNode) => {
      if (list.getListType() !== 'number') return;
      for (const { item, number } of $listItemNumbers(list)) {
        const li = editor.getElementByKey(item.getKey());
        if (li instanceof HTMLLIElement && number !== null && li.value !== number) li.value = number;
      }
    };
    // Indenting a list item makes the new level by copying the list (format
    // included). In Word each level has its own format, so a list created by
    // an indent starts with the default for its depth.
    let listsBeforeIndent: Set<string> | null = null;
    return mergeRegister(
      editor.registerCommand(INDENT_CONTENT_COMMAND, () => {
        listsBeforeIndent = new Set($allListKeys());
        // Transforms run at the end of this update; forget the keys after it.
        queueMicrotask(() => { listsBeforeIndent = null; });
        return false;
      }, COMMAND_PRIORITY_CRITICAL),
      editor.registerNodeTransform(ListNode, (node) => {
        if (!listsBeforeIndent || listsBeforeIndent.has(node.getKey())) return;
        if ($getState(node, listStyleState) !== null) $setState(node, listStyleState, null);
        if (node.getStart() !== 1) node.setStart(1);
        const wrapper = node.getParent();
        if (wrapper && $getState(wrapper, listRestartState) !== null) $setState(wrapper, listRestartState, null);
      }),
      editor.registerUpdateListener(() => { listsBeforeIndent = null; }),
    // A chosen format overrides the depth default from the theme.
    editor.registerMutationListener(ListNode, (mutations) => {
      editor.read(() => {
        for (const [key, mutation] of mutations) {
          if (mutation === 'destroyed') continue;
          const node = $getNodeByKey(key);
          const dom = editor.getElementByKey(key);
          if (!$isListNode(node) || !dom) continue;
          const info = listStyleInfo($getState(node, listStyleState));
          dom.style.listStyleType = info && info.kind === node.getListType() ? info.css : '';
          renumber(node);
        }
      });
    }, { skipInitialization: false }),
    // Numbers restarted partway down a list: Lexical numbers items from the
    // list's start, so put the right number on each item after it renders.
    editor.registerMutationListener(ListItemNode, (mutations) => {
      editor.read(() => {
        const lists = new Map<string, ListNode>();
        for (const [key, mutation] of mutations) {
          if (mutation === 'destroyed') continue;
          const parent = $getNodeByKey(key)?.getParent();
          if ($isListNode(parent)) lists.set(parent.getKey(), parent);
        }
        lists.forEach(renumber);
      });
    }, { skipInitialization: false }),
    editor.registerCommand(LIST_FORMAT_COMMAND, (cmd) => {
      if (tracking.current && cmd.action !== 'style') {
        showEditorNotice('Numbering changes aren’t tracked. Turn off Track Changes to change numbering.');
        return true;
      }
      if (!$runListCommand(cmd)) {
        showEditorNotice(cmd.action === 'continue' ? 'There’s no numbered list before this one to continue.' : 'Put the cursor in a numbered list first.');
      }
      return true;
    }, COMMAND_PRIORITY_LOW),
    editor.registerCommand(KEY_TAB_COMMAND, (event) => {
      if (!$listItemAtSelection()) return false;
      event.preventDefault();
      return editor.dispatchCommand(event.shiftKey ? OUTDENT_CONTENT_COMMAND : INDENT_CONTENT_COMMAND, undefined);
    }, COMMAND_PRIORITY_LOW),
  );
  }, [editor]);

  return null;
}
