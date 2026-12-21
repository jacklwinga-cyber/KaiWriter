/**
 * Image layout options, as in Word's "Wrap Text" / Layout Options, and the
 * other per-image properties stored with an ImageNode. Plain data and pure
 * functions (shared by the node, the editor UI and the exporters).
 */

/** How text flows around the image. */
export type ImageWrap = 'inline' | 'square' | 'topBottom' | 'behind' | 'front';
/** Horizontal position for square (left/right) and top-and-bottom (left/center/right) wrapping. */
export type ImageHAlign = 'left' | 'center' | 'right';
/** Older documents stored only this (v1). */
export type ImageAlignment = 'inline' | 'left' | 'center' | 'right';
export type ImageRotation = 0 | 90 | 180 | 270;

export interface ImageBorder {
  /** CSS px. */
  width: number;
  color: string;
}

export interface ImageLayout {
  wrap: ImageWrap;
  align: ImageHAlign;
  /** For behind/front: offset from the top-left of the paragraph the image is anchored to (CSS px). */
  offsetX: number;
  offsetY: number;
  /** Stacking order among pictures in front of the text (Bring Forward / Send Backward); 0 when not set. */
  z?: number;
}

export const WRAP_LABELS: Record<ImageWrap, string> = {
  inline: 'In line with text',
  square: 'Square',
  topBottom: 'Top and bottom',
  behind: 'Behind text',
  front: 'In front of text',
};

export const DEFAULT_LAYOUT: ImageLayout = { wrap: 'inline', align: 'left', offsetX: 0, offsetY: 0 };

/** v1 documents: inline → in line; left/right → square on that side; center → top and bottom, centred. */
export function layoutFromAlignment(alignment: ImageAlignment | undefined): ImageLayout {
  switch (alignment) {
    case 'left': return { ...DEFAULT_LAYOUT, wrap: 'square', align: 'left' };
    case 'right': return { ...DEFAULT_LAYOUT, wrap: 'square', align: 'right' };
    case 'center': return { ...DEFAULT_LAYOUT, wrap: 'topBottom', align: 'center' };
    default: return { ...DEFAULT_LAYOUT };
  }
}

/** The closest v1 alignment (kept in saved JSON so older app versions still show something sensible). */
export function alignmentFromLayout(layout: ImageLayout): ImageAlignment {
  if (layout.wrap === 'inline' || layout.wrap === 'behind' || layout.wrap === 'front') return 'inline';
  if (layout.wrap === 'square') return layout.align === 'right' ? 'right' : 'left';
  return layout.align === 'center' ? 'center' : layout.align;
}

export function normalizeLayout(value: Partial<ImageLayout> | undefined, fallback: ImageAlignment | undefined): ImageLayout {
  if (!value || !value.wrap) return layoutFromAlignment(fallback);
  const wrap: ImageWrap = (['inline', 'square', 'topBottom', 'behind', 'front'] as const).includes(value.wrap) ? value.wrap : 'inline';
  let align: ImageHAlign = value.align === 'center' || value.align === 'right' ? value.align : 'left';
  if (wrap === 'square' && align === 'center') align = 'left'; // square wrapping needs a side
  const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : 0);
  const z = wrap === 'front' ? Math.max(0, Math.min(500, num(value.z))) : 0;
  return { wrap, align, offsetX: num(value.offsetX), offsetY: num(value.offsetY), ...(z ? { z } : {}) };
}

export function normalizeRotation(value: unknown): ImageRotation {
  const n = ((Math.round(Number(value) / 90) * 90) % 360 + 360) % 360;
  return (n === 90 || n === 180 || n === 270 ? n : 0) as ImageRotation;
}

export function rotate(rotation: ImageRotation, by: 90 | -90): ImageRotation {
  return normalizeRotation(rotation + by);
}

export function normalizeBorder(value: unknown): ImageBorder | null {
  const b = value as Partial<ImageBorder> | null | undefined;
  if (!b || typeof b.width !== 'number' || b.width <= 0) return null;
  const color = typeof b.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(b.color) ? b.color : '#000000';
  return { width: Math.min(12, Math.round(b.width)), color };
}

/** Box size on the page: width and height swap when turned 90° or 270°. */
export function rotatedBox(width: number, height: number, rotation: ImageRotation): { width: number; height: number } {
  return rotation === 90 || rotation === 270 ? { width: height, height: width } : { width, height };
}

/** CSS transform for the picture inside its box. */
export function imageTransform(rotation: ImageRotation, flipH: boolean, flipV: boolean): string {
  const parts: string[] = [];
  if (rotation) parts.push(`rotate(${rotation}deg)`);
  if (flipH || flipV) parts.push(`scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`);
  return parts.join(' ');
}

/** CSS for the image's outer wrapper for a layout. */
export function wrapperStyle(layout: ImageLayout): Partial<CSSStyleDeclaration> {
  const style: Partial<CSSStyleDeclaration> = {
    display: '', float: '', marginLeft: '', marginRight: '', marginBottom: '', marginTop: '',
    position: '', left: '', top: '', zIndex: '', textAlign: '', width: '', verticalAlign: '',
  };
  switch (layout.wrap) {
    case 'square':
      return {
        ...style,
        display: 'block',
        float: layout.align === 'right' ? 'right' : 'left',
        marginLeft: layout.align === 'right' ? '12px' : '0',
        marginRight: layout.align === 'right' ? '0' : '12px',
        marginBottom: '8px',
      };
    case 'topBottom':
      return { ...style, display: 'block', width: '100%', textAlign: layout.align, marginTop: '4px', marginBottom: '8px' };
    case 'behind':
    case 'front':
      return {
        ...style,
        display: 'block',
        // Left where the text puts it; the picture's own offsets move it from there.
        position: 'absolute',
        zIndex: layout.wrap === 'behind' ? '0' : String(3 + (layout.z ?? 0)),
      };
    default:
      return { ...style, display: 'inline-block', verticalAlign: 'middle' };
  }
}

/** Figure numbers for captioned images, in document order (key → number). */
export function figureNumbers(captionedKeysInOrder: string[]): Map<string, number> {
  return new Map(captionedKeysInOrder.map((key, i) => [key, i + 1]));
}

/** Picture stacking commands, as Word's Bring to Front / Bring Forward / Send Backward / Send to Back. */
export type StackMove = 'front' | 'forward' | 'backward' | 'back';

/**
 * New stacking order: `keys` lists the pictures in front of the text from
 * bottom to top; returns them reordered with `key` moved.
 */
export function restack(keys: string[], key: string, move: StackMove): string[] {
  const list = keys.filter((k) => k !== key);
  const at = keys.indexOf(key);
  const index = move === 'front' ? list.length : move === 'back' ? 0
    : move === 'forward' ? Math.min(list.length, (at < 0 ? list.length : at) + 1)
      : Math.max(0, (at < 0 ? 0 : at) - 1);
  list.splice(index, 0, key);
  return list;
}
