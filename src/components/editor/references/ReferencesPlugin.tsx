/**
 * References: keeps the reference index up to date, and inserts bookmarks,
 * footnotes and endnotes, captions, cross-references and tables of contents.
 */
import { useEffect } from 'react';
import { typingDebounce } from '../typingOnly';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $dfs, $insertNodeToNearestRoot, mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $insertNodes,
  $isElementNode,
  $isRangeSelection,
  $isNodeSelection,
  $setSelection,
  type RangeSelection,
  COMMAND_PRIORITY_EDITOR,
  COMMAND_PRIORITY_NORMAL,
  KEY_DOWN_COMMAND,
  type LexicalNode,
} from 'lexical';
const CAPTION_STYLE = 'font-size: 12px; color: #44546a;';
import { pageOfElement, setReferenceIndex } from './referenceStore';
import { $buildIndex, $tocEntries } from './referenceIndex';
import { notesToOpen } from './goTo';
import {
  $createBookmarkNode,
  $createCaptionNumberNode,
  $createCrossRefNode,
  $createNoteNode,
  $createTocNode,
  $isBookmarkNode,
  $isTocNode,
  INSERT_BOOKMARK_COMMAND,
  INSERT_CAPTION_COMMAND,
  INSERT_CROSS_REF_COMMAND,
  INSERT_NOTE_COMMAND,
  INSERT_TOC_COMMAND,
  UPDATE_TOC_COMMAND,
} from './ReferenceNodes';

export function ReferencesPlugin(): null {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    let lastSelection: RangeSelection | null = null;
    const rememberSelection = editor.registerUpdateListener(({ editorState }) => editorState.read(() => { const s = $getSelection(); if ($isRangeSelection(s)) lastSelection = s.clone(); }));
    const refresh = () => editor.getEditorState().read(() => setReferenceIndex(editor, $buildIndex()));
    refresh();
    // A table opened from Word has no page numbers yet: fill them in once the pages are laid out.
    const needsPages = editor.getEditorState().read(() => $dfs().some(({ node }) => $isTocNode(node) && node.getEntries().some((e) => !e.page)));
    const firstPages = needsPages ? window.setTimeout(() => editor.dispatchCommand(UPDATE_TOC_COMMAND, 'pages'), 1500) : 0;
    const pageOf = (key: string) => pageOfElement(editor, editor.getElementByKey(key)) ?? '';

    const insertInline = (node: LexicalNode) => {
      // A ribbon click can take the cursor away from the page: use where it last was.
      if (!$isRangeSelection($getSelection()) && lastSelection && lastSelection.anchor.getNode().isAttached()) $setSelection(lastSelection.clone());
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        // Like Word: the mark goes after the selected text.
        const end = selection.isBackward() ? selection.anchor : selection.focus;
        selection.anchor.set(end.key, end.offset, end.type);
        selection.focus.set(end.key, end.offset, end.type);
        $insertNodes([node]);
        return true;
      }
      return false;
    };

    // While typing, the whole-document index waits for a pause; other changes update it at once.
    const [refreshSoon, cancelRefresh] = typingDebounce(refresh);
    return mergeRegister(
      rememberSelection,
      () => window.clearTimeout(firstPages),
      cancelRefresh,
      editor.registerUpdateListener(refreshSoon),
      editor.registerCommand(INSERT_BOOKMARK_COMMAND, (name) => {
        // A name in use moves to the new place (as in Word).
        for (const { node } of $dfs()) if ($isBookmarkNode(node) && node.getName() === name) node.remove();
        return insertInline($createBookmarkNode(name));
      }, COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(INSERT_NOTE_COMMAND, (kind) => {
        const note = $createNoteNode(kind);
        notesToOpen.add(note.getNoteId());
        return insertInline(note);
      }, COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(INSERT_CROSS_REF_COMMAND, ({ target, show }) => insertInline($createCrossRefNode(target, show)), COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(INSERT_CAPTION_COMMAND, ({ label, text, below }) => {
        const selection = $getSelection();
        const anchorNode = $isRangeSelection(selection) ? selection.anchor.getNode() : $isNodeSelection(selection) ? selection.getNodes()[0] : null;
        let block: LexicalNode | null = anchorNode;
        while (block && block.getParent() && block.getParent() !== $getRoot()) block = block.getParent();
        const caption = $createParagraphNode();
        // Word's Caption look: small, italic, blue-grey.
        const captionText = (t: string) => $createTextNode(t).setStyle(CAPTION_STYLE).toggleFormat('italic');
        caption.append(captionText(`${label} `), $createCaptionNumberNode(label));
        if (text.trim()) caption.append(captionText(`: ${text.trim()}`));
        if (block) {
          if (below) block.insertAfter(caption); else block.insertBefore(caption);
        } else $getRoot().append(caption);
        caption.selectEnd();
        return true;
      }, COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(INSERT_TOC_COMMAND, ({ levels }) => {
        const toc = $createTocNode(levels, $tocEntries(levels, pageOf));
        const selection = $getSelection();
        // At the start of a block: put the table above it (rather than splitting it).
        if ($isRangeSelection(selection) && selection.isCollapsed() && selection.anchor.offset === 0) {
          let block: LexicalNode | null = selection.anchor.getNode();
          while (block && block.getParent() && block.getParent() !== $getRoot()) block = block.getParent();
          const first = block && $isElementNode(block) ? block.getFirstDescendant() : null;
          const atStart = block && (block.getTextContent() === '' || !first || first.getKey() === selection.anchor.key || block.getKey() === selection.anchor.key);
          if (block && atStart) { block.insertBefore(toc); return true; }
        }
        $insertNodeToNearestRoot(toc);
        // Pages settle after the table itself is laid out: refresh the numbers then.
        window.setTimeout(() => editor.dispatchCommand(UPDATE_TOC_COMMAND, 'pages'), 1500);
        return true;
      }, COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(UPDATE_TOC_COMMAND, (mode) => {
        for (const { node } of $dfs()) {
          if (!$isTocNode(node)) continue;
          if (mode === 'all') node.setEntries($tocEntries(node.getLevels(), pageOf));
          else {
            const fresh = $tocEntries(9, pageOf);
            node.setEntries(node.getEntries().map((e) => {
              const match = fresh.find((f) => (e.anchor && f.anchor === e.anchor) || f.text === e.text);
              return match ? { ...e, anchor: e.anchor ?? match.anchor, page: match.page } : e;
            }));
          }
        }
        return true;
      }, COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
        if (!(event.ctrlKey || event.metaKey) || !event.altKey || event.shiftKey) return false;
        const key = event.key.toLowerCase();
        const code = event.code;
        if (key === 'f' || code === 'KeyF') { event.preventDefault(); return editor.dispatchCommand(INSERT_NOTE_COMMAND, 'footnote'); }
        if (key === 'd' || code === 'KeyD') { event.preventDefault(); return editor.dispatchCommand(INSERT_NOTE_COMMAND, 'endnote'); }
        return false;
      }, COMMAND_PRIORITY_NORMAL),
    );
  }, [editor]);

  return null;
}
