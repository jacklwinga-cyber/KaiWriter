import { $createNodeSelection, $createParagraphNode, $createTextNode, $getNodeByKey, $getSelection, $insertNodes, $isRangeSelection, $isTextNode, $setSelection, type BaseSelection, type LexicalEditor, type NodeKey } from 'lexical';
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

/** A picture file that could not be inserted, and why. */
export interface PictureFailure { file: File; reason: string }

export const PICTURE_FAILURES_EVENT = 'kaiwriter:picture-failures';

/** How many pictures are prepared at the same time: two keeps a phone responsive and halves the wait. */
const AT_ONCE = 2;

/** Where the cursor was when the person chose the pictures. */
function rememberPlace(editor: LexicalEditor): BaseSelection | null {
  return editor.getEditorState().read(() => $getSelection()?.clone() ?? null);
}

/**
 * Put the cursor back where the pictures were asked for, if that place still
 * exists: people keep typing or click elsewhere while photos are prepared.
 */
function $returnTo(place: BaseSelection | null): boolean {
  if (!place || !$isRangeSelection(place)) return false;
  const ok = [place.anchor, place.focus].every((point) => {
    const node = $getNodeByKey(point.key);
    if (!node || !node.isAttached()) return false;
    const size = $isTextNode(node) ? node.getTextContentSize() : 'getChildrenSize' in node ? (node as unknown as { getChildrenSize(): number }).getChildrenSize() : 0;
    return point.offset <= size;
  });
  if (ok) $setSelection(place.clone());
  return ok;
}

/**
 * Reads picture files (any format the person has: JPEG, PNG, DNG, HEIC, TIFF,
 * SVG…) and inserts them where the cursor was when they were chosen, one per
 * line or in rows of two or three. Pictures that fail are never dropped
 * silently: they are listed with the reason and can be tried again.
 */
export async function insertPictureFiles(editor: LexicalEditor, files: File[], perRow: PicturesPerRow = 1): Promise<void> {
  const place = rememberPlace(editor);
  const results: Array<{ picture: PreparedImage } | { error: string }> = new Array(files.length);
  let next = 0, finished = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      try { results[i] = { picture: await prepareImageFile(files[i]) }; }
      catch (error) { results[i] = { error: error instanceof Error ? error.message : `“${files[i].name}” could not be read.` }; }
      finished += 1;
      showEditorNotice(files.length > 1 ? `Preparing pictures… ${finished} of ${files.length}` : 'Preparing picture…');
      // Let the page draw between pictures, so typing and scrolling stay smooth.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  };
  if (files.length > 1) showEditorNotice(`Preparing pictures… 0 of ${files.length}`);
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, files.length) }, worker));

  const ready: Array<PreparedImage & { name: string }> = [];
  const failures: PictureFailure[] = [];
  const notes: string[] = [];
  results.forEach((result, i) => {
    if ('picture' in result) {
      ready.push({ ...result.picture, name: files[i].name.replace(/\.[^.]+$/, '') });
      if (result.picture.note) notes.push(result.picture.note);
    } else failures.push({ file: files[i], reason: result.error });
  });

  if (ready.length) insertPrepared(editor, ready, perRow, place);
  if (failures.length) window.dispatchEvent(new CustomEvent<{ failures: PictureFailure[]; perRow: PicturesPerRow; inserted: number }>(PICTURE_FAILURES_EVENT, { detail: { failures, perRow, inserted: ready.length } }));
  const done = !ready.length ? 'No pictures were inserted.' : ready.length === 1 ? 'Picture inserted.' : `${ready.length} pictures inserted${perRow > 1 ? `, ${perRow} per row` : ''}.`;
  const failed = failures.length ? ` ${failures.length} could not be inserted: see the list.` : '';
  showEditorNotice(`${done}${failed}${notes.length ? ` ${notes.join(' ')}` : ''}`);
}

/** Pictures already prepared (from files or the camera), inserted at the cursor in rows. */
export function insertPrepared(editor: LexicalEditor, pictures: Array<{ src: string; width: number; height: number; name: string }>, perRow: PicturesPerRow = 1, place: BaseSelection | null = null): void {
  const width = textWidth(editor);
  editor.update(() => {
    // If the person has moved on (typing or clicking elsewhere), put the pictures where they
    // were asked for and leave the cursor where the person is working now.
    const now = $getSelection();
    const movedOn = Boolean(place && now && !now.is(place));
    const working = movedOn ? now!.clone() : null;
    $returnTo(place);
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
    if (working) $returnTo(working);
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
