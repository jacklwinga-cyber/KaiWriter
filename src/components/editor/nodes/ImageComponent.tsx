import { borderSignature, isPictureShape } from '../../../lib/pictureShape';
import { applyPictureShape } from './pictureShapeActions';
import {prepareSignatureImage} from '../../../lib/signatureImage';
/**
 * ImageComponent.tsx
 *
 * Features added beyond the original:
 *  • Resize  — 8 drag handles (corners lock aspect ratio, edges free)
 *  • Align   — floating toolbar: inline / float-left / center / float-right
 *  • Crop    — drag-select region on the image → canvas crop → updates src
 */

import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useLexicalNodeSelection } from '@lexical/react/useLexicalNodeSelection';
import { mergeRegister } from '@lexical/utils';
import {
  $getNodeByKey,
  $getSelection,
  $isNodeSelection,
  $setSelection,
  CLICK_COMMAND,
  COMMAND_PRIORITY_LOW,
  KEY_BACKSPACE_COMMAND,
  KEY_DELETE_COMMAND,
} from 'lexical';
import { $getRoot, $isElementNode, type EditorState, type LexicalEditor, type LexicalNode, type NodeKey } from 'lexical';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Check, Crop, Move, Undo2, X } from 'lucide-react';
import { cropPicture, dragFrame, FULL_FRAME, isFullFrame, screenToPicture, type CropFrame, type CropHandle } from './imageCrop';
import { showEditorNotice } from '../editorNotice';
import { $isImageNode, type ImageAlignment, type ImageBorder, type ImageRotation, type ImageWrap } from './ImageNode';
import { imageTransform, rotatedBox } from './imageLayout';
import { OPEN_IMAGE_PANEL_EVENT, openImagePanel, type ImagePanel } from './imagePanelEvent';
import { $groupKeys, $movingKeys, followPictureLink } from './pictureGroup';

const figureCache = new WeakMap<EditorState, Map<string, number>>();

/** "Figure N" for a captioned picture: its place among the captioned pictures in the document. */
function useFigureNumber(editor: LexicalEditor, nodeKey: NodeKey, hasCaption: boolean): number | null {
  const subscribe = useCallback((onChange: () => void) => editor.registerUpdateListener(() => { onChange(); }), [editor]);
  const getSnapshot = useCallback(() => {
    if (!hasCaption) return null;
    const state = editor.getEditorState();
    let map = figureCache.get(state);
    if (!map) {
      const keys: string[] = [];
      state.read(() => {
        const visit = (node: LexicalNode) => {
          if ($isImageNode(node) && node.getCaption()) keys.push(node.getKey());
          if ($isElementNode(node)) for (const child of node.getChildren()) visit(child);
        };
        visit($getRoot());
      });
      map = new Map(keys.map((k, i) => [k, i + 1]));
      figureCache.set(state, map);
    }
    return map.get(nodeKey) ?? null;
  }, [editor, nodeKey, hasCaption]);
  return useSyncExternalStore(subscribe, getSnapshot);
}
import { OPEN_DRAWING_DIALOG_COMMAND } from '../insert/drawingCommands';

// ── Constants ──────────────────────────────────────────────────────────────

const MIN_PX = 40;

// ── Types ──────────────────────────────────────────────────────────────────

type HandlePos = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface ResizeOrigin {
  handle: HandlePos;
  mouseX: number;
  mouseY: number;
  startW: number;
  startH: number;
}


// ── Resize handle position → CSS ───────────────────────────────────────────

function resizeHandleStyle(pos: HandlePos): React.CSSProperties {
  const mid = 'calc(50% - 5px)';
  const e = -6;
  const positions: Record<HandlePos, React.CSSProperties> = {
    nw: { top: e, left: e,   cursor: 'nw-resize' },
    n:  { top: e, left: mid, cursor: 'n-resize'  },
    ne: { top: e, right: e,  cursor: 'ne-resize' },
    e:  { top: mid, right: e,  cursor: 'e-resize'  },
    se: { bottom: e, right: e,  cursor: 'se-resize' },
    s:  { bottom: e, left: mid, cursor: 's-resize'  },
    sw: { bottom: e, left: e,   cursor: 'sw-resize' },
    w:  { top: mid, left: e,    cursor: 'w-resize'  },
  };
  return {
    position: 'absolute', width: 11, height: 11,
    background: '#ffffff',
    border: '2px solid var(--brand-primary, #6c63ff)',
    borderRadius: 3, zIndex: 10, boxSizing: 'border-box',
    ...positions[pos],
  };
}

// ── Toolbar button helper ──────────────────────────────────────────────────

function ToolbarBtn({
  title, active, disabled, onClick, children,
}: {
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onMouseDown={e => { e.preventDefault(); if (!disabled) onClick(); }}
      style={{
        display: 'flex', alignItems: 'center', gap: 3,
        padding: '3px 6px', border: 'none', borderRadius: 4, cursor: disabled ? 'default' : 'pointer',
        fontSize: 12,
        background: active
          ? 'var(--brand-primary, #6c63ff)'
          : 'transparent',
        color: disabled
          ? 'var(--text-muted, #555)'
          : active
            ? '#fff'
            : 'var(--text-secondary, #aaa)',
        transition: 'background 0.15s',
      }}
    >
      {children}
    </button>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export default function ImageComponent({
  src, altText, nodeKey, width, height, maxWidth, offsetX=0,offsetY=0,
  alignment: initialAlignment = 'inline',
  wrap = 'inline', rotation = 0, flipH = false, flipV = false, border = null, caption = '', decorative = false,
  link = '', group = '', shape = '', shapeBorder = '',
}: {
  wrap?: ImageWrap; rotation?: ImageRotation; flipH?: boolean; flipV?: boolean;
  border?: ImageBorder | null; caption?: string; decorative?: boolean;
  link?: string; group?: string; shape?: string; shapeBorder?: string;
  offsetX?:number;offsetY?:number;
  altText: string;
  height: 'inherit' | number;
  maxWidth: number;
  nodeKey: NodeKey;
  src: string;
  width: 'inherit' | number;
  alignment?: ImageAlignment;
}) {
  const [editor] = useLexicalComposerContext();
  const [isSelected, setSelected, clearSelection] = useLexicalNodeSelection(nodeKey);
  // A shaped picture has its border drawn along the shape: redraw it when the border changes.
  const borderSig = borderSignature(border);
  useEffect(() => {
    if (!shape || !isPictureShape(shape) || borderSig === shapeBorder || !editor.isEditable()) return;
    void applyPictureShape(editor, nodeKey, shape);
  }, [editor, nodeKey, shape, shapeBorder, borderSig]);
  const figure = useFigureNumber(editor, nodeKey, Boolean(caption));
  const imgRef = useRef<HTMLImageElement>(null);
  const move=useRef<{x:number;y:number;scale:number;starts:Map<NodeKey,{x:number;y:number}>}|null>(null);

  // Local display dimensions — committed to the node on resize-end or crop
  const [dispW, setDispW] = useState<number | 'inherit'>(width);
  const [dispH, setDispH] = useState<number | 'inherit'>(height);
  const [alignment, setAlignment] = useState<ImageAlignment>(initialAlignment);

  const [previous,setPrevious]=useState({width,height,initialAlignment});
  if(previous.width!==width||previous.height!==height||previous.initialAlignment!==initialAlignment){
    setPrevious({width,height,initialAlignment});setDispW(width);setDispH(height);setAlignment(initialAlignment);
  }

  // Refs so window-level handlers can read current values in closures
  const dispWRef = useRef(dispW);
  const dispHRef = useRef(dispH);
  useEffect(() => { dispWRef.current = dispW; }, [dispW]);
  useEffect(() => { dispHRef.current = dispH; }, [dispH]);

  // ── Delete ────────────────────────────────────────────────────────────────

  const onDelete = useCallback((e: KeyboardEvent) => {
    const selection = $getSelection();
    if (isSelected && $isNodeSelection(selection)) {
      e.preventDefault();
      // Every selected picture goes (a group, or several picked with Shift+click).
      selection.getNodes().forEach((n) => n.remove());
      return true;
    }
    return false;
  }, [isSelected]);

  // ── Click (Lexical selection) ─────────────────────────────────────────────

  const onClick = useCallback((e: MouseEvent) => {
    if (e.target !== imgRef.current) return false;
    // Ctrl/⌘+click follows the picture's link, as in Word (a plain click does when the document is read-only).
    if (link && ((e.ctrlKey || e.metaKey) && !e.shiftKey || !editor.isEditable())) { followPictureLink(link); return true; }
    const keys = $groupKeys(nodeKey);
    const current = $getSelection();
    if ((e.shiftKey || e.ctrlKey || e.metaKey) && $isNodeSelection(current)) {
      // Shift+click adds pictures to the selection (or takes one away), ready to group.
      const next = current.clone();
      const on = next.has(nodeKey);
      keys.forEach((k) => (on ? next.delete(k) : next.add(k)));
      $setSelection(next);
      return true;
    }
    clearSelection();
    setSelected(true);
    // A grouped picture brings the rest of its group with it (after the click's own selection is settled).
    if (keys.length > 1) editor.update(() => { const sel = $getSelection(); if ($isNodeSelection(sel)) keys.forEach((k) => sel.add(k)); });
    return true;
  }, [clearSelection, setSelected, editor, link, nodeKey]);

  useEffect(() => mergeRegister(
    editor.registerCommand(CLICK_COMMAND,        onClick,   COMMAND_PRIORITY_LOW),
    editor.registerCommand(KEY_DELETE_COMMAND,   onDelete,  COMMAND_PRIORITY_LOW),
    editor.registerCommand(KEY_BACKSPACE_COMMAND, onDelete, COMMAND_PRIORITY_LOW),
  ), [editor, onClick, onDelete]);

  // ── Resize ────────────────────────────────────────────────────────────────

  const resizeOriginRef = useRef<ResizeOrigin | null>(null);

  const startResize = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();event.stopPropagation();
    const handle=event.currentTarget.dataset.handle as HandlePos;
    const mouseX=event.clientX, mouseY=event.clientY;
    const w = imgRef.current?.offsetWidth  ?? (typeof dispW === 'number' ? dispW : 300);
    const h = imgRef.current?.offsetHeight ?? (typeof dispH === 'number' ? dispH : 200);
    resizeOriginRef.current = { handle, mouseX, mouseY, startW: w, startH: h };
  }, [dispW, dispH]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const o = resizeOriginRef.current;
      if (!o) return;
      const img=imgRef.current;const scale=img&&img.offsetWidth?img.getBoundingClientRect().width/img.offsetWidth:1;
      const dx = (e.clientX - o.mouseX)/scale;
      const dy = (e.clientY - o.mouseY)/scale;
      const ar = o.startH > 0 ? o.startW / o.startH : 1;
      let w = o.startW, h = o.startH;
      switch (o.handle) {
        case 'e':  w = Math.max(MIN_PX, o.startW + dx); break;
        case 'w':  w = Math.max(MIN_PX, o.startW - dx); break;
        case 's':  h = Math.max(MIN_PX, o.startH + dy); break;
        case 'n':  h = Math.max(MIN_PX, o.startH - dy); break;
        // Corners: lock aspect ratio
        case 'se': w = Math.max(MIN_PX, o.startW + dx); h = Math.round(w / ar); break;
        case 'sw': w = Math.max(MIN_PX, o.startW - dx); h = Math.round(w / ar); break;
        case 'ne': w = Math.max(MIN_PX, o.startW + dx); h = Math.round(w / ar); break;
        case 'nw': w = Math.max(MIN_PX, o.startW - dx); h = Math.round(w / ar); break;
      }
      dispWRef.current=w;dispHRef.current=h;
      setDispW(w);
      setDispH(h);
    };

    const onUp = () => {
      if (!resizeOriginRef.current) return;
      resizeOriginRef.current = null;
      const w = dispWRef.current;
      const h = dispHRef.current;
      editor.update(() => {
        const node = $getNodeByKey(nodeKey);
        if ($isImageNode(node)) node.setDimensions(w, h);
      });
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup',   onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup',   onUp);
    };
  }, [editor, nodeKey]);

  // ── Alignment ─────────────────────────────────────────────────────────────

  const applyAlignment = useCallback((next: ImageAlignment) => {
    setAlignment(next);
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if ($isImageNode(node)) node.setAlignment(next);
    });
  }, [editor, nodeKey]);

  // ── Crop (Word style: a frame with handles over the whole picture) ─────────

  const [cropMode, setCropMode] = useState(false);
  const [frame, setFrame] = useState<CropFrame>(FULL_FRAME);
  const [cropBox, setCropBox] = useState<{ w: number; h: number } | null>(null);
  const [applying, setApplying] = useState(false);
  const cropDrag = useRef<{ handle: CropHandle; x: number; y: number; start: CropFrame; scale: number } | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const cropBarRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef(frame);
  useEffect(() => { frameRef.current = frame; }, [frame]);

  const startCrop = useCallback(() => {
    const img = imgRef.current;
    if (!img || !img.offsetWidth || !img.offsetHeight) return;
    setCropBox({ w: img.offsetWidth, h: img.offsetHeight });
    setFrame(FULL_FRAME);
    setCropMode(true);
  }, []);

  const cancelCrop = useCallback(() => {
    cropDrag.current = null;
    setCropMode(false);
    setFrame(FULL_FRAME);
  }, []);

  const applyCrop = useCallback(async () => {
    const img = imgRef.current, kept = frameRef.current, box = cropBox;
    if (!img || !box || isFullFrame(kept)) { cancelCrop(); return; }
    setApplying(true);
    try {
      const newSrc = await cropPicture(img, kept);
      const w = Math.max(MIN_PX / 2, Math.round(box.w * (kept.right - kept.left)));
      const h = Math.max(MIN_PX / 2, Math.round(box.h * (kept.bottom - kept.top)));
      editor.update(() => {
        const node = $getNodeByKey(nodeKey);
        if ($isImageNode(node)) { node.setSrc(newSrc); node.setDimensions(w, h); }
      });
      cancelCrop();
    } catch {
      showEditorNotice('This picture could not be cropped. It has not been changed.');
    } finally {
      setApplying(false);
    }
  }, [cancelCrop, cropBox, editor, nodeKey]);

  // Enter applies, Esc cancels, clicking elsewhere applies — as in Word.
  useEffect(() => {
    if (!cropMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelCrop(); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); void applyCrop(); }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (overlayRef.current?.contains(t) || cropBarRef.current?.contains(t)) return;
      void applyCrop();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onDown, true);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointerdown', onDown, true); };
  }, [applyCrop, cancelCrop, cropMode]);

  const onCropPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const handle = (e.currentTarget.dataset.crop ?? 'move') as CropHandle;
    const overlay = overlayRef.current;
    if (!overlay || !cropBox) return;
    e.preventDefault(); e.stopPropagation();
    overlay.setPointerCapture(e.pointerId);
    const quarterTurn = rotation === 90 || rotation === 270;
    const scale = overlay.getBoundingClientRect().width / (quarterTurn ? cropBox.h : cropBox.w) || 1;
    cropDrag.current = { handle, x: e.clientX, y: e.clientY, start: frameRef.current, scale };
  };
  const onCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = cropDrag.current;
    if (!d || !cropBox) return;
    const [dx, dy] = screenToPicture((e.clientX - d.x) / d.scale, (e.clientY - d.y) / d.scale, rotation, flipH, flipV);
    setFrame(dragFrame(d.start, d.handle, dx / cropBox.w, dy / cropBox.h, MIN_PX / 2 / Math.min(cropBox.w, cropBox.h)));
  };
  const endCropDrag = () => { cropDrag.current = null; };

  // The Picture Format tab and the right-click menu ask for cropping by event.
  useEffect(() => {
    const onPanel = (e: Event) => {
      const { key, panel } = (e as CustomEvent<{ key: NodeKey; panel: ImagePanel }>).detail;
      if (key === nodeKey && panel === 'crop') startCrop();
    };
    window.addEventListener(OPEN_IMAGE_PANEL_EVENT, onPanel);
    return () => window.removeEventListener(OPEN_IMAGE_PANEL_EVENT, onPanel);
  }, [nodeKey, startCrop]);

  // ── Render ────────────────────────────────────────────────────────────────

  const transform = imageTransform(rotation, flipH, flipV);
  // Turned a quarter: the box on the page takes the turned size, and the picture turns inside it.
  const quarter = (rotation === 90 || rotation === 270) && typeof dispW === 'number' && typeof dispH === 'number';
  const box = quarter ? rotatedBox(dispW as number, dispH as number, rotation) : null;

  const showHandles = isSelected && !cropMode;

  return (
    <div style={{ position: 'relative', left:offsetX,top:offsetY, display: 'inline-block', userSelect: 'none' }}>
      {isSelected && !cropMode && <button type="button" aria-label="Move picture (drag, or use the arrow keys)" title="Drag to move · arrow keys nudge" style={{position:'absolute',top:6,left:6,zIndex:30,cursor:'move',touchAction:'none',display:'flex',alignItems:'center',justifyContent:'center',width:26,height:26,padding:0,border:'1px solid var(--border-color, #444)',borderRadius:6,background:'var(--bg-surface, #1e1e2e)',color:'var(--text-primary, #eee)',boxShadow:'0 1px 4px rgba(0,0,0,0.35)',opacity:0.92}}
        onPointerDown={e=>{e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);const img=imgRef.current;const scale=img&&img.offsetWidth?img.getBoundingClientRect().width/img.offsetWidth:1;const starts=editor.read(()=>new Map($movingKeys(nodeKey).flatMap(k=>{const n=$getNodeByKey(k);return $isImageNode(n)?[[k,n.getPosition()] as const]:[];})));move.current={x:e.clientX,y:e.clientY,scale,starts};}}
        onPointerMove={e=>{const start=move.current;if(!start)return;const dx=(e.clientX-start.x)/start.scale,dy=(e.clientY-start.y)/start.scale;editor.update(()=>{start.starts.forEach((p,k)=>{const node=$getNodeByKey(k);if($isImageNode(node))node.setPosition(p.x+dx,p.y+dy);});},{tag:'history-merge'});}}
        onPointerUp={()=>{move.current=null;}} onPointerCancel={()=>{move.current=null;}}
        onClick={e=>{e.preventDefault();e.stopPropagation();}} onMouseDown={e=>{e.preventDefault();e.stopPropagation();}}
        onKeyDown={e=>{const d= e.shiftKey?10:1;const delta:Record<string,number[]>={ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowUp:[0,-d],ArrowDown:[0,d]};if(!delta[e.key])return;e.preventDefault();editor.update(()=>{$movingKeys(nodeKey).forEach(k=>{const node=$getNodeByKey(k);if($isImageNode(node)){const p=node.getPosition();node.setPosition(p.x+delta[e.key][0],p.y+delta[e.key][1]);}});});}}><Move size={14} aria-hidden="true" /></button>}

      {/* ── Floating toolbar ─────────────────────────────────────────────── */}
      {isSelected && !cropMode && (
        <div
          onMouseDown={e => e.preventDefault()} // keep editor focus
          style={{
            position: 'absolute', bottom: '100%', left: '50%',
            transform: 'translateX(-50%)',
            marginBottom: 6,
            display: 'flex', alignItems: 'center', gap: 1,
            background: 'var(--bg-surface, #1e1e2e)',
            border: '1px solid var(--border-color, #333)',
            borderRadius: 6, padding: '2px 4px',
            boxShadow: '0 2px 10px rgba(0,0,0,0.4)',
            zIndex: 20, whiteSpace: 'nowrap',
          }}
        >
          <ToolbarBtn title="Inline"      active={alignment === 'inline'} onClick={() => applyAlignment('inline')}>
            <Move size={13} />
          </ToolbarBtn>
          <ToolbarBtn title="Float left"  active={alignment === 'left'}   onClick={() => applyAlignment('left')}>
            <AlignLeft size={13} />
          </ToolbarBtn>
          <ToolbarBtn title="Center"      active={alignment === 'center'} onClick={() => applyAlignment('center')}>
            <AlignCenter size={13} />
          </ToolbarBtn>
          <ToolbarBtn title="More wrapping options…" active={wrap === 'behind' || wrap === 'front' || wrap === 'topBottom'} onClick={() => openImagePanel(nodeKey, 'wrap')}>
            <span style={{ fontSize: 11 }}>Wrap…</span>
          </ToolbarBtn>
          <ToolbarBtn title="Float right" active={alignment === 'right'}  onClick={() => applyAlignment('right')}>
            <AlignRight size={13} />
          </ToolbarBtn>

          {/* Divider */}
          <div style={{ width: 1, height: 18, background: 'var(--border-color, #444)', margin: '0 3px' }} />

          {/* Dimensions readout */}
          {typeof dispW === 'number' && typeof dispH === 'number' && (
            <span style={{ fontSize: 11, color: 'var(--text-muted, #666)', padding: '0 4px' }}>
              {dispW} × {dispH}
            </span>
          )}

          <div style={{ width: 1, height: 18, background: 'var(--border-color, #444)', margin: '0 3px' }} />

          {altText==='Signature'&&<ToolbarBtn title="Trim blank signature space" onClick={()=>{void prepareSignatureImage(src).then(prepared=>editor.update(()=>{const node=$getNodeByKey(nodeKey);if($isImageNode(node)){node.setSrc(prepared.src);node.setDimensions(prepared.width,prepared.height);}})).catch(()=>startCrop());}}>Trim blank space</ToolbarBtn>}
          <ToolbarBtn title="Crop" onClick={startCrop}>
            <Crop size={13} /> <span style={{ fontSize: 11 }}>Crop</span>
          </ToolbarBtn>
        </div>
      )}

      {/* ── Crop toolbar ─────────────────────────────────────────────────── */}
      {cropMode && (
        <div
          ref={cropBarRef}
          role="toolbar"
          aria-label="Crop"
          onMouseDown={e => e.preventDefault()}
          style={{
            position: 'absolute', bottom: '100%', left: '50%',
            transform: 'translateX(-50%)',
            marginBottom: 6,
            display: 'flex', alignItems: 'center', gap: 4,
            background: 'var(--bg-surface, #1e1e2e)',
            border: '1px solid var(--border-color, #333)',
            borderRadius: 6, padding: '3px 8px',
            boxShadow: '0 2px 10px rgba(0,0,0,0.4)',
            zIndex: 40, whiteSpace: 'nowrap',
            fontSize: 12, color: 'var(--text-secondary, #aaa)',
          }}
        >
          <span>Drag the black handles · Enter to crop · Esc to cancel</span>
          <ToolbarBtn title="Show the whole picture again" disabled={isFullFrame(frame)} onClick={() => setFrame(FULL_FRAME)}>
            <Undo2 size={13} /> Reset
          </ToolbarBtn>
          <ToolbarBtn title="Crop (Enter)" active disabled={applying} onClick={() => void applyCrop()}>
            <Check size={13} /> Crop
          </ToolbarBtn>
          <ToolbarBtn title="Cancel (Esc)" onClick={cancelCrop}>
            <X size={13} /> Cancel
          </ToolbarBtn>
        </div>
      )}

      {/* ── Crop frame (lies exactly over the picture, turned with it) ─────── */}
      {cropMode && cropBox && (
        <div
          ref={overlayRef}
          onPointerMove={onCropPointerMove}
          onPointerUp={endCropDrag}
          onPointerCancel={endCropDrag}
          style={{
            position: 'absolute', zIndex: 30, touchAction: 'none',
            width: cropBox.w, height: cropBox.h,
            ...(box
              ? { left: box.width / 2, top: box.height / 2, transform: `translate(-50%, -50%) ${transform}` }
              : { left: 0, top: 0, transform: transform || undefined }),
          }}
        >
          {/* The parts cropped away, greyed */}
          {([
            { left: 0, top: 0, width: '100%', height: `${frame.top * 100}%` },
            { left: 0, top: `${frame.bottom * 100}%`, width: '100%', bottom: 0 },
            { left: 0, top: `${frame.top * 100}%`, width: `${frame.left * 100}%`, height: `${(frame.bottom - frame.top) * 100}%` },
            { left: `${frame.right * 100}%`, right: 0, top: `${frame.top * 100}%`, height: `${(frame.bottom - frame.top) * 100}%` },
          ] as React.CSSProperties[]).map((r, i) => (
            <div key={i} style={{ position: 'absolute', background: 'rgba(0,0,0,0.55)', pointerEvents: 'none', ...r }} />
          ))}
          {/* The part kept: drag inside to move the frame */}
          <div
            data-crop="move"
            onPointerDown={onCropPointerDown}
            style={{
              position: 'absolute', cursor: 'move', boxSizing: 'border-box',
              left: `${frame.left * 100}%`, top: `${frame.top * 100}%`,
              width: `${(frame.right - frame.left) * 100}%`, height: `${(frame.bottom - frame.top) * 100}%`,
              outline: '1px solid rgba(255,255,255,0.9)', boxShadow: '0 0 0 1px rgba(0,0,0,0.6)',
            }}
          >
            {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map((h) => {
              const corner = h.length === 2;
              const long = 22, thick = 6;
              const pos: React.CSSProperties = {
                ...(h.includes('n') ? { top: -thick / 2 } : h.includes('s') ? { bottom: -thick / 2 } : { top: `calc(50% - ${long / 2}px)` }),
                ...(h.includes('w') ? { left: -thick / 2 } : h.includes('e') ? { right: -thick / 2 } : { left: `calc(50% - ${long / 2}px)` }),
              };
              const horizontal = h === 'n' || h === 's';
              const cursor = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' }[h];
              return (
                <div
                  key={h}
                  data-crop={h}
                  aria-label={`Crop handle ${h}`}
                  onPointerDown={onCropPointerDown}
                  style={{
                    position: 'absolute', cursor, background: '#111', border: '1px solid #fff', boxSizing: 'border-box',
                    width: corner ? 14 : horizontal ? long : thick, height: corner ? 14 : horizontal ? thick : long,
                    // A larger invisible area so the handle is easy to catch with a finger or trackpad.
                    boxShadow: '0 0 0 8px transparent',
                    ...pos,
                    ...(corner ? { [h.includes('n') ? 'top' : 'bottom']: -7, [h.includes('w') ? 'left' : 'right']: -7 } : {}),
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* ── The image ────────────────────────────────────────────────────── */}
      <div style={box ? { position: 'relative', width: box.width, height: box.height } : { display: 'contents' }}>
      <img
        ref={imgRef}
        src={src}
        alt={decorative ? '' : altText}
        title={link ? `${link}\nCtrl+click (⌘+click) to open` : undefined}
        data-link={link || undefined}
        data-group={group || undefined}
        data-rotation={rotation || undefined}
        draggable={false}
        onDoubleClick={() => editor.dispatchCommand(OPEN_DRAWING_DIALOG_COMMAND, nodeKey)}
        style={{
          display: 'block',
          width:    typeof dispW === 'number' ? dispW    : undefined,
          height:   typeof dispH === 'number' ? dispH   : undefined,
          maxWidth: dispW === 'inherit'        ? maxWidth : undefined,
          outline:  isSelected && !cropMode
            ? '2px solid var(--brand-primary, #6c63ff)'
            : 'none',
          boxShadow: isSelected && !cropMode
            ? '0 0 0 4px rgba(108,99,255,0.15)'
            : 'none',
          borderRadius: 4,
          cursor: 'pointer',
          pointerEvents: cropMode ? 'none' : 'auto',
          border: border && !shape ? `${border.width}px solid ${border.color}` : undefined,
          boxSizing: border && !shape ? 'border-box' : undefined,
          ...(box
            ? { position: 'absolute', left: '50%', top: '50%', transform: `translate(-50%, -50%) ${transform}` }
            : transform ? { transform } : {}),
        }}
      />
      </div>
      {caption && (
        <div className="kw-figure-caption" style={{ fontSize: '0.85em', fontStyle: 'italic', textAlign: 'center', marginTop: 4, maxWidth: typeof dispW === 'number' ? Math.max(dispW, 120) : undefined }}>
          Figure {figure ?? 1}: {caption}
        </div>
      )}

      {/* ── Resize handles ───────────────────────────────────────────────── */}
      {showHandles && (
        (['nw','n','ne','e','se','s','sw','w'] as HandlePos[]).map(pos => (
          <div key={pos} style={resizeHandleStyle(pos)} data-handle={pos} onMouseDown={startResize} />
        ))
      )}
    </div>
  );
}
