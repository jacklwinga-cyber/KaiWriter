import type {ImagePayload} from '../nodes/ImageNode';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $wrapNodeInElement, mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $createRangeSelection,
  $insertNodes,
  $isRootOrShadowRoot,
  $setSelection,
  COMMAND_PRIORITY_EDITOR,
  COMMAND_PRIORITY_HIGH,
  DRAGOVER_COMMAND,
  DROP_COMMAND,
  PASTE_COMMAND,
} from 'lexical';
import { useEffect, useState } from 'react';

import { $createImageNode, ImageNode } from '../nodes/ImageNode';

import {INSERT_IMAGE_COMMAND} from '../editorCommands';
import { looksLikePicture } from '../../../lib/imageImport';
import { addPictures, CHOOSE_PICTURE_LAYOUT_EVENT, insertPictureFiles, insertPrepared, OPEN_CAMERA_EVENT, PICTURE_FAILURES_EVENT, replacePicture, type PictureFailure, type PicturesPerRow, type CameraMode } from '../insert/insertPictureFiles';
import { CameraDialog } from '../insert/CameraDialog';
import { PictureLinkDialog } from '../insert/PictureLinkDialog';
import { OPEN_PICTURE_LINK_EVENT } from '../nodes/pictureGroup';
import { $isImageNode } from '../nodes/ImageNode';
import { $getNodeByKey, $getSelection, $isNodeSelection, $isRangeSelection, type BaseSelection } from 'lexical';
import { OPEN_LINK_DIALOG_COMMAND } from '../links/linkCommands';
import { showEditorNotice } from '../editorNotice';
import type { NodeKey } from 'lexical';
import { PictureFailuresDialog } from '../insert/PictureFailuresDialog';
import { PictureLayoutDialog } from '../insert/PictureLayoutDialog';

/** Files in a drop or paste that are pictures (camera RAW and HEIC included). */
function pictureFiles(data: DataTransfer | null): File[] {
  return data ? [...data.files].filter(looksLikePicture) : [];
}

export function ImagesPlugin() {
  const [editor] = useLexicalComposerContext();
  const [choosing, setChoosing] = useState<File[] | null>(null);
  const [failed, setFailed] = useState<{ failures: PictureFailure[]; perRow: PicturesPerRow; inserted: number } | null>(null);
  useEffect(() => {
    const show = (event: Event) => setFailed((event as CustomEvent<{ failures: PictureFailure[]; perRow: PicturesPerRow; inserted: number }>).detail);
    window.addEventListener(PICTURE_FAILURES_EVENT, show);
    return () => window.removeEventListener(PICTURE_FAILURES_EVENT, show);
  }, []);
  const [linking, setLinking] = useState<{ key: NodeKey; url: string } | null>(null);
  const [camera, setCamera] = useState<{ mode: CameraMode; replaceKey?: NodeKey } | null>(null);

  useEffect(() => {
    const onChoose = (e: Event) => setChoosing((e as CustomEvent<{ files: File[] }>).detail.files);
    window.addEventListener(CHOOSE_PICTURE_LAYOUT_EVENT, onChoose);
    const onCamera = (e: Event) => setCamera((e as CustomEvent<{ mode: CameraMode; replaceKey?: NodeKey }>).detail);
    window.addEventListener(OPEN_CAMERA_EVENT, onCamera);
    const onLink = (e: Event) => {
      const { key } = (e as CustomEvent<{ key: NodeKey }>).detail;
      const url = editor.read(() => { const n = $getNodeByKey(key); return $isImageNode(n) ? n.getLink() : null; });
      if (url !== null) setLinking({ key, url });
    };
    window.addEventListener(OPEN_PICTURE_LINK_EVENT, onLink);
    return () => { window.removeEventListener(CHOOSE_PICTURE_LAYOUT_EVENT, onChoose); window.removeEventListener(OPEN_CAMERA_EVENT, onCamera); window.removeEventListener(OPEN_PICTURE_LINK_EVENT, onLink); };
  }, [editor]);

  // Ctrl/⌘+K with a picture selected links the picture, as in Word.
  // Keep a picture selection when the browser drops a stray text cursor into the page
  // without the person clicking or typing (Chrome does this after a picture is clicked),
  // which would otherwise deselect the pictures as soon as the mouse moves away.
  useEffect(() => {
    let lastInput = 0;
    let pictures: { selection: BaseSelection; at: number } | null = null;
    const input = () => { lastInput = performance.now(); };
    const events = ['pointerdown', 'keydown', 'compositionstart', 'beforeinput', 'drop', 'paste'] as const;
    events.forEach((t) => document.addEventListener(t, input, true));
    const stop = editor.registerUpdateListener(({ editorState, prevEditorState, tags }) => {
      editorState.read(() => {
        const sel = $getSelection();
        if ($isNodeSelection(sel) && sel.getNodes().some($isImageNode)) {
          if (!pictures || !prevEditorState.read(() => $isNodeSelection($getSelection()))) pictures = { selection: sel.clone(), at: performance.now() };
          return;
        }
        const saved = pictures;
        pictures = null;
        if (!saved || tags.has('collaboration') || lastInput > saved.at || !$isRangeSelection(sel) || !sel.isCollapsed()) return;
        const keys = saved.selection.getNodes().map((n) => n.getKey());
        if (!keys.length || !keys.every((k) => $isImageNode($getNodeByKey(k)))) return;
        queueMicrotask(() => editor.update(() => $setSelection(saved.selection.clone()), { tag: 'history-merge' }));
      });
    });
    return () => { stop(); events.forEach((t) => document.removeEventListener(t, input, true)); };
  }, [editor]);

  useEffect(() => editor.registerCommand(OPEN_LINK_DIALOG_COMMAND, () => {
    const key = editor.read(() => { const sel = $getSelection(); const n = $isNodeSelection(sel) ? sel.getNodes()[0] : null; return $isImageNode(n) ? n.getKey() : null; });
    if (!key) return false;
    const url = editor.read(() => { const n = $getNodeByKey(key); return $isImageNode(n) ? n.getLink() : ''; });
    setLinking({ key, url });
    return true;
  }, COMMAND_PRIORITY_HIGH), [editor]);

  useEffect(() => {
    if (!editor.hasNodes([ImageNode])) {
      throw new Error('ImagesPlugin: ImageNode not registered on editor');
    }

    return mergeRegister(
      editor.registerCommand<ImagePayload>(
        INSERT_IMAGE_COMMAND,
        (payload) => {
          const imageNode = $createImageNode(payload);
          $insertNodes([imageNode]);
          if ($isRootOrShadowRoot(imageNode.getParentOrThrow())) {
            $wrapNodeInElement(imageNode, $createParagraphNode).selectEnd();
          }
          return true;
        },
        COMMAND_PRIORITY_EDITOR,
      ),
      // Drag photos straight from Finder, Files or Photos onto the page.
      editor.registerCommand<DragEvent>(DRAGOVER_COMMAND, (event) => {
        if (![...(event.dataTransfer?.types ?? [])].includes('Files')) return false;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        return true;
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand<DragEvent>(DROP_COMMAND, (event) => {
        const files = pictureFiles(event.dataTransfer);
        if (!files.length || !editor.isEditable()) return false;
        event.preventDefault();
        // Put the cursor where the picture was dropped.
        const range = document.caretRangeFromPoint?.(event.clientX, event.clientY);
        if (range) {
          editor.update(() => {
            const selection = $createRangeSelection();
            selection.applyDOMRange(range);
            $setSelection(selection);
          });
        }
        addPictures(editor, files);
        return true;
      }, COMMAND_PRIORITY_HIGH),
      // Pasting a copied photo file (not a picture inside copied web or Word content, which the paste clean-up handles).
      editor.registerCommand<ClipboardEvent | KeyboardEvent | InputEvent>(PASTE_COMMAND, (event) => {
        const data = 'clipboardData' in event ? event.clipboardData : null;
        const files = pictureFiles(data);
        if (!files.length || !editor.isEditable()) return false;
        if (data?.types.includes('text/html') || data?.types.includes('text/rtf')) return false;
        event.preventDefault();
        addPictures(editor, files);
        return true;
      }, COMMAND_PRIORITY_HIGH),
    );
  }, [editor]);

  if (linking) {
    const close = () => { setLinking(null); editor.focus(); };
    const set = (url: string) => { editor.update(() => { const n = $getNodeByKey(linking.key); if ($isImageNode(n)) n.setLink(url); }); close(); showEditorNotice(url ? 'Link added. Ctrl+click (⌘+click) the picture to open it.' : 'Link removed.'); };
    return <PictureLinkDialog initial={linking.url} onApply={set} onRemove={() => set('')} onClose={close} />;
  }
  if (failed) {
    const again = (files: File[]) => { const perRow = failed.perRow; setFailed(null); editor.focus(); void insertPictureFiles(editor, files, perRow); };
    return <PictureFailuresDialog failures={failed.failures} inserted={failed.inserted} onRetry={again} onReplace={again} onClose={() => { setFailed(null); editor.focus(); }} />;
  }
  if (camera) {
    const close = () => { setCamera(null); editor.focus(); };
    return (
      <CameraDialog mode={camera.mode} replacing={Boolean(camera.replaceKey)} onCancel={close}
        onInsert={(pictures, perRow) => {
          const scan = camera.mode;
          close();
          if (camera.replaceKey) { replacePicture(editor, camera.replaceKey, pictures[0]); showEditorNotice('Picture changed.'); return; }
          const stamp = new Date().toLocaleDateString('en-GB');
          insertPrepared(editor, pictures.map((p, i) => ({ ...p, name: `${scan === 'scan' ? 'Scanned page' : 'Photo'} ${i + 1}, ${stamp}` })), perRow);
          showEditorNotice(pictures.length === 1 ? 'Inserted.' : `${pictures.length} inserted.`);
        }} />
    );
  }
  return choosing ? (
    <PictureLayoutDialog count={choosing.length} onCancel={() => { setChoosing(null); editor.focus(); }}
      onChoose={(perRow) => { const files = choosing; setChoosing(null); editor.focus(); void insertPictureFiles(editor, files, perRow); }} />
  ) : null;
}
