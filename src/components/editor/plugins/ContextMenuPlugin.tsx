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
import { $createNodeSelection, $getNearestNodeFromDOMNode, $getNodeByKey, $setSelection, type LexicalEditor, type NodeKey } from 'lexical';
import { $isImageNode, type ImageNode } from '../nodes/ImageNode';
import { rotate, WRAP_LABELS, type ImageWrap } from '../nodes/imageLayout';
import { pictureSize } from '../picture/pictureSelection';
import { fitOnPage, PICTURE_ACCEPT, prepareImageFile } from '../../../lib/imageImport';
import { openImagePanel } from '../nodes/imagePanelEvent';
import { $linkAt, $removeLink } from '../links/linkActions';
import { OPEN_LINK_DIALOG_COMMAND } from '../links/linkCommands';
import { openableUrl } from '../links/openableUrl';
import { NEW_COMMENT_COMMAND, FOCUS_COMMENT_COMMAND } from '../comments/commentCommands';
import { OPEN_FONT_DIALOG_COMMAND } from '../textTools/fontSettings';
import { pasteFromClipboard } from '../paste/clipboardPaste';
import { showEditorNotice } from '../editorNotice';

interface MenuItem { label: string; keys?: string; run: () => void; danger?: boolean; checked?: boolean; submenu?: Entry[] }
type Entry = MenuItem | 'separator';

interface Target { kind: 'text' | 'image'; imageKey?: NodeKey; link?: { url: string; key: NodeKey }; commentId?: string }

export function ContextMenuPlugin() {
  const [editor] = useLexicalComposerContext();
  const [menu, setMenu] = useState<{ x: number; y: number; target: Target } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [openSub, setOpenSub] = useState<string | null>(null);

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
      setOpenSub(null);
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
    const info = editor.read(() => {
      const n = $getNodeByKey(key);
      return $isImageNode(n) ? { wrap: n.getLayout().wrap, src: n.getSrc(), name: n.getAltText(), drawing: Boolean(n.getDrawing()) } : null;
    });
    const update = (fn: (n: ImageNode) => void) => editor.update(() => {
      const n = $getNodeByKey(key);
      if (!$isImageNode(n)) return;
      fn(n);
      const sel = $createNodeSelection(); sel.add(key); $setSelection(sel);
    });
    const turn = (by: 90 | -90) => {
      const size = pictureSize(editor, key);
      update((n) => {
        const d = n.getDimensions();
        if (size && (typeof d.width !== 'number' || typeof d.height !== 'number' || !d.width || !d.height)) n.setDimensions(size.width, size.height);
        n.setRotation(rotate(n.getRotation(), by));
      });
    };
    const wrapTo = (w: ImageWrap) => update((n) => n.setLayout({ wrap: w }));
    entries.push(
      { label: 'Cut', keys: 'Ctrl+X', run: clipboard('cut') },
      { label: 'Copy', keys: 'Ctrl+C', run: clipboard('copy') },
      { label: 'Paste', keys: 'Ctrl+V', run: paste('keep') },
      'separator',
    );
    if (info && !info.drawing) {
      entries.push(
        { label: 'Save as Picture…', run: () => savePicture(info.src, info.name) },
        { label: 'Change Picture…', run: () => changePicture(editor, key) },
        'separator',
        { label: 'Crop', run: () => openImagePanel(key, 'crop') },
      );
    }
    entries.push(
      { label: 'Rotate', run: () => {}, submenu: [
        { label: 'Rotate Right 90°', run: () => turn(90) },
        { label: 'Rotate Left 90°', run: () => turn(-90) },
        { label: 'Flip Horizontal', run: () => update((n) => n.setFlip(!n.getFlip().flipH, n.getFlip().flipV)) },
        { label: 'Flip Vertical', run: () => update((n) => n.setFlip(n.getFlip().flipH, !n.getFlip().flipV)) },
      ] },
      { label: 'Reset Picture', run: () => update((n) => { n.setRotation(0); n.setFlip(false, false); n.setBorder(null); }) },
      'separator',
      { label: 'Wrap Text', run: () => {}, submenu: (Object.keys(WRAP_LABELS) as ImageWrap[]).map((w) => ({ label: WRAP_LABELS[w], checked: info?.wrap === w, run: () => wrapTo(w) })) },
      { label: 'Bring in Front of Text', checked: info?.wrap === 'front', run: () => wrapTo('front') },
      { label: 'Send Behind Text', checked: info?.wrap === 'behind', run: () => wrapTo('behind') },
      'separator',
      { label: 'Insert Caption…', run: () => openImagePanel(key, 'caption') },
      { label: 'Size and Alt Text…', run: () => openImagePanel(key, 'picture') },
      { label: 'Picture Border…', run: () => openImagePanel(key, 'border') },
      'separator',
      { label: 'Delete Picture', keys: 'Del', danger: true, run: () => editor.update(() => $getNodeByKey(key)?.remove()) },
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

  const run = (item: MenuItem) => {
    if (item.submenu) {
      setOpenSub(item.label);
      setTimeout(() => menuRef.current?.querySelector<HTMLElement>('[data-submenu] [role^=menuitem]')?.focus(), 0);
      return;
    }
    setMenu(null); item.run();
  };
  const height = entries.length * 30 + 40;
  const top = Math.min(menu.y, window.innerHeight - height - 8);
  const left = Math.min(menu.x, window.innerWidth - 250);
  const openLeft = left + 240 + 230 > window.innerWidth;

  const renderItems = (list: Entry[], sub: boolean): React.ReactNode => list.map((entry, i) => entry === 'separator'
    ? <div key={`sep${i}`} role="separator" style={{ height: 1, margin: '4px 6px', background: 'var(--border-color)' }} />
    : (
      <div key={entry.label} style={{ position: 'relative' }} onMouseEnter={() => { if (!sub) setOpenSub(entry.submenu ? entry.label : null); }}>
        <button type="button" role={entry.checked !== undefined ? 'menuitemradio' : 'menuitem'} aria-checked={entry.checked}
          aria-haspopup={entry.submenu ? 'menu' : undefined} aria-expanded={entry.submenu ? openSub === entry.label : undefined}
          onClick={() => run(entry)}
          onKeyDown={(e) => {
            if (entry.submenu && e.key === 'ArrowRight') { e.preventDefault(); run(entry); }
            else if (sub && e.key === 'ArrowLeft') {
              e.preventDefault(); setOpenSub(null);
              menuRef.current?.querySelector<HTMLElement>('[aria-expanded=true]')?.focus();
            }
          }}
          className="kw-menu-item"
          style={{ display: 'flex', alignItems: 'center', width: '100%', gap: 8, padding: '6px 10px 6px 6px', border: 0, borderRadius: 5, background: !sub && openSub === entry.label ? 'var(--bg-hover)' : 'transparent', color: entry.danger ? 'var(--accent-error, #dc2626)' : 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
          <span aria-hidden="true" style={{ width: 14, flex: '0 0 14px', textAlign: 'center', color: 'var(--accent-primary)' }}>{entry.checked ? '✓' : ''}</span>
          <span>{entry.label}</span>
          {entry.keys && <span style={{ marginLeft: 'auto', paddingLeft: 16, color: 'var(--text-secondary)', fontSize: 12 }}>{entry.keys}</span>}
          {entry.submenu && <span aria-hidden="true" style={{ marginLeft: 'auto', paddingLeft: 16, color: 'var(--text-secondary)' }}>›</span>}
        </button>
        {entry.submenu && openSub === entry.label && (
          <div data-submenu role="menu" aria-label={entry.label}
            style={{ position: 'absolute', top: -4, [openLeft ? 'right' : 'left']: '100%', minWidth: 210, padding: 4, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 8, boxShadow: '0 8px 28px rgba(0,0,0,0.3)' }}>
            {renderItems(entry.submenu, true)}
          </div>
        )}
      </div>
    ));

  return createPortal(
    <div ref={menuRef} role="menu" aria-label={target.kind === 'image' ? 'Picture menu' : target.link ? 'Link menu' : 'Text menu'}
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); if (openSub) setOpenSub(null); else { setMenu(null); editor.focus(); } }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const inSub = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-submenu]') ?? null;
          const items = [...((inSub ?? menuRef.current)?.querySelectorAll<HTMLElement>('[role^=menuitem]') ?? [])].filter((el) => inSub !== null || !el.closest('[data-submenu]'));
          const i = items.indexOf(document.activeElement as HTMLElement);
          items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        }
      }}
      onMouseDown={(e) => e.preventDefault()} // keep the editor's selection
      style={{ position: 'fixed', top: Math.max(8, top), left: Math.max(8, left), zIndex: 1100, minWidth: 240, padding: 4, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 8, boxShadow: '0 8px 28px rgba(0,0,0,0.3)', fontSize: 13 }}>
      {renderItems(entries, false)}
      <div style={{ padding: '6px 10px 2px', fontSize: 11, color: 'var(--text-secondary)', borderTop: '1px solid var(--border-color)', marginTop: 4 }}>
        Shift+right-click for the browser’s menu (spelling suggestions)
      </div>
    </div>,
    document.body,
  );
}

/** Saves a picture from the document as a file, as Word's "Save as Picture…". */
function savePicture(src: string, name: string) {
  const type = /^data:image\/([\w+]+)/.exec(src)?.[1] ?? 'png';
  const ext = type === 'jpeg' ? 'jpg' : type === 'svg+xml' ? 'svg' : type;
  const a = document.createElement('a');
  a.href = src;
  a.download = `${(name || 'Picture').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Picture'}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Swaps the picture for another file, keeping its width, place, wrapping and caption (Word's "Change Picture…"). */
function changePicture(editor: LexicalEditor, key: NodeKey) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = PICTURE_ACCEPT;
  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    showEditorNotice('Preparing picture…');
    void prepareImageFile(file).then((picture) => {
      const shown = pictureSize(editor, key);
      editor.update(() => {
        const n = $getNodeByKey(key);
        if (!$isImageNode(n)) return;
        n.setSrc(picture.src);
        // Keep the width it had, but never taller than a new picture would be.
        const fit = shown && picture.width && picture.height ? fitOnPage(picture.width, picture.height, shown.width) : null;
        if (fit) n.setDimensions(fit.width, fit.height);
      });
      showEditorNotice(picture.note ?? 'Picture changed.');
    }).catch((error: unknown) => showEditorNotice(error instanceof Error ? error.message : 'Could not change the picture.'));
  };
  input.click();
}
