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
import { addPictures, CHOOSE_PICTURE_LAYOUT_EVENT, insertPictureFiles, insertPrepared, OPEN_CAMERA_EVENT, replacePicture, type CameraMode } from '../insert/insertPictureFiles';
import { CameraDialog } from '../insert/CameraDialog';
import { showEditorNotice } from '../editorNotice';
import type { NodeKey } from 'lexical';
import { PictureLayoutDialog } from '../insert/PictureLayoutDialog';

/** Files in a drop or paste that are pictures (camera RAW and HEIC included). */
function pictureFiles(data: DataTransfer | null): File[] {
  return data ? [...data.files].filter(looksLikePicture) : [];
}

export function ImagesPlugin() {
  const [editor] = useLexicalComposerContext();
  const [choosing, setChoosing] = useState<File[] | null>(null);
  const [camera, setCamera] = useState<{ mode: CameraMode; replaceKey?: NodeKey } | null>(null);

  useEffect(() => {
    const onChoose = (e: Event) => setChoosing((e as CustomEvent<{ files: File[] }>).detail.files);
    window.addEventListener(CHOOSE_PICTURE_LAYOUT_EVENT, onChoose);
    const onCamera = (e: Event) => setCamera((e as CustomEvent<{ mode: CameraMode; replaceKey?: NodeKey }>).detail);
    window.addEventListener(OPEN_CAMERA_EVENT, onCamera);
    return () => { window.removeEventListener(CHOOSE_PICTURE_LAYOUT_EVENT, onChoose); window.removeEventListener(OPEN_CAMERA_EVENT, onCamera); };
  }, []);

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
