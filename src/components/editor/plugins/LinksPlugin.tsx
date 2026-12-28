/**
 * Links as in Word: Ctrl/⌘+K to insert or edit, a small toolbar on the link
 * under the cursor (open, edit, copy, remove), Ctrl/⌘+click to follow,
 * typed web and email addresses become links, and links to headings in the
 * same document.
 */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { AutoLinkPlugin } from '@lexical/react/LexicalAutoLinkPlugin';
import { mergeRegister } from '@lexical/utils';
import {
  $getNearestNodeFromDOMNode,
  $getSelection,
  $setSelection,
  CLICK_COMMAND,
  COMMAND_PRIORITY_HIGH,
  COMMAND_PRIORITY_LOW,
  KEY_DOWN_COMMAND,
  type BaseSelection,
} from 'lexical';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, ExternalLink, Pencil, Unlink } from 'lucide-react';
import { LinkDialog } from '../links/LinkDialog';
import { $applyLink, $linkAt, $linkDialogDefaults, $removeLink, $selectedLink } from '../links/linkActions';
import { $findHeadingByAnchor, $listHeadings, AUTO_LINK_MATCHERS, isOpenableUrl, type HeadingEntry } from '../links/linkUtils';
import { OPEN_LINK_DIALOG_COMMAND } from '../links/linkCommands';
import { showEditorNotice } from '../editorNotice';
import { smooth } from '../../../lib/ui/motion';

interface Floating {
  url: string;
  label: string;
  rect: DOMRect;
}

export function LinksPlugin() {
  const [editor] = useLexicalComposerContext();
  const [dialog, setDialog] = useState<null | {
    initial: { text: string; url: string; newTab: boolean; editing: boolean };
    headings: HeadingEntry[];
    selection: BaseSelection | null;
  }>(null);
  const [floating, setFloating] = useState<Floating | null>(null);

  const openDialog = useCallback(() => {
    editor.read(() => {
      setDialog({ initial: $linkDialogDefaults(), headings: $listHeadings(), selection: $getSelection()?.clone() ?? null });
    });
    return true;
  }, [editor]);

  /** Follow a link: web addresses open in a new tab; #anchors scroll to their heading. */
  const follow = useCallback((url: string) => {
    if (url.startsWith('#')) {
      const key = editor.read(() => $findHeadingByAnchor(url.slice(1))?.getKey() ?? null);
      const el = key ? editor.getElementByKey(key) : null;
      if (el) {
        el.scrollIntoView({ behavior: smooth(), block: 'start' });
        editor.update(() => $findHeadingByAnchor(url.slice(1))?.selectStart());
      } else {
        showEditorNotice('The heading this link points to is no longer in the document.');
      }
      return;
    }
    if (isOpenableUrl(url)) window.open(url, '_blank', 'noopener,noreferrer');
  }, [editor]);

  useEffect(() => mergeRegister(
    editor.registerCommand(OPEN_LINK_DIALOG_COMMAND, openDialog, COMMAND_PRIORITY_LOW),
    // Ctrl/⌘+K
    editor.registerCommand(
      KEY_DOWN_COMMAND,
      (event) => {
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          // Through the command, so a selected picture can take it (picture Hyperlink).
          return editor.dispatchCommand(OPEN_LINK_DIALOG_COMMAND, undefined);
        }
        return false;
      },
      COMMAND_PRIORITY_HIGH,
    ),
    // Ctrl/⌘+click follows a link (a plain click just places the cursor, as in Word).
    editor.registerCommand(
      CLICK_COMMAND,
      (event) => {
        if (!(event.ctrlKey || event.metaKey) || !(event.target instanceof Node)) return false;
        const url = editor.read(() => $linkAt($getNearestNodeFromDOMNode(event.target as Node))?.getURL() ?? null);
        if (!url) return false;
        event.preventDefault();
        follow(url);
        return true;
      },
      COMMAND_PRIORITY_HIGH,
    ),
  ), [editor, openDialog, follow]);

  // The link toolbar follows the cursor.
  useEffect(() => {
    const read = () => {
      const info = editor.read(() => {
        const link = $selectedLink();
        if (!link) return null;
        const url = link.getURL();
        let label = url.replace(/^mailto:/, '');
        if (url.startsWith('#')) label = `Heading: ${$findHeadingByAnchor(url.slice(1))?.getTextContent() ?? '(missing)'}`;
        return { url, label, key: link.getKey() };
      });
      const el = info ? editor.getElementByKey(info.key) : null;
      setFloating(info && el ? { url: info.url, label: info.label, rect: el.getBoundingClientRect() } : null);
    };
    const onScroll = () => read();
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    // Braces matter: Lexical treats a listener's return value as a cleanup function.
    const unregister = editor.registerUpdateListener(() => { read(); });
    return () => {
      unregister();
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [editor]);

  const restore = (selection: BaseSelection | null) => {
    if (selection) $setSelection(selection.clone());
  };

  return (
    <>
      <AutoLinkPlugin matchers={AUTO_LINK_MATCHERS} />
      {floating && !dialog && createPortal(
        <div
          role="toolbar"
          aria-label="Link"
          onMouseDown={(e) => e.preventDefault()}
          style={{
            position: 'fixed', left: Math.max(8, Math.min(floating.rect.left, window.innerWidth - 360)), top: floating.rect.bottom + 6, zIndex: 900,
            display: 'flex', alignItems: 'center', gap: 2, padding: '3px 6px', maxWidth: 360,
            background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-color)',
            borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.2)', fontSize: 12,
          }}
        >
          <button type="button" onClick={() => follow(floating.url)} title={`Open ${floating.label} (Ctrl+click)`}
            style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', background: 'none', border: 'none', color: 'var(--brand-primary)', cursor: 'pointer', textAlign: 'left', fontSize: 12 }}>
            {floating.label}
          </button>
          {[
            { title: 'Open link', icon: <ExternalLink size={14} />, run: () => follow(floating.url) },
            { title: 'Edit link', icon: <Pencil size={14} />, run: () => openDialog() },
            {
              title: 'Copy link address',
              icon: <Copy size={14} />,
              run: () => {
                void navigator.clipboard?.writeText(floating.url).then(() => showEditorNotice('Link address copied.'), () => undefined);
              },
            },
            { title: 'Remove link', icon: <Unlink size={14} />, run: () => editor.update(() => { $removeLink(); }) },
          ].map((b) => (
            <button key={b.title} type="button" title={b.title} aria-label={b.title} onClick={b.run}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 4, display: 'flex' }}>
              {b.icon}
            </button>
          ))}
        </div>,
        document.body,
      )}
      {dialog && createPortal(
        <LinkDialog
          initial={dialog.initial}
          headings={dialog.headings}
          onClose={() => { setDialog(null); editor.focus(); }}
          onRemove={() => {
            editor.update(() => { restore(dialog.selection); $removeLink(); });
            setDialog(null);
            editor.focus();
          }}
          onApply={(target) => {
            let ok = false;
            editor.update(() => { restore(dialog.selection); ok = $applyLink(target); });
            if (!ok) showEditorNotice('The link couldn’t be added here.');
            setDialog(null);
            editor.focus();
          }}
        />,
        document.body,
      )}
    </>
  );
}

