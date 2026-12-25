/**
 * Right-click menus, as in Word: for text, links, pictures and commented
 * text. (Tables have their own menu, in TableDesignPlugin.) Shift+right-click
 * gives the browser's own menu, which has its spelling suggestions.
 */
import { PICTURE_SHAPES } from '../../../lib/pictureShape';
import { applyPictureShape } from '../nodes/pictureShapeActions';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isMarkNode } from '@lexical/mark';
import { $isTableCellNode } from '@lexical/table';
import { $createNodeSelection, $getNearestNodeFromDOMNode, $getNodeByKey, $getSelection, $isNodeSelection, $setSelection, type LexicalEditor, type NodeKey } from 'lexical';
import { $isImageNode, type ImageNode } from '../nodes/ImageNode';
import { $groupKeys, $groupPictures, $selectedPictureKeys, $ungroupPictures, followPictureLink, openPictureLink } from '../nodes/pictureGroup';
import { restack, rotate, WRAP_LABELS, type ImageWrap, type StackMove } from '../nodes/imageLayout';
import { pictureSize } from '../picture/pictureSelection';
import { PICTURE_ACCEPT, prepareImageFile } from '../../../lib/imageImport';
import { autoCrop } from '../../../lib/pictureProcess';
import { openCamera, replacePicture } from '../insert/insertPictureFiles';
import { $dfs, $findMatchingParent } from '@lexical/utils';
import { openImagePanel } from '../nodes/imagePanelEvent';
import { $linkAt, $removeLink } from '../links/linkActions';
import { OPEN_LINK_DIALOG_COMMAND } from '../links/linkCommands';
import { openableUrl } from '../links/openableUrl';
import { NEW_COMMENT_COMMAND, FOCUS_COMMENT_COMMAND } from '../comments/commentCommands';
import { OPEN_FONT_DIALOG_COMMAND } from '../textTools/fontSettings';
import { pasteFromClipboard } from '../paste/clipboardPaste';
import { showEditorNotice } from '../editorNotice';

interface MenuItem { label: string; keys?: string; run: () => void; danger?: boolean; checked?: boolean; disabled?: boolean; submenu?: Entry[] }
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
        editor.update(() => {
          // Keep pictures picked with Shift+click selected, so they can be grouped; otherwise select this one (and its group).
          const current = $getSelection();
          if ($isNodeSelection(current) && current.has(key)) return;
          const sel = $createNodeSelection(); $groupKeys(key).forEach((k) => sel.add(k)); $setSelection(sel);
        });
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
  const paste = (mode: 'keep' | 'merge' | 'text') => () => {
    void pasteFromClipboard(editor, mode).then((ok) => {
      if (!ok) showEditorNotice(`The browser didn’t allow reading the clipboard. Use ${mode === 'text' ? 'Ctrl+Shift+V (⌘⇧V)' : 'Ctrl+V (⌘V)'} instead.`);
    });
  };
  const entries: Entry[] = [];
  if (target.kind === 'image' && target.imageKey) {
    const key = target.imageKey;
    const info = editor.read(() => {
      const n = $getNodeByKey(key);
      return $isImageNode(n) ? { wrap: n.getLayout().wrap, src: n.getSrc(), name: n.getAltText(), drawing: Boolean(n.getDrawing()), link: n.getLink(), grouped: Boolean(n.getGroup()), shape: n.getShape()?.kind ?? null, picked: $selectedPictureKeys() } : null;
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
    const stack = (move: StackMove) => editor.update(() => {
      const target = $getNodeByKey(key);
      if (!$isImageNode(target)) return;
      // Word brings a picture that sits in the text out in front of it first.
      if (target.getLayout().wrap !== 'front') target.setLayout({ wrap: 'front' });
      const fronts = $dfs().map((d) => d.node).filter((n): n is ImageNode => $isImageNode(n) && (n.getKey() === key || n.getLayout().wrap === 'front'));
      const bottomUp = [...fronts].sort((a, b) => (a.getLayout().z ?? 0) - (b.getLayout().z ?? 0)).map((n) => n.getKey());
      restack(bottomUp, key, move).forEach((k, i) => {
        const n = $getNodeByKey(k);
        if ($isImageNode(n) && (n.getLayout().z ?? 0) !== i) n.setLayout({ z: i });
      });
      const sel = $createNodeSelection(); sel.add(key); $setSelection(sel);
    });
    const isFront = info?.wrap === 'front';
    entries.push(
      { label: 'Cut', keys: 'Ctrl+X', run: clipboard('cut') },
      { label: 'Copy', keys: 'Ctrl+C', run: clipboard('copy') },
      { label: 'Paste', keys: 'Ctrl+V', run: paste('keep') },
      'separator',
    );
    if (info && !info.drawing) {
      entries.push(
        { label: 'Save as Picture…', run: () => savePicture(info.src, info.name) },
        { label: 'Change Picture', run: () => {}, submenu: [
          { label: 'From a File…', run: () => changePicture(editor, key) },
          { label: 'From Clipboard', run: () => void changeFromClipboard(editor, key) },
          { label: 'Take Photo…', run: () => openCamera('photo', key) },
          { label: 'Scan Document…', run: () => openCamera('scan', key) },
        ] },
        'separator',
      );
    }
    const group = () => {
      const keys = info?.picked ?? [];
      if (keys.length < 2) { showEditorNotice('To group pictures, Shift+click (or Ctrl+click) each one so they are all selected, then right-click and choose Group.'); return; }
      editor.update(() => { $groupPictures(keys); });
      showEditorNotice(`${keys.length} pictures grouped. They now select and move together.`);
    };
    const ungroup = () => { editor.update(() => { $ungroupPictures(key); }); showEditorNotice('Pictures ungrouped.'); };
    const removeLink = () => { update((n) => n.setLink('')); showEditorNotice('Link removed.'); };
    entries.push(
      { label: 'Group', run: () => {}, submenu: [
        { label: (info?.picked.length ?? 0) > 1 ? `Group ${info?.picked.length} Pictures` : 'Group', run: group },
        { label: 'Ungroup', disabled: !info?.grouped, run: ungroup },
      ] },
      { label: 'Bring to Front', run: () => {}, submenu: [
        { label: 'Bring to Front', run: () => stack('front') },
        { label: 'Bring Forward', run: () => stack('forward') },
        { label: 'Bring in Front of Text', checked: isFront, run: () => wrapTo('front') },
      ] },
      { label: 'Send to Back', run: () => {}, submenu: [
        { label: 'Send to Back', disabled: !isFront, run: () => stack('back') },
        { label: 'Send Backward', disabled: !isFront, run: () => stack('backward') },
        { label: 'Send Behind Text', checked: info?.wrap === 'behind', run: () => wrapTo('behind') },
      ] },
      'separator',
      { label: info?.link ? 'Edit Hyperlink…' : 'Hyperlink…', keys: 'Ctrl+K', run: () => openPictureLink(key) },
      ...(info?.link ? [
        { label: 'Open Hyperlink', run: () => followPictureLink(info.link) },
        { label: 'Remove Hyperlink', run: removeLink },
      ] : []),
      'separator',
      { label: 'Insert Caption…', run: () => openImagePanel(key, 'caption') },
      { label: 'Wrap Text', run: () => {}, submenu: (Object.keys(WRAP_LABELS) as ImageWrap[]).map((w) => ({ label: WRAP_LABELS[w], checked: info?.wrap === w, run: () => wrapTo(w) })) },
      'separator',
      { label: 'View Alt Text…', run: () => openImagePanel(key, 'picture') },
    );
    if (info && !info.drawing) {
      entries.push(
        { label: 'Crop', run: () => openImagePanel(key, 'crop') },
        { label: 'Auto Crop', run: () => void autoCropPicture(editor, key) },
        { label: 'Crop to Shape', run: () => {}, submenu: [
          { label: 'Rectangle (no shape)', checked: !info.shape, run: () => void applyPictureShape(editor, key, null) },
          ...PICTURE_SHAPES.map((s) => ({ label: s.label, checked: info.shape === s.id, run: () => void applyPictureShape(editor, key, s.id) })),
        ] },
      );
    }
    entries.push(
      { label: 'Rotate', run: () => {}, submenu: [
        { label: 'Rotate Right 90°', run: () => turn(90) },
        { label: 'Rotate Left 90°', run: () => turn(-90) },
        { label: 'Flip Horizontal', run: () => update((n) => n.setFlip(!n.getFlip().flipH, n.getFlip().flipV)) },
        { label: 'Flip Vertical', run: () => update((n) => n.setFlip(n.getFlip().flipH, !n.getFlip().flipV)) },
      ] },
      { label: 'Size and Position…', run: () => openImagePanel(key, 'picture') },
      { label: 'Format Picture…', run: () => openImagePanel(key, 'border') },
      { label: 'Reset Picture', run: () => update((n) => { n.clearShape(); n.setRotation(0); n.setFlip(false, false); n.setBorder(null); }) },
      'separator',
      ...phoneMenu(),
      'separator',
      { label: 'Delete Picture', keys: 'Del', danger: true, run: () => editor.update(() => $getNodeByKey(key)?.remove()) },
    );
  } else {
    entries.push(
      { label: 'Cut', keys: 'Ctrl+X', run: clipboard('cut') },
      { label: 'Copy', keys: 'Ctrl+C', run: clipboard('copy') },
      { label: 'Paste: Keep Source Formatting', keys: 'Ctrl+V', run: paste('keep') },
      { label: 'Paste: Merge Formatting', run: paste('merge') },
      { label: 'Paste: Keep Text Only', keys: 'Ctrl+Shift+V', run: paste('text') },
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
    entries.push({ label: 'New comment', keys: 'Ctrl+Alt+M', run: () => editor.dispatchCommand(NEW_COMMENT_COMMAND, undefined) }, 'separator', ...phoneMenu());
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
          onClick={() => run(entry)} disabled={entry.disabled}
          onKeyDown={(e) => {
            if (entry.submenu && e.key === 'ArrowRight') { e.preventDefault(); run(entry); }
            else if (sub && e.key === 'ArrowLeft') {
              e.preventDefault(); setOpenSub(null);
              menuRef.current?.querySelector<HTMLElement>('[aria-expanded=true]')?.focus();
            }
          }}
          className="kw-menu-item"
          style={{ display: 'flex', alignItems: 'center', width: '100%', gap: 8, padding: '6px 10px 6px 6px', border: 0, borderRadius: 5, background: !sub && openSub === entry.label ? 'var(--bg-hover)' : 'transparent', color: entry.danger ? 'var(--accent-error, #dc2626)' : 'inherit', font: 'inherit', textAlign: 'left', cursor: entry.disabled ? 'default' : 'pointer', opacity: entry.disabled ? 0.45 : 1 }}>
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

/** Swaps the picture for another file, keeping its width, place, wrapping and caption (Word's "Change Picture › From a File…"). */
function changePicture(editor: LexicalEditor, key: NodeKey) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = PICTURE_ACCEPT;
  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    showEditorNotice('Preparing picture…');
    void prepareImageFile(file).then((picture) => {
      replacePicture(editor, key, picture);
      showEditorNotice(picture.note ?? 'Picture changed.');
    }).catch((error: unknown) => showEditorNotice(error instanceof Error ? error.message : 'Could not change the picture.'));
  };
  input.click();
}

/** Change Picture › From Clipboard: a picture copied from another app or a screenshot. */
async function changeFromClipboard(editor: LexicalEditor, key: NodeKey) {
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (!type) continue;
      const blob = await item.getType(type);
      const picture = await prepareImageFile(new File([blob], 'Pasted picture', { type }));
      replacePicture(editor, key, picture);
      showEditorNotice('Picture changed.');
      return;
    }
    showEditorNotice('There is no picture on the clipboard. Copy a picture first.');
  } catch {
    showEditorNotice('The browser did not allow reading the clipboard. Copy a picture, click in the document and press Ctrl+V instead.');
  }
}

/** Word's Auto Crop: trims plain margins (white borders on scans and screenshots, black bars on photos). */
async function autoCropPicture(editor: LexicalEditor, key: NodeKey) {
  const img = editor.getElementByKey(key)?.querySelector('img');
  if (!img) return;
  try {
    const cropped = await autoCrop(img);
    if (!cropped) { showEditorNotice('Nothing to trim: the picture has no plain border.'); return; }
    const shown = pictureSize(editor, key);
    editor.update(() => {
      const n = $getNodeByKey(key);
      if (!$isImageNode(n)) return;
      n.setSrc(cropped.src);
      // Same scale on the page as before, so the content stays the size it was.
      const scale = shown && img.naturalWidth ? shown.width / img.naturalWidth : 1;
      n.setDimensions(Math.max(16, Math.round(cropped.width * scale)), Math.max(16, Math.round(cropped.height * scale)));
      const sel = $createNodeSelection(); sel.add(key); $setSelection(sel);
    });
    showEditorNotice('Picture trimmed. Press Ctrl+Z to undo.');
  } catch { showEditorNotice('This picture could not be trimmed.'); }
}

/** Word's "Import from iPhone": take a photo or scan a page with a phone or the device camera. */
function phoneMenu(): Entry[] {
  return [{ label: 'Import from Phone', run: () => {}, submenu: [
    { label: 'Take Photo…', run: () => openCamera('photo') },
    { label: 'Scan Documents…', run: () => openCamera('scan') },
  ] }];
}
