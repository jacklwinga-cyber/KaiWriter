import { $createNodeSelection, $createParagraphNode, $createTextNode, $getNodeByKey, $getSelection, $insertNodes, $isRangeSelection, $setSelection, type LexicalEditor, type NodeKey } from 'lexical';
import { $isImageNode } from '../nodes/ImageNode';
import { pictureSize } from '../picture/pictureSelection';
import { INSERT_IMAGE_COMMAND } from '../editorCommands';
import { fitOnPage, prepareImageFile, type PreparedImage } from '../../../lib/imageImport';
import { showEditorNotice } from '../editorNotice';

/** How several pictures are laid out when inserted together: 1 = one per line, 2 or 3 side by side. */
export type PicturesPerRow = 1 | 2 | 3;

/** Space between pictures side by side, in CSS px (a space character plus a little room). */
const GAP = 10;

/** Width of the text area on the page, in CSS px (follows paper size and margins). */
export function textWidth(editor: LexicalEditor): number {
  const root = editor.getRootElement();
  if (!root) return 600;
  const cs = getComputedStyle(root);
  const width = root.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
  return width > 100 ? Math.floor(width) : 600;
}

/** The size of one picture in a row of `perRow` across `width` px. */
export function cellSize(picture: { width: number; height: number }, perRow: PicturesPerRow, width: number): { width: number; height: number } | null {
  if (perRow === 1) return fitOnPage(picture.width, picture.height, Math.min(width, 600));
  const cell = Math.floor((width - GAP * (perRow - 1)) / perRow) - 2;
  // Portrait photos may be a third taller than they are wide, so rows stay tidy.
  return fitOnPage(picture.width, picture.height, cell, Math.round(cell * 4 / 3));
}

/**
 * Reads picture files (any format the person has: JPEG, PNG, DNG, HEIC, TIFF…)
 * and inserts them at the cursor, one per line or in rows of two or three.
 */
export async function insertPictureFiles(editor: LexicalEditor, files: File[], perRow: PicturesPerRow = 1): Promise<void> {
  const ready: Array<{ file: File; picture: PreparedImage }> = [];
  const notes: string[] = [];
  let index = 0;
  for (const file of files) {
    index += 1;
    showEditorNotice(files.length > 1 ? `Preparing pictures… ${index} of ${files.length}` : 'Preparing picture…');
    try {
      const picture = await prepareImageFile(file);
      ready.push({ file, picture });
      if (picture.note) notes.push(picture.note);
    } catch (error) {
      notes.push(error instanceof Error ? error.message : `Could not insert ${file.name}.`);
    }
  }
  if (!ready.length) { showEditorNotice(notes[0] ?? 'No pictures were inserted.'); return; }

  insertPrepared(editor, ready.map(({ file, picture }) => ({ ...picture, name: file.name.replace(/\.[^.]+$/, '') })), perRow);
  const done = ready.length === 1 ? 'Picture inserted.' : `${ready.length} pictures inserted${perRow > 1 ? `, ${perRow} per row` : ''}.`;
  showEditorNotice(notes.length ? `${done} ${notes.join(' ')}` : done);
}

/** Pictures already prepared (from files or the camera), inserted at the cursor in rows. */
export function insertPrepared(editor: LexicalEditor, pictures: Array<{ src: string; width: number; height: number; name: string }>, perRow: PicturesPerRow = 1): void {
  const width = textWidth(editor);
  editor.update(() => {
    pictures.forEach((picture, i) => {
      if (i > 0) {
        const selection = $getSelection();
        if (perRow === 1 || i % perRow === 0) {
          // Next line: a new paragraph keeps rows straight and lets text go between them.
          if ($isRangeSelection(selection)) selection.insertParagraph();
          else $insertNodes([$createParagraphNode()]);
        } else {
          $insertNodes([$createTextNode(' ')]);
        }
      }
      editor.dispatchCommand(INSERT_IMAGE_COMMAND, { src: picture.src, altText: picture.name, ...(cellSize(picture, perRow, width) ?? {}) });
    });
  });
}

/** Swaps a picture in the document for another, keeping its width, place, wrapping and caption. */
export function replacePicture(editor: LexicalEditor, key: NodeKey, picture: { src: string; width: number; height: number }): void {
  const shown = pictureSize(editor, key);
  editor.update(() => {
    const n = $getNodeByKey(key);
    if (!$isImageNode(n)) return;
    n.setSrc(picture.src);
    // Keep the width it had, but never taller than a new picture would be.
    const fit = shown && picture.width && picture.height ? fitOnPage(picture.width, picture.height, shown.width) : null;
    if (fit) n.setDimensions(fit.width, fit.height);
    const sel = $createNodeSelection(); sel.add(key); $setSelection(sel);
  });
}

export const CHOOSE_PICTURE_LAYOUT_EVENT = 'kaiwriter:choose-picture-layout';

/** One picture goes straight in; for several, ask how to lay them out first (the dialog lives in ImagesPlugin). */
export function addPictures(editor: LexicalEditor, files: File[]): void {
  if (files.length === 1) { void insertPictureFiles(editor, files); return; }
  window.dispatchEvent(new CustomEvent(CHOOSE_PICTURE_LAYOUT_EVENT, { detail: { files } }));
}

export const OPEN_CAMERA_EVENT = 'kaiwriter:open-camera';
export type CameraMode = 'photo' | 'scan';

/** Opens the camera window (lives in ImagesPlugin): take a photo or scan a page, to insert or to replace a picture. */
export function openCamera(mode: CameraMode, replaceKey?: NodeKey): void {
  window.dispatchEvent(new CustomEvent(OPEN_CAMERA_EVENT, { detail: { mode, replaceKey } }));
}
