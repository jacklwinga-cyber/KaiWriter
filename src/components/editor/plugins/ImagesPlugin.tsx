import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister } from '@lexical/utils';
import {
  $getNodeByKey,
  COMMAND_PRIORITY_CRITICAL,
  COMMAND_PRIORITY_EDITOR,
  DRAGOVER_COMMAND,
  DROP_COMMAND,
  PASTE_COMMAND,
} from 'lexical';
import { useEffect, useRef, useState } from 'react';

import { $isImageNode, ImageNode } from '../nodes/ImageNode';
import type { ImagePayload } from '../nodes/ImageNode';
import { useAuth } from '../../../contexts/AuthProvider';
import {
  $insertImage,
  createRemoteImageCopier,
  $setCaretFromPoint,
  IMAGE_INSERT_ERROR_EVENT,
  imageFilesFrom,
  INSERT_IMAGE_COMMAND,
  insertImageFiles,
} from '../imageInsert';


export function ImagesPlugin() {
  const [editor] = useLexicalComposerContext();
  const [notice, setNotice] = useState<string | null>(null);
  const { accessToken } = useAuth();
  const tokenRef = useRef(accessToken);
  useEffect(() => {
    tokenRef.current = accessToken;
  }, [accessToken]);

  // Pictures that still point at the web are copied into the document.
  useEffect(() => {
    const copy = createRemoteImageCopier(editor, () => ({ accessToken: tokenRef.current }));
    return editor.registerMutationListener(ImageNode, (mutations) => {
      const sources: string[] = [];
      editor.getEditorState().read(() => {
        for (const [key, mutation] of mutations) {
          if (mutation === 'destroyed') continue;
          const node = $getNodeByKey(key);
          if ($isImageNode(node)) sources.push(node.getSrc());
        }
      });
      if (sources.length) copy(sources);
    });
  }, [editor]);

  // Show insert errors from any path (Picture button, paste, drop) briefly on the page.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onError = (e: Event) => {
      setNotice((e as CustomEvent<string>).detail);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setNotice(null), 8000);
    };
    window.addEventListener(IMAGE_INSERT_ERROR_EVENT, onError);
    return () => {
      window.removeEventListener(IMAGE_INSERT_ERROR_EVENT, onError);
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!editor.hasNodes([ImageNode])) {
      throw new Error('ImagesPlugin: ImageNode not registered on editor');
    }

    return mergeRegister(
      editor.registerCommand<ImagePayload>(
        INSERT_IMAGE_COMMAND,
        (payload) => $insertImage(payload),
        COMMAND_PRIORITY_EDITOR,
      ),
      // Paste a screenshot or an image file (runs before the text paste handlers).
      editor.registerCommand(
        PASTE_COMMAND,
        (event) => {
          const files = imageFilesFrom(event instanceof ClipboardEvent ? event.clipboardData : null);
          if (!files.length) return false;
          event.preventDefault();
          void insertImageFiles(editor, files);
          return true;
        },
        COMMAND_PRIORITY_CRITICAL,
      ),
      // Drag image files onto the page.
      editor.registerCommand(
        DRAGOVER_COMMAND,
        (event) => {
          const types = Array.from(event.dataTransfer?.types ?? []);
          if (!types.includes('Files')) return false;
          event.preventDefault(); // allow the drop
          return true;
        },
        COMMAND_PRIORITY_CRITICAL,
      ),
      editor.registerCommand(
        DROP_COMMAND,
        (event) => {
          const files = imageFilesFrom(event.dataTransfer);
          if (!files.length) return false;
          event.preventDefault();
          editor.update(() => $setCaretFromPoint(event));
          void insertImageFiles(editor, files);
          return true;
        },
        COMMAND_PRIORITY_CRITICAL,
      ),
    );
  }, [editor]);

  if (!notice) return null;
  return (
    <div
      role="alert"
      onClick={() => setNotice(null)}
      style={{
        position: 'fixed', bottom: 48, left: '50%', transform: 'translateX(-50%)', zIndex: 1000,
        maxWidth: 520, padding: '10px 14px', borderRadius: 8, fontSize: 13, cursor: 'pointer',
        background: 'var(--bg-error, #fef2f2)', color: 'var(--text-error, #b91c1c)',
        boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
      }}
    >
      {notice}
    </div>
  );
}
