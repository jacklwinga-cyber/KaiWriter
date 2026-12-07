/**
 * Tab stops. The Tab key types a tab (outside lists and tables, where it
 * indents or moves between cells), and each tab is sized to reach the next
 * stop: left, centre, right or decimal, with an optional leader (dots,
 * hyphens or a line). Without stops of its own a paragraph uses Word's
 * default stops every half inch.
 *
 * Tabs are sized in the page itself (an inline style on the tab's span),
 * measured from the left edge of the paragraph's text column, as Word does.
 */
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $findMatchingParent, mergeRegister } from '@lexical/utils';
import { $isListItemNode } from '@lexical/list';
import { $isTableCellNode } from '@lexical/table';
import {
  $createTabNode,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $isTabNode,
  COMMAND_PRIORITY_EDITOR,
  KEY_TAB_COMMAND,
  type LexicalNode,
} from 'lexical';
import { $isFormattableBlock } from './paragraphBlocks';
import { $getBlockStyle } from '../paragraphStyleState';
import { nextTabStop, parseParagraphStyle, type TabStop } from '../../../lib/paragraphFormat';

const LEADERS: Record<string, Partial<CSSStyleDeclaration>> = {
  dot: { backgroundImage: 'radial-gradient(circle, currentColor 0.75px, transparent 1.1px)', backgroundSize: '5px 4px', backgroundRepeat: 'repeat-x', backgroundPosition: '0 calc(100% - 0.3em)' },
  hyphen: { backgroundImage: 'linear-gradient(90deg, currentColor 3px, transparent 3px)', backgroundSize: '6px 1px', backgroundRepeat: 'repeat-x', backgroundPosition: '0 calc(100% - 0.55em)' },
  underscore: { backgroundImage: 'linear-gradient(currentColor, currentColor)', backgroundSize: '100% 1px', backgroundRepeat: 'no-repeat', backgroundPosition: '0 calc(100% - 0.2em)' },
};

const RESET: Partial<CSSStyleDeclaration> = { display: '', width: '', tabSize: '', backgroundImage: '', backgroundSize: '', backgroundRepeat: '', backgroundPosition: '' };

/** Width of the text after a tab, up to the next tab or the end of the line (or the decimal point). */
function segmentWidth(tab: HTMLElement, block: HTMLElement, decimal: boolean): number {
  const tabRect = tab.getBoundingClientRect();
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  walker.currentNode = tab.lastChild ?? tab;
  const range = document.createRange();
  let width = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.parentElement?.hasAttribute('data-kw-tab')) break;
    const text = n.textContent ?? '';
    const stop = decimal ? text.search(/[.,]/) : -1;
    range.setStart(n, 0);
    range.setEnd(n, stop >= 0 ? stop : text.length);
    // Text nodes only (element boxes would count twice), and only the part on the tab's line.
    for (const r of Array.from(range.getClientRects())) if (r.width > 0 && r.bottom > tabRect.top + 1 && r.top < tabRect.bottom - 1) width += r.width;
    if (stop >= 0) break;
  }
  return width;
}

/** Size every tab in a paragraph, left to right (each one moves the ones after it). */
function layoutBlock(block: HTMLElement, tabs: HTMLElement[], stops: TabStop[], scale: number) {
  for (const t of tabs) Object.assign(t.style, RESET);
  const cs = getComputedStyle(block);
  const origin = block.getBoundingClientRect().left / scale - (parseFloat(cs.marginLeft) || 0);
  for (const t of tabs) {
    t.style.display = 'inline-block';
    t.style.tabSize = '0';
    t.style.width = '0px';
    const x = t.getBoundingClientRect().left / scale - origin;
    const stop = nextTabStop(x, stops);
    let width = stop.position - x;
    if (stop.align !== 'left') {
      const seg = segmentWidth(t, block, stop.align === 'decimal') / scale;
      width -= stop.align === 'center' ? seg / 2 : seg;
      // Text that doesn't fit before the stop starts right after the tab, as in Word.
      if (width < 1) width = Math.max(1, nextTabStop(x, []).position - x);
    }
    t.style.width = `${Math.max(1, width).toFixed(2)}px`;
    const leader = stop.leader && stop.leader !== 'none' ? LEADERS[stop.leader] : null;
    if (leader) Object.assign(t.style, leader);
  }
}

export function TabStopsPlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    let frame = 0;
    const layout = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = editor.getRootElement();
        if (!root) return;
        const scale = root.offsetWidth ? root.getBoundingClientRect().width / root.offsetWidth : 1;
        if (!scale) return;
        const groups = new Map<string, { block: HTMLElement; tabs: HTMLElement[]; stops: TabStop[] }>();
        editor.getEditorState().read(() => {
          const visit = (node: LexicalNode) => {
            if ($isTabNode(node)) {
              const block = $findMatchingParent(node, (n) => $isFormattableBlock(n) || $isListItemNode(n));
              const dom = editor.getElementByKey(node.getKey());
              const blockDom = block ? editor.getElementByKey(block.getKey()) : null;
              if (!block || !dom || !blockDom) return;
              dom.setAttribute('data-kw-tab', '');
              const key = block.getKey();
              if (!groups.has(key)) {
                const stops = $isFormattableBlock(block) ? parseParagraphStyle($getBlockStyle(block)).tabs ?? [] : [];
                groups.set(key, { block: blockDom, tabs: [], stops });
              }
              groups.get(key)!.tabs.push(dom);
              return;
            }
            if ('getChildren' in node && typeof (node as { getChildren?: unknown }).getChildren === 'function') {
              for (const child of (node as unknown as { getChildren(): LexicalNode[] }).getChildren()) visit(child);
            }
          };
          visit($getRoot());
        });
        for (const g of groups.values()) layoutBlock(g.block, g.tabs, g.stops, scale);
      });
    };
    layout();
    const onResize = () => layout();
    window.addEventListener('resize', onResize);
    void document.fonts?.ready.then(layout);
    return mergeRegister(
      editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => { if (dirtyElements.size || dirtyLeaves.size) layout(); }),
      editor.registerCommand(KEY_TAB_COMMAND, (event) => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
        const anchor = selection.anchor.getNode();
        // Lists indent with Tab and tables move between cells: leave those to their plugins.
        if ($findMatchingParent(anchor, (n) => $isListItemNode(n) || $isTableCellNode(n))) return false;
        event.preventDefault();
        selection.insertNodes([$createTabNode()]);
        return true;
      }, COMMAND_PRIORITY_EDITOR),
      () => { cancelAnimationFrame(frame); window.removeEventListener('resize', onResize); },
    );
  }, [editor]);
  return null;
}
