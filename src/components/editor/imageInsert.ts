/**
 * Inserting images: the insert command's logic, and the file pipeline shared by
 * the Picture button, paste and drop. Kept out of the plugin component file so
 * React fast refresh keeps working.
 */
import { $dfs, $wrapNodeInElement } from '@lexical/utils';
import {
  $createParagraphNode,
  $createRangeSelection,
  $getNearestNodeFromDOMNode,
  $getRoot,
  $getSelection,
  $insertNodes,
  $isNodeSelection,
  $isRootOrShadowRoot,
  $isTextNode,
  $setSelection,
  createCommand,
  type LexicalCommand,
  type LexicalEditor,
} from 'lexical';
import { $createImageNode, type ImageNode, type ImagePayload } from './nodes/ImageNode';
import { ImageInsertError, isImageFile, prepareImageFile } from '../../lib/imageProcessing';
import { isRemoteImageSrc, prepareRemoteImage, type RemoteFetchOptions } from '../../lib/remoteImages';
import { $isImageNode } from './nodes/ImageNode';

export const INSERT_IMAGE_COMMAND: LexicalCommand<ImagePayload> = createCommand(
  'INSERT_IMAGE_COMMAND',
);

/** Fired on window when an image couldn't be inserted; detail is a user-facing message. */
export const IMAGE_INSERT_ERROR_EVENT = 'kaiwriter:image-insert-error';

export function reportImageError(message: string) {
  window.dispatchEvent(new CustomEvent(IMAGE_INSERT_ERROR_EVENT, { detail: message }));
}

/** Image files carried by a paste or drop, if it is an image paste rather than a text paste. */
export function imageFilesFrom(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files ?? []).filter(isImageFile);
  if (!files.length) return [];
  // Copying text from a web page or Word can also carry an image file; let that paste as text.
  const text = data.getData('text/plain');
  return text.trim() ? [] : files;
}

/** Decode, downscale and insert files one after another (keeps their order). */
export async function insertImageFiles(editor: LexicalEditor, files: File[]): Promise<void> {
  for (const file of files) {
    try {
      const image = await prepareImageFile(file);
      editor.dispatchCommand(INSERT_IMAGE_COMMAND, { src: image.src, altText: image.altText });
    } catch (err) {
      reportImageError(err instanceof ImageInsertError ? err.message : 'Could not insert the image.');
    }
  }
}

/** Put the caret where the pointer is (for drops). */
export function $setCaretFromPoint(event: DragEvent): void {
  const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  let node: Node | null = null;
  let offset = 0;
  if (doc.caretPositionFromPoint) {
    const pos = doc.caretPositionFromPoint(event.clientX, event.clientY);
    if (pos) ({ offsetNode: node, offset } = pos);
  } else if (document.caretRangeFromPoint) {
    const range = document.caretRangeFromPoint(event.clientX, event.clientY);
    if (range) {
      node = range.startContainer;
      offset = range.startOffset;
    }
  }
  if (!node) return;
  const lexicalNode = $getNearestNodeFromDOMNode(node);
  if (!$isTextNode(lexicalNode)) return;
  const selection = $createRangeSelection();
  const at = Math.min(offset, lexicalNode.getTextContentSize());
  selection.anchor.set(lexicalNode.getKey(), at, 'text');
  selection.focus.set(lexicalNode.getKey(), at, 'text');
  $setSelection(selection);
}

/**
 * Insert an image at the selection. With an image (or other object) selected,
 * the new image goes after it, as in Word, instead of replacing it.
 */
export function $insertImage(payload: ImagePayload): boolean {
  $insertImageNode($createImageNode(payload));
  return true;
}

/** Put a picture at the selection (after a selected picture, or at the caret). */
export function $insertImageNode(imageNode: ImageNode): void {
  const selection = $getSelection();
  if ($isNodeSelection(selection)) {
    const nodes = selection.getNodes();
    const last = nodes[nodes.length - 1];
    if (last) {
      last.insertAfter(imageNode);
      if ($isRootOrShadowRoot(imageNode.getParentOrThrow())) {
        $wrapNodeInElement(imageNode, $createParagraphNode);
      }
      imageNode.selectNext();
      return;
    }
  }
  if (!selection) {
    // Nothing selected anywhere: add the image at the end of the document.
    $getRoot().selectEnd();
  }
  $insertNodes([imageNode]);
  if ($isRootOrShadowRoot(imageNode.getParentOrThrow())) {
    $wrapNodeInElement(imageNode, $createParagraphNode).selectEnd();
  }
}


/**
 * Copy pictures that still point at the web (from a pasted web page, an
 * imported HTML file or an older document) into the document, so they keep
 * working offline and in exports. Each address is tried once per session;
 * if the site refuses, the picture stays linked and the user is told once.
 */
export function createRemoteImageCopier(editor: LexicalEditor, options: () => RemoteFetchOptions) {
  const attempted = new Set<string>();
  const queue: string[] = [];
  let running = false;
  let failures = 0;

  const run = async () => {
    if (running) return;
    running = true;
    while (queue.length) {
      const src = queue.shift()!;
      try {
        const image = await prepareRemoteImage(src, options());
        editor.update(() => {
          for (const { node } of $dfs()) {
            if ($isImageNode(node) && node.getSrc() === src) node.setSrc(image.src);
          }
        }, { tag: 'history-merge' });
      } catch {
        failures += 1;
      }
    }
    running = false;
    if (failures) {
      reportImageError(failures === 1
        ? 'A picture from the web couldn’t be copied into the document (the site doesn’t allow it). It’s still shown from the web, but may be missing offline and in exports.'
        : `${failures} pictures from the web couldn’t be copied into the document. They’re still shown from the web, but may be missing offline and in exports.`);
      failures = 0;
    }
  };

  return (sources: string[]) => {
    for (const src of sources) {
      if (!isRemoteImageSrc(src) || attempted.has(src)) continue;
      attempted.add(src);
      queue.push(src);
    }
    void run();
  };
}
