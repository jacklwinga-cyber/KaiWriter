/**
 * ImageComponent.tsx — the picture as shown and edited in the document.
 *
 *  • Resize  — 8 drag handles (corners keep the aspect ratio, edges don't)
 *  • Layout  — wrap text: in line, square left/right, top and bottom, behind/in front (drag to move)
 *  • Rotate 90° left/right, flip horizontal/vertical, border
 *  • Crop    — drag-select a region → canvas crop → updates src
 *  • Picture dialog — alt text (or decorative), exact size in cm, reset size
 *  • Caption — "Figure N: …", numbered in document order
 */

import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useLexicalNodeSelection } from '@lexical/react/useLexicalNodeSelection';
import { mergeRegister } from '@lexical/utils';
import {
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isNodeSelection,
  CLICK_COMMAND,
  COMMAND_PRIORITY_LOW,
  KEY_BACKSPACE_COMMAND,
  KEY_DELETE_COMMAND,
  type LexicalEditor,
  type LexicalNode,
} from 'lexical';
import type { NodeKey } from 'lexical';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  Check, Crop, FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw, Settings2, Square, X, MessageSquareText,
  WrapText, Pencil,
} from 'lucide-react';
import type { Drawing } from '../../../lib/drawings';
import { OPEN_DRAWING_DIALOG_COMMAND } from '../insert/drawingCommands';
import { $isImageNode, type ImageNode } from './ImageNode';
import { OPEN_IMAGE_PANEL_EVENT, type ImagePanel } from './imagePanelEvent';
import {
  imageTransform,
  rotate,
  rotatedBox,
  WRAP_LABELS,
  type ImageBorder,
  type ImageLayout,
  type ImageRotation,
} from './imageLayout';

// ── Constants ──────────────────────────────────────────────────────────────

const MIN_PX = 40;
const PX_PER_CM = 96 / 2.54;

type HandlePos = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface ResizeOrigin {
  handle: HandlePos;
  mouseX: number;
  mouseY: number;
  startW: number;
  startH: number;
}

interface Point { x: number; y: number }

function resizeHandleStyle(pos: HandlePos): React.CSSProperties {
  const e = -5;
  const mid = 'calc(50% - 5px)';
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

// ── Canvas crop helper ─────────────────────────────────────────────────────

/**
 * Crop the picture. The selection is in on-screen box coordinates, so it is
 * mapped back through the current rotation and flip to the stored pixels.
 */
async function cropImageDataURL(
  imgEl: HTMLImageElement,
  box: { w: number; h: number },
  sel: { x: number; y: number; w: number; h: number },
  rotation: ImageRotation, flipH: boolean, flipV: boolean,
  srcType: string,
): Promise<{ src: string; w: number; h: number }> {
  // Selection as fractions of the visible box.
  let fx = sel.x / box.w, fy = sel.y / box.h, fw = sel.w / box.w, fh = sel.h / box.h;
  // Undo rotation (box → unrotated picture), then flips.
  for (let r = rotation; r > 0; r -= 90) {
    // Rotating the box back by 90° (counter-clockwise): (x, y, w, h) → (y, 1-x-w, h, w)
    [fx, fy, fw, fh] = [fy, 1 - fx - fw, fh, fw];
  }
  if (flipH) fx = 1 - fx - fw;
  if (flipV) fy = 1 - fy - fh;
  const nw = imgEl.naturalWidth;
  const nh = imgEl.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(fw * nw));
  canvas.height = Math.max(1, Math.round(fh * nh));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D context');
  ctx.drawImage(imgEl, fx * nw, fy * nh, fw * nw, fh * nh, 0, 0, canvas.width, canvas.height);
  const src = srcType === 'image/jpeg' ? canvas.toDataURL('image/jpeg', 0.9) : canvas.toDataURL('image/png');
  // New on-screen size of the unrotated picture.
  const unrotated = rotation === 90 || rotation === 270 ? { w: sel.h, h: sel.w } : { w: sel.w, h: sel.h };
  return { src, w: Math.round(unrotated.w), h: Math.round(unrotated.h) };
}

// ── Figure numbers ────────────────────────────────────────────────────────

const figureCache = new WeakMap<object, Map<string, number>>();

/** "Figure N" for a captioned image: its position among captioned images in the document. */
function useFigureNumber(editor: LexicalEditor, nodeKey: NodeKey, hasCaption: boolean): number | null {
  const subscribe = useCallback(
    (onChange: () => void) => editor.registerUpdateListener(() => { onChange(); }),
    [editor],
  );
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

// ── Toolbar pieces ─────────────────────────────────────────────────────────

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
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={e => { e.preventDefault(); if (!disabled) onClick(); }}
      style={{
        display: 'flex', alignItems: 'center', gap: 3,
        padding: '3px 6px', border: 'none', borderRadius: 4, cursor: disabled ? 'default' : 'pointer',
        fontSize: 12,
        background: active ? 'var(--brand-primary, #6c63ff)' : 'transparent',
        color: disabled ? 'var(--text-muted, #555)' : active ? '#fff' : 'var(--text-secondary, #aaa)',
        transition: 'background 0.15s',
      }}
    >
      {children}
    </button>
  );
}

const Divider = () => <div style={{ width: 1, height: 18, background: 'var(--border-color, #444)', margin: '0 3px' }} />;

const panelStyle: React.CSSProperties = {
  position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', marginTop: 6,
  background: 'var(--bg-surface, #1e1e2e)', color: 'var(--text-primary, #eee)',
  border: '1px solid var(--border-color, #333)', borderRadius: 8, padding: 10,
  boxShadow: '0 4px 16px rgba(0,0,0,0.35)', zIndex: 30, fontSize: 12, minWidth: 240,
  textAlign: 'left', whiteSpace: 'normal', userSelect: 'text',
};

const WRAP_CHOICES: Array<{ label: string; layout: Partial<ImageLayout> }> = [
  { label: WRAP_LABELS.inline, layout: { wrap: 'inline' } },
  { label: 'Square, left', layout: { wrap: 'square', align: 'left' } },
  { label: 'Square, right', layout: { wrap: 'square', align: 'right' } },
  { label: 'Top and bottom, left', layout: { wrap: 'topBottom', align: 'left' } },
  { label: 'Top and bottom, centre', layout: { wrap: 'topBottom', align: 'center' } },
  { label: 'Top and bottom, right', layout: { wrap: 'topBottom', align: 'right' } },
  { label: WRAP_LABELS.behind, layout: { wrap: 'behind' } },
  { label: WRAP_LABELS.front, layout: { wrap: 'front' } },
];

function sameLayout(a: ImageLayout, b: Partial<ImageLayout>): boolean {
  return a.wrap === b.wrap && (b.align === undefined || a.align === b.align);
}

// ── Main component ─────────────────────────────────────────────────────────

export default function ImageComponent({
  src, altText, nodeKey, width, height, maxWidth,
  layout, rotation, flipH, flipV, border, caption, decorative, drawing = null,
}: {
  altText: string;
  height: 'inherit' | number;
  maxWidth: number;
  nodeKey: NodeKey;
  src: string;
  width: 'inherit' | number;
  layout: ImageLayout;
  rotation: ImageRotation;
  flipH: boolean;
  flipV: boolean;
  border: ImageBorder | null;
  caption: string;
  decorative: boolean;
  drawing?: Drawing | null;
}) {
  const [editor] = useLexicalComposerContext();
  const [isSelected, setSelected, clearSelection] = useLexicalNodeSelection(nodeKey);
  const imgRef = useRef<HTMLImageElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const altSelectRef = useRef(false);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [openPanel, setPanel] = useState<null | 'wrap' | 'picture' | 'border'>(null);
  const figure = useFigureNumber(editor, nodeKey, Boolean(caption));

  // Unrotated picture size on the page. "inherit" = natural size, no wider than maxWidth.
  const autoSize = (() => {
    if (!natural) return null;
    const scale = Math.min(1, maxWidth / natural.w);
    return { w: Math.round(natural.w * scale), h: Math.round(natural.h * scale) };
  })();
  const storedW = typeof width === 'number' ? width : autoSize?.w;
  const storedH = typeof height === 'number' ? height : autoSize?.h;

  // Local size while dragging a handle; committed to the node on mouse up.
  const [dragSize, setDragSize] = useState<{ w: number; h: number } | null>(null);
  const picW = dragSize?.w ?? storedW;
  const picH = dragSize?.h ?? storedH;
  const box = picW && picH ? rotatedBox(picW, picH, rotation) : null;

  const update = useCallback((fn: (node: ImageNode) => void) => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if ($isImageNode(node)) fn(node);
    });
  }, [editor, nodeKey]);

  // ── Delete ────────────────────────────────────────────────────────────────

  const onDelete = useCallback((e: KeyboardEvent) => {
    if (isSelected && $isNodeSelection($getSelection())) {
      e.preventDefault();
      $getNodeByKey(nodeKey)?.remove();
      return true;
    }
    return false;
  }, [isSelected, nodeKey]);

  // ── Click (Lexical selection) ─────────────────────────────────────────────

  const onClick = useCallback((e: MouseEvent) => {
    if (altSelectRef.current) {
      // The click that follows an Alt+click on a picture behind text.
      altSelectRef.current = false;
      return true;
    }
    if (e.target === imgRef.current) {
      clearSelection();
      setSelected(true);
      return true;
    }
    // Clicks on this picture's toolbar, panels or caption keep it selected
    // (otherwise the editor treats them as clicks in the text).
    return e.target instanceof Node && Boolean(rootRef.current?.contains(e.target));
  }, [clearSelection, setSelected]);

  useEffect(() => mergeRegister(
    editor.registerCommand(CLICK_COMMAND,        onClick,   COMMAND_PRIORITY_LOW),
    editor.registerCommand(KEY_DELETE_COMMAND,   onDelete,  COMMAND_PRIORITY_LOW),
    editor.registerCommand(KEY_BACKSPACE_COMMAND, onDelete, COMMAND_PRIORITY_LOW),
  ), [editor, onClick, onDelete]);


  // Panels belong to the selected picture; they close when it's deselected.
  const panel = isSelected ? openPanel : null;

  // ── Resize ────────────────────────────────────────────────────────────────

  const [resizeOrigin, setResizeOrigin] = useState<ResizeOrigin | null>(null);

  const startResize = (e: React.MouseEvent, handle: HandlePos) => {
    e.preventDefault();
    e.stopPropagation();
    // Handles act on the visible box; converted to the unrotated picture size.
    setResizeOrigin({ handle, mouseX: e.clientX, mouseY: e.clientY, startW: box?.width ?? 300, startH: box?.height ?? 200 });
  };

  useEffect(() => {
    if (!resizeOrigin) return;
    const o = resizeOrigin;
    const sizeAt = (e: MouseEvent) => {
      const dx = e.clientX - o.mouseX;
      const dy = e.clientY - o.mouseY;
      const ar = o.startH > 0 ? o.startW / o.startH : 1;
      let w = o.startW, h = o.startH;
      switch (o.handle) {
        case 'e':  w = Math.max(MIN_PX, o.startW + dx); break;
        case 'w':  w = Math.max(MIN_PX, o.startW - dx); break;
        case 's':  h = Math.max(MIN_PX, o.startH + dy); break;
        case 'n':  h = Math.max(MIN_PX, o.startH - dy); break;
        // Corners keep the aspect ratio.
        case 'se': case 'ne': w = Math.max(MIN_PX, o.startW + dx); h = Math.round(w / ar); break;
        case 'sw': case 'nw': w = Math.max(MIN_PX, o.startW - dx); h = Math.round(w / ar); break;
      }
      return rotation === 90 || rotation === 270 ? { w: Math.round(h), h: Math.round(w) } : { w: Math.round(w), h: Math.round(h) };
    };
    const onMove = (e: MouseEvent) => setDragSize(sizeAt(e));
    const onUp = (e: MouseEvent) => {
      const size = sizeAt(e);
      setResizeOrigin(null);
      setDragSize(null);
      update((node) => node.setDimensions(size.w, size.h));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp, { once: true });
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizeOrigin, rotation, update]);

  // ── Move (behind / in front of text) ──────────────────────────────────────

  const moveRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [moveOffset, setMoveOffset] = useState<{ x: number; y: number } | null>(null);
  const floating = layout.wrap === 'behind' || layout.wrap === 'front';

  useEffect(() => {
    if (!floating) return;
    const onMove = (e: MouseEvent) => {
      const m = moveRef.current;
      if (!m) return;
      setMoveOffset({ x: m.ox + e.clientX - m.x, y: m.oy + e.clientY - m.y });
    };
    const onUp = (e: MouseEvent) => {
      const m = moveRef.current;
      if (!m) return;
      moveRef.current = null;
      const x = m.ox + e.clientX - m.x;
      const y = m.oy + e.clientY - m.y;
      setMoveOffset(null);
      if (Math.abs(x - m.ox) + Math.abs(y - m.oy) > 2) update((node) => node.setLayout({ offsetX: x, offsetY: y }));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [floating, update]);

  // A picture behind text comes to the front while selected, so it can be moved.
  useEffect(() => {
    const wrapper = rootRef.current?.parentElement;
    if (!wrapper) return;
    if (isSelected) wrapper.setAttribute('data-active', '');
    else wrapper.removeAttribute('data-active');
  }, [isSelected]);

  // Alt/Option+click selects a picture behind text (the text is on top of it).
  useEffect(() => {
    if (layout.wrap !== 'behind') return;
    const root = editor.getRootElement();
    if (!root) return;
    const onDown = (e: PointerEvent) => {
      if (!e.altKey || !imgRef.current) return;
      if (!document.elementsFromPoint(e.clientX, e.clientY).includes(imgRef.current)) return;
      e.preventDefault();
      e.stopPropagation();
      altSelectRef.current = true;
      editor.update(() => {
        clearSelection();
        setSelected(true);
      });
    };
    // Swallow the mouseup/click of that Alt+click, which would otherwise select the text on top.
    const swallow = (e: MouseEvent) => {
      if (!altSelectRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'click') altSelectRef.current = false;
    };
    root.addEventListener('pointerdown', onDown, true);
    root.addEventListener('mousedown', swallow, true);
    root.addEventListener('pointerup', swallow, true);
    root.addEventListener('mouseup', swallow, true);
    root.addEventListener('click', swallow, true);
    return () => {
      root.removeEventListener('pointerdown', onDown, true);
      root.removeEventListener('mousedown', swallow, true);
      root.removeEventListener('pointerup', swallow, true);
      root.removeEventListener('mouseup', swallow, true);
      root.removeEventListener('click', swallow, true);
    };
  }, [editor, layout.wrap, clearSelection, setSelected]);

  // While dragging, move the outer wrapper (owned by the node) directly.
  useEffect(() => {
    const wrapper = rootRef.current?.parentElement;
    if (!wrapper || !moveOffset) return;
    wrapper.style.setProperty('left', `${moveOffset.x}px`);
    wrapper.style.setProperty('top', `${moveOffset.y}px`);
  }, [moveOffset]);

  // ── Crop ──────────────────────────────────────────────────────────────────

  const [cropMode, setCropMode]       = useState(false);

  // The right-click menu and the Picture Format tab open a panel ("Alt text and size…", "Wrap text", …) or crop.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const { key, panel: which } = (e as CustomEvent<{ key: NodeKey; panel: ImagePanel }>).detail;
      if (key !== nodeKey) return;
      setSelected(true);
      if (which === 'crop') { setPanel(null); setCropMode(true); }
      else setPanel(which);
    };
    window.addEventListener(OPEN_IMAGE_PANEL_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_IMAGE_PANEL_EVENT, onOpen);
  }, [nodeKey, setSelected]);
  const [cropStart, setCropStart]     = useState<Point | null>(null);
  const [cropEnd,   setCropEnd]       = useState<Point | null>(null);
  const [applying,  setApplying]      = useState(false);

  const cropRect = (() => {
    if (!cropStart || !cropEnd) return null;
    const x = Math.min(cropStart.x, cropEnd.x);
    const y = Math.min(cropStart.y, cropEnd.y);
    const w = Math.abs(cropEnd.x - cropStart.x);
    const h = Math.abs(cropEnd.y - cropStart.y);
    return (w > 4 && h > 4) ? { x, y, w, h } : null;
  })();

  const applyCrop = async () => {
    if (!cropRect || !imgRef.current || !box) return;
    setApplying(true);
    try {
      const srcType = /^data:image\/jpeg/.test(src) ? 'image/jpeg' : 'image/png';
      const result = await cropImageDataURL(imgRef.current, { w: box.width, h: box.height }, cropRect, rotation, flipH, flipV, srcType);
      update((node) => {
        node.setSrc(result.src);
        node.setDimensions(result.w, result.h);
      });
      setCropMode(false);
      setCropStart(null);
      setCropEnd(null);
    } catch {
      // the original image is unchanged
    } finally {
      setApplying(false);
    }
  };

  const cancelCrop = () => {
    setCropMode(false);
    setCropStart(null);
    setCropEnd(null);
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const showHandles = isSelected && !cropMode;
  const transform = imageTransform(rotation, flipH, flipV);
  const imgStyle: React.CSSProperties = box && picW && picH
    ? {
      position: 'absolute', left: '50%', top: '50%', width: picW, height: picH,
      transform: `translate(-50%, -50%) ${transform}`,
    }
    : { display: 'block', maxWidth };

  return (
    <div
      ref={rootRef}
      style={{ position: 'relative', display: 'inline-block', userSelect: 'none', textAlign: 'left', verticalAlign: 'bottom' }}
    >
      {/* ── Floating toolbar ─────────────────────────────────────────────── */}
      {isSelected && !cropMode && (
        <div
          onMouseDown={e => e.preventDefault()} // keep editor focus
          role="toolbar"
          aria-label="Picture"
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
          <ToolbarBtn title={`Wrap text: ${WRAP_LABELS[layout.wrap]}`} active={panel === 'wrap'} onClick={() => setPanel(panel === 'wrap' ? null : 'wrap')}>
            <WrapText size={13} /> <span style={{ fontSize: 11 }}>Wrap</span>
          </ToolbarBtn>
          <Divider />
          <ToolbarBtn title="Rotate left 90°" onClick={() => update((n) => n.setRotation(rotate(n.getRotation(), -90)))}>
            <RotateCcw size={13} />
          </ToolbarBtn>
          <ToolbarBtn title="Rotate right 90°" onClick={() => update((n) => n.setRotation(rotate(n.getRotation(), 90)))}>
            <RotateCw size={13} />
          </ToolbarBtn>
          <ToolbarBtn title="Flip horizontal" active={flipH} onClick={() => update((n) => n.setFlip(!n.getFlip().flipH, n.getFlip().flipV))}>
            <FlipHorizontal2 size={13} />
          </ToolbarBtn>
          <ToolbarBtn title="Flip vertical" active={flipV} onClick={() => update((n) => n.setFlip(n.getFlip().flipH, !n.getFlip().flipV))}>
            <FlipVertical2 size={13} />
          </ToolbarBtn>
          <Divider />
          {box && (
            <span style={{ fontSize: 11, color: 'var(--text-muted, #666)', padding: '0 4px' }}>
              {(box.width / PX_PER_CM).toFixed(1)} × {(box.height / PX_PER_CM).toFixed(1)} cm
            </span>
          )}
          <Divider />
          {drawing ? (
            <ToolbarBtn title={drawing.kind === 'chart' ? 'Edit chart data…' : drawing.kind === 'smartart' ? 'Edit SmartArt text and layout…' : 'Format shape…'} onClick={() => { setPanel(null); editor.dispatchCommand(OPEN_DRAWING_DIALOG_COMMAND, nodeKey); }}>
              <Pencil size={13} /> <span style={{ fontSize: 11 }}>{drawing.kind === 'chart' ? 'Edit data' : drawing.kind === 'smartart' ? 'Edit' : 'Format'}</span>
            </ToolbarBtn>
          ) : (
            <ToolbarBtn title="Crop" onClick={() => { setPanel(null); setCropMode(true); }}>
              <Crop size={13} />
            </ToolbarBtn>
          )}
          <ToolbarBtn title="Border" active={panel === 'border' || Boolean(border)} onClick={() => setPanel(panel === 'border' ? null : 'border')}>
            <Square size={13} />
          </ToolbarBtn>
          <ToolbarBtn
            title={caption ? 'Remove caption' : 'Add caption'}
            active={Boolean(caption)}
            onClick={() => update((n) => n.setCaption(n.getCaption() ? '' : 'Caption'))}
          >
            <MessageSquareText size={13} />
          </ToolbarBtn>
          <ToolbarBtn title="Alt text and size…" active={panel === 'picture'} onClick={() => setPanel(panel === 'picture' ? null : 'picture')}>
            <Settings2 size={13} />
          </ToolbarBtn>
        </div>
      )}

      {/* ── Wrap text menu ───────────────────────────────────────────────── */}
      {isSelected && panel === 'wrap' && (
        <div style={panelStyle} onMouseDown={e => e.preventDefault()} role="menu" aria-label="Wrap text">
          {WRAP_CHOICES.map((choice) => (
            <button
              key={choice.label}
              type="button"
              role="menuitemradio"
              aria-checked={sameLayout(layout, choice.layout)}
              onMouseDown={(e) => {
                e.preventDefault();
                update((n) => n.setLayout({ ...choice.layout, ...(choice.layout.wrap === 'behind' || choice.layout.wrap === 'front' ? {} : { offsetX: 0, offsetY: 0 }) }));
                setPanel(null);
              }}
              style={{
                display: 'block', width: '100%', textAlign: 'left', padding: '5px 8px', border: 'none', borderRadius: 4,
                cursor: 'pointer', fontSize: 12, color: 'inherit',
                background: sameLayout(layout, choice.layout) ? 'var(--accent-light, rgba(108,99,255,0.2))' : 'transparent',
              }}
            >
              {choice.label}
            </button>
          ))}
          {(layout.wrap === 'behind' || layout.wrap === 'front') && (
            <p style={{ margin: '6px 8px 0', color: 'var(--text-muted, #888)' }}>
              Drag the picture to move it; it moves with its paragraph.
              {layout.wrap === 'behind' ? ' To select it again later, Alt+click (Option+click on Mac) it.' : ''}
            </p>
          )}
        </div>
      )}

      {/* ── Border ───────────────────────────────────────────────────────── */}
      {isSelected && panel === 'border' && (
        <BorderPanel border={border} onChange={(b) => update((n) => n.setBorder(b))} />
      )}

      {/* ── Alt text and size ────────────────────────────────────────────── */}
      {isSelected && panel === 'picture' && (
        <PicturePanel
          altText={altText}
          decorative={decorative}
          width={picW ?? 0}
          height={picH ?? 0}
          natural={natural}
          maxWidth={maxWidth}
          onAlt={(alt, deco) => update((n) => n.setAltText(alt, deco))}
          onSize={(w, h) => update((n) => n.setDimensions(w, h))}
          onReset={() => update((n) => n.setDimensions('inherit', 'inherit'))}
          onClose={() => setPanel(null)}
        />
      )}

      {/* ── Crop toolbar ─────────────────────────────────────────────────── */}
      {cropMode && (
        <div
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
            zIndex: 20, whiteSpace: 'nowrap',
            fontSize: 12, color: 'var(--text-secondary, #aaa)',
          }}
        >
          <span>Drag to select crop area</span>
          <ToolbarBtn title="Apply crop" active disabled={!cropRect || applying} onClick={() => void applyCrop()}>
            <Check size={13} /> Apply
          </ToolbarBtn>
          <ToolbarBtn title="Cancel crop" onClick={cancelCrop}>
            <X size={13} /> Cancel
          </ToolbarBtn>
        </div>
      )}

      {/* ── The picture box (rotated size) ───────────────────────────────── */}
      <div
        style={{
          position: 'relative',
          width: box?.width, height: box?.height,
          outline: isSelected && !cropMode ? '2px solid var(--brand-primary, #6c63ff)' : 'none',
          boxShadow: isSelected && !cropMode ? '0 0 0 4px rgba(108,99,255,0.15)' : 'none',
          border: border ? `${border.width}px solid ${border.color}` : undefined,
          boxSizing: 'content-box',
          cursor: cropMode ? 'crosshair' : floating && isSelected ? 'move' : 'pointer',
          overflow: 'hidden',
        }}
        onMouseDown={(e) => {
          if (!floating || !isSelected || cropMode || e.button !== 0 || e.target !== imgRef.current) return;
          e.preventDefault();
          moveRef.current = { x: e.clientX, y: e.clientY, ox: layout.offsetX, oy: layout.offsetY };
        }}
      >
        <img
          ref={imgRef}
          src={src}
          alt={decorative ? '' : altText}
          draggable={false}
          onDoubleClick={drawing ? () => editor.dispatchCommand(OPEN_DRAWING_DIALOG_COMMAND, nodeKey) : undefined}
          onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          style={{
            ...imgStyle,
            pointerEvents: cropMode ? 'none' : 'auto',
          }}
        />

        {/* ── Crop overlay ───────────────────────────────────────────────── */}
        {cropMode && (
          <div
            style={{ position: 'absolute', inset: 0, zIndex: 8, cursor: 'crosshair' }}
            onMouseDown={e => {
              e.preventDefault();
              const r = e.currentTarget.getBoundingClientRect();
              const scale = r.width / (e.currentTarget.offsetWidth || r.width);
              setCropStart({ x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale });
              setCropEnd(null);
            }}
            onMouseMove={e => {
              if (!cropStart || e.buttons !== 1) return;
              const r = e.currentTarget.getBoundingClientRect();
              const scale = r.width / (e.currentTarget.offsetWidth || r.width);
              setCropEnd({ x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale });
            }}
          >
            {cropRect && (
              <>
                <div style={{ position: 'absolute', left: 0, top: 0, right: 0, height: cropRect.y, background: 'rgba(0,0,0,0.5)', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', left: 0, top: cropRect.y + cropRect.h, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', left: 0, top: cropRect.y, width: cropRect.x, height: cropRect.h, background: 'rgba(0,0,0,0.5)', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', left: cropRect.x + cropRect.w, top: cropRect.y, right: 0, height: cropRect.h, background: 'rgba(0,0,0,0.5)', pointerEvents: 'none' }} />
                <div style={{
                  position: 'absolute', left: cropRect.x, top: cropRect.y, width: cropRect.w, height: cropRect.h,
                  border: '2px dashed rgba(255,255,255,0.9)', boxSizing: 'border-box', pointerEvents: 'none',
                }} />
              </>
            )}
          </div>
        )}

        {/* ── Resize handles ─────────────────────────────────────────────── */}
        {showHandles && (
          (['nw','n','ne','e','se','s','sw','w'] as HandlePos[]).map(pos => (
            <div key={pos} style={resizeHandleStyle(pos)} onMouseDown={e => startResize(e, pos)} />
          ))
        )}
      </div>

      {/* ── Caption ──────────────────────────────────────────────────────── */}
      {caption && (
        <CaptionEditor
          key={caption}
          figure={figure}
          caption={caption}
          width={box?.width}
          onChange={(text) => update((n) => n.setCaption(text || ''))}
        />
      )}
    </div>
  );
}

function CaptionEditor({
  figure, caption, width, onChange,
}: { figure: number | null; caption: string; width?: number; onChange: (text: string) => void }) {
  const [draft, setDraft] = useState(caption);
  return (
    <div
      style={{ width, minWidth: 120, fontSize: 12, fontStyle: 'italic', color: 'var(--text-secondary, #555)', marginTop: 4, display: 'flex', gap: 4 }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <span style={{ whiteSpace: 'nowrap' }}>Figure {figure ?? ''}:</span>
      <input
        aria-label={`Caption for figure ${figure ?? ''}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft.trim() !== caption) onChange(draft.trim() || 'Caption'); }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        style={{ flex: 1, minWidth: 0, font: 'inherit', color: 'inherit', background: 'transparent', border: 'none', borderBottom: '1px dashed var(--border-color, #ccc)', outline: 'none' }}
      />
    </div>
  );
}

const BORDER_COLORS = ['#000000', '#6b7280', '#ffffff', '#2563eb', '#dc2626', '#059669', '#d97706'];

function BorderPanel({ border, onChange }: { border: ImageBorder | null; onChange: (b: ImageBorder | null) => void }) {
  return (
    <div style={panelStyle} onMouseDown={e => e.preventDefault()} aria-label="Picture border">
      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
        {[0, 1, 2, 4].map((w) => (
          <button
            key={w}
            type="button"
            onMouseDown={(e) => { e.preventDefault(); onChange(w ? { width: w, color: border?.color ?? '#000000' } : null); }}
            style={{
              flex: 1, padding: '4px 0', borderRadius: 4, cursor: 'pointer', fontSize: 11, color: 'inherit',
              border: '1px solid var(--border-color, #444)',
              background: (border?.width ?? 0) === w ? 'var(--accent-light, rgba(108,99,255,0.2))' : 'transparent',
            }}
          >
            {w ? `${w} px` : 'None'}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 4 }}>
        {BORDER_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            aria-label={`Border colour ${c}`}
            onMouseDown={(e) => { e.preventDefault(); onChange({ width: border?.width ?? 1, color: c }); }}
            style={{ width: 20, height: 20, borderRadius: 3, cursor: 'pointer', background: c, border: border?.color === c ? '2px solid var(--brand-primary, #6c63ff)' : '1px solid #888' }}
          />
        ))}
      </div>
    </div>
  );
}

function PicturePanel({
  altText, decorative, width, height, natural, maxWidth, onAlt, onSize, onReset, onClose,
}: {
  altText: string;
  decorative: boolean;
  width: number;
  height: number;
  natural: { w: number; h: number } | null;
  maxWidth: number;
  onAlt: (alt: string, decorative: boolean) => void;
  onSize: (w: number, h: number) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const [alt, setAlt] = useState(altText);
  const [deco, setDeco] = useState(decorative);
  const [wCm, setWCm] = useState((width / PX_PER_CM).toFixed(2));
  const [hCm, setHCm] = useState((height / PX_PER_CM).toFixed(2));
  const [lock, setLock] = useState(true);
  const ratio = height > 0 ? width / height : 1;

  const setW = (v: string) => {
    setWCm(v);
    if (lock && Number(v) > 0) setHCm((Number(v) / ratio).toFixed(2));
  };
  const setH = (v: string) => {
    setHCm(v);
    if (lock && Number(v) > 0) setWCm((Number(v) * ratio).toFixed(2));
  };
  const apply = () => {
    onAlt(deco ? '' : alt.trim(), deco);
    const w = Math.round(Number(wCm) * PX_PER_CM);
    const h = Math.round(Number(hCm) * PX_PER_CM);
    if (w >= MIN_PX && h >= MIN_PX && (w !== width || h !== height)) onSize(w, h);
    onClose();
  };
  const field: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '4px 6px', borderRadius: 4, fontSize: 12,
    border: '1px solid var(--border-color, #444)', background: 'var(--bg-primary, #fff)', color: 'var(--text-primary, #111)',
  };
  return (
    <div
      style={panelStyle}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
      role="dialog"
      aria-label="Picture options"
    >
      <label style={{ display: 'block', marginBottom: 4 }} htmlFor="kw-image-alt">Alt text (describes the picture for screen readers)</label>
      <textarea
        id="kw-image-alt"
        rows={2}
        value={alt}
        disabled={deco}
        onChange={(e) => setAlt(e.target.value)}
        style={{ ...field, resize: 'vertical' }}
      />
      <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '6px 0 10px' }}>
        <input type="checkbox" checked={deco} onChange={(e) => setDeco(e.target.checked)} /> Mark as decorative
      </label>
      <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
        <label style={{ flex: 1 }}>Width (cm)<input aria-label="Width in centimetres" type="number" min="0.5" step="0.1" value={wCm} onChange={(e) => setW(e.target.value)} style={field} /></label>
        <label style={{ flex: 1 }}>Height (cm)<input aria-label="Height in centimetres" type="number" min="0.5" step="0.1" value={hCm} onChange={(e) => setH(e.target.value)} style={field} /></label>
      </div>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '6px 0' }}>
        <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> Lock aspect ratio
      </label>
      {natural && (
        <p style={{ margin: '0 0 8px', color: 'var(--text-muted, #888)' }}>
          Original: {natural.w} × {natural.h} px
        </p>
      )}
      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
        <button type="button" onClick={() => { onReset(); onClose(); }} style={{ ...field, width: 'auto', cursor: 'pointer' }} title={`Natural size, up to ${maxWidth} px wide`}>Reset size</button>
        <button type="button" onClick={onClose} style={{ ...field, width: 'auto', cursor: 'pointer' }}>Cancel</button>
        <button type="button" onClick={apply} style={{ ...field, width: 'auto', cursor: 'pointer', background: 'var(--brand-primary, #6c63ff)', color: '#fff', border: 'none' }}>OK</button>
      </div>
    </div>
  );
}
