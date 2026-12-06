/**
 * Shapes, text boxes and charts: inserted as pictures that remember their
 * description, redrawn when resized or edited, and edited with Format Shape / Edit Chart.
 */
import { useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, COMMAND_PRIORITY_EDITOR, type NodeKey } from 'lexical';
import { mergeRegister } from '@lexical/utils';
import { $createImageNode, $isImageNode, ImageNode } from '../nodes/ImageNode';
import { $insertImageNode } from '../imageInsert';
import { drawingAltText, drawingDataUrl, type Drawing } from '../../../lib/drawings';
import { INSERT_DRAWING_COMMAND, OPEN_DRAWING_DIALOG_COMMAND } from './drawingCommands';
import { DrawingDialog } from './DrawingDialog';

const DEFAULT_SIZE = { width: 240, height: 140 };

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
    };
    return mergeRegister(
      // Redraw the picture whenever its size or description changes.
      editor.registerNodeTransform(ImageNode, (node) => {
        const drawing = node.getDrawing();
        if (!drawing) return;
        const { width, height } = node.getDimensions();
        if (width === 'inherit' || height === 'inherit') {
          node.setDimensions(width === 'inherit' ? DEFAULT_SIZE.width : width, height === 'inherit' ? DEFAULT_SIZE.height : height);
          return;
        }
        const src = drawingDataUrl(drawing, width, height);
        if (node.getSrc() !== src) node.setSrc(src);
      }),
      editor.registerCommand(INSERT_DRAWING_COMMAND, ({ drawing, width, height, edit }) => {
        const node = $createImageNode({
          src: drawingDataUrl(drawing, width, height),
          altText: drawingAltText(drawing),
          width,
          height,
          drawing,
          // Shapes float with text wrapped round them; charts sit in the line, as in Word.
          layout: drawing.kind === 'shape' ? { wrap: 'square', align: 'left', offsetX: 0, offsetY: 0 } : undefined,
        });
        $insertImageNode(node);
        if (edit) {
          const key = node.getKey();
          window.setTimeout(() => open(key), 0);
        }
        return true;
      }, COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(OPEN_DRAWING_DIALOG_COMMAND, (key) => { open(key); return true; }, COMMAND_PRIORITY_EDITOR),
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
          if (!node.isDecorative() && (!node.getAltText() || (old && node.getAltText() === drawingAltText(old)))) node.setAltText(drawingAltText(drawing));
          node.setDrawing(drawing);
        });
        setEditing(null);
      }}
    />
  );
}
