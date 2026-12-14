/**
 * Shapes, text boxes, WordArt, SmartArt and charts: drawn as pictures (PNG) that
 * remember what they show. Double-click one to edit it; resizing redraws it sharp.
 */
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, $insertNodes, COMMAND_PRIORITY_EDITOR, type NodeKey } from 'lexical';
import { mergeRegister } from '@lexical/utils';
import { $createImageNode, $isImageNode, ImageNode } from '../nodes/ImageNode';
import { drawingAltText, type Drawing } from '../../../lib/drawings';
import { drawingPng } from '../../../lib/rasterize';
import { DRAWING_PLACEHOLDER } from '../../../lib/docxDrawingImport';
import { showEditorNotice } from '../editorNotice';
import { INSERT_DRAWING_COMMAND, OPEN_DRAWING_DIALOG_COMMAND } from './drawingCommands';
import { DrawingDialog } from './DrawingDialog';

export function DrawingPlugin() {
  const [editor] = useLexicalComposerContext();
  const [editing, setEditing] = useState<{ key: NodeKey; drawing: Drawing } | null>(null);

  useEffect(() => {
    const open = (key: NodeKey) => {
      const drawing = editor.getEditorState().read(() => {
        const node = $getNodeByKey(key);
        return $isImageNode(node) ? node.getDrawing() : null;
      });
      if (drawing) setEditing({ key, drawing });
      return !!drawing;
    };
    // Size each drawing was last drawn at, so a resize redraws it.
    const drawnAt = new Map<NodeKey, string>();
    const redraw = (key: NodeKey) => {
      const info = editor.getEditorState().read(() => {
        const node = $getNodeByKey(key);
        if (!$isImageNode(node)) return null;
        const drawing = node.getDrawing();
        const { width, height } = node.getDimensions();
        return drawing && typeof width === 'number' && typeof height === 'number' && width > 0 && height > 0 ? { drawing, width, height } : null;
      });
      if (!info) return;
      const sig = `${info.width}x${info.height}:${JSON.stringify(info.drawing)}`;
      if (drawnAt.get(key) === sig) return;
      drawnAt.set(key, sig);
      void drawingPng(info.drawing, info.width, info.height).then((src) => {
        editor.update(() => {
          const node = $getNodeByKey(key);
          if ($isImageNode(node) && node.getSrc() !== src) node.setSrc(src);
        }, { tag: 'history-merge' });
      }).catch(() => {});
    };
    return mergeRegister(
      editor.registerMutationListener(ImageNode, (mutations) => {
        for (const [key, m] of mutations) {
          if (m === 'destroyed') drawnAt.delete(key);
          else if (m === 'updated') redraw(key);
          else if (!drawnAt.has(key)) {
            // Existing drawings: remember their size without redrawing (a Word import's placeholder is drawn now).
            const placeholder = editor.getEditorState().read(() => { const node = $getNodeByKey(key); return $isImageNode(node) && node.getSrc() === DRAWING_PLACEHOLDER; });
            if (placeholder) { redraw(key); continue; }
            editor.getEditorState().read(() => {
              const node = $getNodeByKey(key);
              const drawing = $isImageNode(node) ? node.getDrawing() : null;
              if ($isImageNode(node) && drawing) { const { width, height } = node.getDimensions(); drawnAt.set(key, `${width}x${height}:${JSON.stringify(drawing)}`); }
            });
          }
        }
      }),
      editor.registerCommand(INSERT_DRAWING_COMMAND, ({ drawing, width, height, edit }) => {
        void drawingPng(drawing, width, height).then((src) => {
          let key = '';
          editor.update(() => {
            const node = $createImageNode({ src, altText: drawingAltText(drawing), width, height, drawing, maxWidth: 2000 });
            $insertNodes([node]);
            key = node.getKey();
          });
          if (edit) window.setTimeout(() => open(key), 0);
        }).catch(() => showEditorNotice('Could not draw that. Please try again.'));
        return true;
      }, COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(OPEN_DRAWING_DIALOG_COMMAND, (key) => open(key), COMMAND_PRIORITY_EDITOR),
    );
  }, [editor]);

  if (!editing) return null;
  return (
    <DrawingDialog
      initial={editing.drawing}
      onClose={() => setEditing(null)}
      onApply={(drawing) => {
        editor.update(() => {
          const node = $getNodeByKey(editing.key);
          if (!$isImageNode(node)) return;
          const old = node.getDrawing();
          // Keep alt text someone wrote by hand; otherwise describe the new drawing.
          if (!node.getAltText() || (old && node.getAltText() === drawingAltText(old))) node.setAltText(drawingAltText(drawing));
          node.setDrawing(drawing);
        });
        setEditing(null);
      }}
    />
  );
}
