/**
 * Right-click menus, as in Word: for text, links, pictures and commented
 * text. (Tables have their own menu, in TableDesignPlugin.) Shift+right-click
 * gives the browser's own menu, which has its spelling suggestions.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $findMatchingParent } from '@lexical/utils';
import { $isMarkNode } from '@lexical/mark';
import { $isTableCellNode } from '@lexical/table';
import { $createNodeSelection, $getNearestNodeFromDOMNode, $getNodeByKey, $setSelection, type NodeKey } from 'lexical';
import { $isImageNode } from '../nodes/ImageNode';
import { openImagePanel } from '../nodes/imagePanelEvent';
import { $linkAt, $removeLink } from '../links/linkActions';
import { OPEN_LINK_DIALOG_COMMAND } from '../links/linkCommands';
import { openableUrl } from '../links/openableUrl';
import { NEW_COMMENT_COMMAND, FOCUS_COMMENT_COMMAND } from '../comments/commentCommands';
import { OPEN_FONT_DIALOG_COMMAND } from '../textTools/fontSettings';
import { pasteFromClipboard } from '../paste/clipboardPaste';
import { showEditorNotice } from '../editorNotice';

interface MenuItem { label: string; keys?: string; run: () => void; danger?: boolean }
type Entry = MenuItem | 'separator';

interface Target { kind: 'text' | 'image'; imageKey?: NodeKey; link?: { url: string; key: NodeKey }; commentId?: string }

export function ContextMenuPlugin() {
  const [editor] = useLexicalComposerContext();
  const [menu, setMenu] = useState<{ x: number; y: number; target: Target } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onContext = (e: MouseEvent) => {
      if (e.shiftKey || e.defaultPrevented || !(e.target instanceof Node)) return;
      const root = editor.getRootElement();
      if (!root?.contains(e.target)) return;
      const target = editor.read((): Target | null => {
        const node = $getNearestNodeFromDOMNode(e.target as Node);
        if (!node) return { kind: 'text' };
        if ($isTableCellNode(node) || $findMatchingParent(node, $isTableCellNode)) return null; // the table menu
        if ($isImageNode(node)) return { kind: 'image', imageKey: node.getKey() };
        const link = $linkAt(node);
        const mark = $findMatchingParent(node, $isMarkNode);
        return {
          kind: 'text',
          link: link ? { url: link.getURL(), key: link.getKey() } : undefined,
          commentId: mark && $isMarkNode(mark) ? mark.getIDs()[0] : undefined,
        };
      });
      if (!target) return;
      e.preventDefault();
      if (target.kind === 'image' && target.imageKey) {
        const key = target.imageKey;
        editor.update(() => { const sel = $createNodeSelection(); sel.add(key); $setSelection(sel); });
      }
      setMenu({ x: e.clientX, y: e.clientY, target });
    };
    // Bubbles up after the table menu's own handler, which marks its event as handled.
    document.addEventListener('contextmenu', onContext);
    return () => document.removeEventListener('contextmenu', onContext);
  }, [editor]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e.type === 'mousedown' && menuRef.current?.contains(e.target as Node)) return;
      setMenu(null);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('blur', close);
    setTimeout(() => menuRef.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus(), 0);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('blur', close);
    };
  }, [menu]);

  if (!menu) return null;
  const { target } = menu;
  const clipboard = (action: 'cut' | 'copy') => () => { editor.focus(); document.execCommand(action); };
  const paste = (mode: 'keep' | 'text') => () => {
    void pasteFromClipboard(editor, mode).then((ok) => {
      if (!ok) showEditorNotice(`The browser didn’t allow reading the clipboard. Use ${mode === 'text' ? 'Ctrl+Shift+V (⌘⇧V)' : 'Ctrl+V (⌘V)'} instead.`);
    });
  };
  const entries: Entry[] = [];
  if (target.kind === 'image' && target.imageKey) {
    const key = target.imageKey;
    entries.push(
      { label: 'Cut', keys: 'Ctrl+X', run: clipboard('cut') },
      { label: 'Copy', keys: 'Ctrl+C', run: clipboard('copy') },
      'separator',
      { label: 'Alt text and size…', run: () => openImagePanel(key, 'picture') },
      { label: 'Wrap text…', run: () => openImagePanel(key, 'wrap') },
      { label: 'Border…', run: () => openImagePanel(key, 'border') },
      { label: 'Insert caption…', run: () => openImagePanel(key, 'caption') },
      'separator',
      { label: 'Delete picture', danger: true, run: () => editor.update(() => $getNodeByKey(key)?.remove()) },
    );
  } else {
    entries.push(
      { label: 'Cut', keys: 'Ctrl+X', run: clipboard('cut') },
      { label: 'Copy', keys: 'Ctrl+C', run: clipboard('copy') },
      { label: 'Paste', keys: 'Ctrl+V', run: paste('keep') },
      { label: 'Paste as text only', keys: 'Ctrl+Shift+V', run: paste('text') },
      'separator',
    );
    if (target.link) {
      const { url, key } = target.link;
      const openable = openableUrl(url);
      entries.push({ label: 'Edit link…', keys: 'Ctrl+K', run: () => editor.dispatchCommand(OPEN_LINK_DIALOG_COMMAND, undefined) });
      if (openable) entries.push({ label: 'Open link', run: () => { window.open(openable, '_blank', 'noopener,noreferrer'); } });
      entries.push(
        { label: 'Copy link', run: () => { void navigator.clipboard?.writeText(url).catch(() => showEditorNotice('The browser didn’t allow copying the link.')); } },
        { label: 'Remove link', run: () => editor.update(() => { $getNodeByKey(key)?.selectStart(); $removeLink(); }) },
        'separator',
      );
    } else {
      entries.push({ label: 'Link…', keys: 'Ctrl+K', run: () => editor.dispatchCommand(OPEN_LINK_DIALOG_COMMAND, undefined) });
    }
    entries.push({ label: 'Font…', keys: 'Ctrl+D', run: () => editor.dispatchCommand(OPEN_FONT_DIALOG_COMMAND, undefined) });
    if (target.commentId) {
      const id = target.commentId;
      entries.push({ label: 'Show comment', run: () => editor.dispatchCommand(FOCUS_COMMENT_COMMAND, id) });
    }
    entries.push({ label: 'New comment', keys: 'Ctrl+Alt+M', run: () => editor.dispatchCommand(NEW_COMMENT_COMMAND, undefined) });
  }

  const run = (item: MenuItem) => { setMenu(null); item.run(); };
  const focusMove = (dir: 1 | -1) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + dir + items.length) % items.length]?.focus();
  };
  const height = entries.length * 30 + 40;
  const top = Math.min(menu.y, window.innerHeight - height - 8);
  const left = Math.min(menu.x, window.innerWidth - 250);

  return createPortal(
    <div ref={menuRef} role="menu" aria-label={target.kind === 'image' ? 'Picture menu' : target.link ? 'Link menu' : 'Text menu'}
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); setMenu(null); editor.focus(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); focusMove(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); focusMove(-1); }
      }}
      onMouseDown={(e) => e.preventDefault()} // keep the editor's selection
      style={{ position: 'fixed', top: Math.max(8, top), left: Math.max(8, left), zIndex: 1100, minWidth: 230, padding: 4, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 8, boxShadow: '0 8px 28px rgba(0,0,0,0.3)', fontSize: 13 }}>
      {entries.map((entry, i) => entry === 'separator'
        ? <div key={`sep${i}`} role="separator" style={{ height: 1, margin: '4px 6px', background: 'var(--border-color)' }} />
        : (
          <button key={entry.label} type="button" role="menuitem" onClick={() => run(entry)}
            className="kw-menu-item"
            style={{ display: 'flex', width: '100%', gap: 16, padding: '6px 10px', border: 0, borderRadius: 5, background: 'transparent', color: entry.danger ? 'var(--accent-error, #dc2626)' : 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
            <span>{entry.label}</span>
            {entry.keys && <span style={{ marginLeft: 'auto', color: 'var(--text-secondary)', fontSize: 12 }}>{entry.keys}</span>}
          </button>
        ))}
      <div style={{ padding: '6px 10px 2px', fontSize: 11, color: 'var(--text-secondary)', borderTop: '1px solid var(--border-color)', marginTop: 4 }}>
        Shift+right-click for the browser’s menu (spelling suggestions)
      </div>
    </div>,
    document.body,
  );
}
