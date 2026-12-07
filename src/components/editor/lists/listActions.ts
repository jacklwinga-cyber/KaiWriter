/**
 * List formatting, as in Word: choose a bullet or numbering format, restart
 * or continue numbering, set the numbering value. Run inside editor.update().
 */
import { $getListDepth, $insertList, $isListItemNode, $isListNode, type ListItemNode, type ListNode } from '@lexical/list';
import { $findMatchingParent } from '@lexical/utils';
import { $getSelection, $getState, $isRangeSelection, $setState, createCommand, type LexicalCommand } from 'lexical';
import { listRestartState, listStyleInfo, listStyleState, numberItems, type ListStyleKey } from './listStyles';

export type ListCommand =
  | { action: 'style'; style: ListStyleKey }
  | { action: 'restart' }
  | { action: 'continue' }
  | { action: 'setValue'; value: number };

export const LIST_FORMAT_COMMAND: LexicalCommand<ListCommand> = createCommand('LIST_FORMAT_COMMAND');

/** The list item at the selection (the innermost). */
export function $listItemAtSelection(): ListItemNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  return $findMatchingParent(selection.anchor.getNode(), $isListItemNode) as ListItemNode | null;
}

export function $listAtSelection(): ListNode | null {
  const item = $listItemAtSelection();
  const parent = item?.getParent();
  return $isListNode(parent) ? parent : null;
}

/** An item that only holds a nested list (not numbered itself). */
function isWrapper(item: ListItemNode): boolean {
  return item.getChildrenSize() > 0 && item.getChildren().every($isListNode);
}

/** The number each item of a list shows (null for wrappers), in order. */
export function $listItemNumbers(list: ListNode): { item: ListItemNode; number: number | null }[] {
  const items = list.getChildren().filter($isListItemNode);
  const numbers = numberItems(list.getStart(), items.map((item) => ({
    restart: $getState(item, listRestartState),
    wrapper: isWrapper(item),
  })));
  return items.map((item, i) => ({ item, number: numbers[i] }));
}

/** The number after a list's last item. */
function $nextNumberAfter(list: ListNode): number {
  const numbers = $listItemNumbers(list).map((n) => n.number).filter((n): n is number => n !== null);
  return numbers.length ? numbers[numbers.length - 1] + 1 : list.getStart();
}

/** Apply a bullet or numbering format to the list at the selection (making one if needed). */
export function $setListStyle(style: ListStyleKey): boolean {
  const info = listStyleInfo(style);
  if (!info) return false;
  let list = $listAtSelection();
  if (!list) {
    $insertList(info.kind);
    list = $listAtSelection();
    if (!list) return false;
  } else if (list.getListType() !== info.kind) {
    list.setListType(info.kind);
  }
  $setState(list, listStyleState, style);
  return true;
}

/** Restart numbering at the current item (or set its value), as in Word. */
export function $setNumberingValue(value: number): boolean {
  const item = $listItemAtSelection();
  const list = item?.getParent();
  if (!item || !$isListNode(list) || list.getListType() !== 'number') return false;
  const n = Math.max(0, Math.min(32767, Math.round(value)));
  const first = $listItemNumbers(list).find((x) => x.number !== null)?.item;
  if (first && item.is(first)) {
    list.setStart(n);
    $setState(item, listRestartState, null);
  } else {
    $setState(item, listRestartState, n);
  }
  return true;
}

/**
 * Continue numbering from the previous numbered list at the same level:
 * joins it when the two are next to each other, otherwise starts after its
 * last number.
 */
export function $continueNumbering(): boolean {
  const item = $listItemAtSelection();
  const list = $listAtSelection();
  if (!item || !list || list.getListType() !== 'number') return false;
  // An item restarted partway down: continue from the items above it instead.
  if ($getState(item, listRestartState) !== null) {
    $setState(item, listRestartState, null);
    return true;
  }
  const depth = $getListDepth(list);
  let prev = list.getPreviousSibling();
  let adjacent = true;
  // Look back through the document for the previous numbered list at this depth.
  let cursor: ListNode | null = null;
  const top = list.getTopLevelElement();
  if (depth === 1) {
    while (prev && !($isListNode(prev) && prev.getListType() === 'number')) {
      adjacent = false;
      prev = prev.getPreviousSibling();
    }
    cursor = $isListNode(prev) ? prev : null;
  } else if (top) {
    // Nested: the previous nested list in the same top-level list.
    const all: ListNode[] = [];
    const walk = (l: ListNode) => {
      for (const c of l.getChildren()) {
        if ($isListItemNode(c)) for (const g of c.getChildren()) if ($isListNode(g)) { all.push(g); walk(g); }
      }
    };
    if ($isListNode(top)) walk(top);
    const i = all.findIndex((l) => l.is(list));
    for (let j = i - 1; j >= 0; j -= 1) {
      if ($getListDepth(all[j]) === depth && all[j].getListType() === 'number') { cursor = all[j]; break; }
    }
    adjacent = false;
  }
  if (!cursor) return false;
  if (adjacent) {
    cursor.append(...list.getChildren());
    list.remove();
    return true;
  }
  list.setStart($nextNumberAfter(cursor));
  return true;
}

export function $runListCommand(cmd: ListCommand): boolean {
  switch (cmd.action) {
    case 'style': return $setListStyle(cmd.style);
    case 'restart': return $setNumberingValue(1);
    case 'continue': return $continueNumbering();
    case 'setValue': return $setNumberingValue(cmd.value);
  }
}
