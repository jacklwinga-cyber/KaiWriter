import type {
  DOMConversionMap,
  DOMConversionOutput,
  DOMExportOutput,
  EditorConfig,
  LexicalNode,
  NodeKey,
  SerializedLexicalNode,
  Spread,
} from 'lexical';

import { DecoratorNode } from 'lexical';
import { normalizeDrawing, type Drawing } from '../../../lib/drawings';
import React, { Suspense } from 'react';
import {
  alignmentFromLayout, imageTransform, normalizeBorder, normalizeLayout, normalizeRotation, wrapperStyle,
  type ImageBorder, type ImageLayout, type ImageRotation,
} from './imageLayout';

export type { ImageBorder, ImageLayout, ImageRotation, ImageWrap } from './imageLayout';
import { isPictureShape, type PictureShape } from '../../../lib/pictureShape';

/** Crop to Shape: the shape, the picture before shaping, and the border drawn into it. */
export interface PictureShapeState { kind: PictureShape; source: string; border: string }

function normalizeShape(value: unknown): PictureShapeState | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (!isPictureShape(v.kind) || typeof v.source !== 'string' || !/^data:image\//.test(v.source)) return null;
  return { kind: v.kind, source: v.source, border: typeof v.border === 'string' ? v.border.slice(0, 40) : '' };
}

const ImageComponent = React.lazy(() => import('./ImageComponent'));

// ── Types ──────────────────────────────────────────────────────────────────

export type ImageAlignment = 'inline' | 'left' | 'center' | 'right';

export interface ImagePayload {
  altText: string;
  height?: number;
  key?: NodeKey;
  maxWidth?: number;
  src: string;
  width?: number;
  alignment?: ImageAlignment;
  offsetX?: number;
  offsetY?: number;
  /** Shapes, text boxes, WordArt, SmartArt and charts remember what they show, so they can be edited. */
  drawing?: Drawing;
  /** Word's text wrapping; when missing it follows `alignment`. */
  layout?: Partial<ImageLayout>;
  rotation?: number;
  flipH?: boolean;
  flipV?: boolean;
  border?: ImageBorder | null;
  shape?: PictureShapeState | null;
  caption?: string;
  /** Purely decorative: screen readers skip it (empty alt text). */
  decorative?: boolean;
  /** Web, email or phone address the picture links to (Word's Hyperlink on a picture). */
  link?: string;
  /** Pictures with the same group id select and move together (Word's Group). */
  group?: string;
}

export type SerializedImageNode = Spread<
  {
    altText: string;
    height?: number;
    maxWidth?: number;
    src: string;
    width?: number;
    alignment?: ImageAlignment;
  offsetX?: number;
  offsetY?: number;
    drawing?: Drawing;
    layout?: Partial<ImageLayout>;
    rotation?: number;
    flipH?: boolean;
    flipV?: boolean;
    border?: ImageBorder | null;
    shape?: PictureShapeState | null;
    caption?: string;
    decorative?: boolean;
    link?: string;
    group?: string;
    type: 'image';
    version: 1;
  },
  SerializedLexicalNode
>;

// ── Node ───────────────────────────────────────────────────────────────────

export class ImageNode extends DecoratorNode<React.ReactNode> {
  __offsetX = 0;
  __offsetY = 0;
  __src: string;
  __altText: string;
  __width: 'inherit' | number;
  __height: 'inherit' | number;
  __maxWidth: number;
  __layout: ImageLayout;
  __drawing: Drawing | null = null;
  __rotation: ImageRotation = 0;
  __flipH = false;
  __flipV = false;
  __border: ImageBorder | null = null;
  __caption = '';
  __decorative = false;
  __link = '';
  __group = '';
  __shape: PictureShapeState | null = null;

  static getType(): string {
    return 'image';
  }

  static clone(node: ImageNode): ImageNode {
    const copy = new ImageNode(
      node.__src,
      node.__altText,
      node.__maxWidth,
      node.__width,
      node.__height,
      undefined,
      node.__key,
    );
    copy.__layout=node.__layout;
    copy.__offsetX=node.__offsetX;copy.__offsetY=node.__offsetY;copy.__drawing=node.__drawing;
    copy.__rotation=node.__rotation;copy.__flipH=node.__flipH;copy.__flipV=node.__flipV;
    copy.__border=node.__border;copy.__caption=node.__caption;copy.__decorative=node.__decorative;
    copy.__link=node.__link;copy.__group=node.__group;copy.__shape=node.__shape;
    return copy;
  }

  static importJSON(serializedNode: SerializedImageNode): ImageNode {
    const { altText, height, width, maxWidth, src, alignment, layout, rotation, flipH, flipV, border, caption, decorative, link, group, shape } = serializedNode;
    const node=$createImageNode({ altText, height, maxWidth, src, width, alignment, layout, rotation, flipH, flipV, border, caption, decorative, link, group, shape });
    node.__offsetX=serializedNode.offsetX??0;node.__offsetY=serializedNode.offsetY??0;node.__drawing=normalizeDrawing(serializedNode.drawing);return node;
  }

  exportDOM(): DOMExportOutput {
    const element = document.createElement('img');
    element.setAttribute('src', this.__src);
    element.setAttribute('alt', this.__decorative ? '' : this.__altText);
    element.setAttribute('width', String(this.__width));
    element.setAttribute('height', String(this.__height));
    const alignment = this.getAlignment();
    if (alignment !== 'inline') {
      element.setAttribute('data-alignment', alignment);
    }
    if (this.__layout.wrap !== 'inline') element.setAttribute('data-wrap', this.__layout.wrap);
    if(alignment==='center'){element.style.display='block';element.style.marginLeft='auto';element.style.marginRight='auto';}
    else if(alignment==='left'||alignment==='right')element.style.float=alignment;
    element.style.position='relative';element.style.left=`${this.__offsetX}px`;element.style.top=`${this.__offsetY}px`;
    element.dataset.offsetX=String(this.__offsetX);element.dataset.offsetY=String(this.__offsetY);
    const transform = imageTransform(this.__rotation, this.__flipH, this.__flipV);
    if (transform) element.style.transform = transform;
    if (this.__border && !this.__shape) element.style.border = `${this.__border.width}px solid ${this.__border.color}`;
    if (this.__group) element.dataset.group = this.__group;
    let picture: HTMLElement = element;
    if (this.__link) {
      const a = document.createElement('a');
      a.href = this.__link;
      a.append(element);
      picture = a;
    }
    if (!this.__caption) return { element: picture };
    const figure = document.createElement('figure');
    const figcaption = document.createElement('figcaption');
    figcaption.textContent = this.__caption;
    figure.append(picture, figcaption);
    return { element: figure };
  }

  static importDOM(): DOMConversionMap | null {
    return {
      img: () => ({
        conversion: convertImageElement,
        priority: 0,
      }),
      // The caption of a <figure> with a picture is kept on the picture; don't import it twice.
      figcaption: (node: Node) =>
        node instanceof HTMLElement && node.parentElement?.tagName === 'FIGURE' && node.parentElement.querySelector('img')
          ? { conversion: () => ({ node: null, after: () => [] }), priority: 1 }
          : null,
    };
  }

  constructor(
    src: string,
    altText: string,
    maxWidth: number,
    width?: 'inherit' | number,
    height?: 'inherit' | number,
    alignment?: ImageAlignment,
    key?: NodeKey,
  ) {
    super(key);
    this.__src = src;
    this.__altText = altText;
    this.__maxWidth = maxWidth;
    this.__width = width || 'inherit';
    this.__height = height || 'inherit';
    this.__layout = normalizeLayout(undefined, alignment);
  }

  exportJSON(): SerializedImageNode {
    return {
      altText: this.getAltText(),
      height: this.__height === 'inherit' ? 0 : this.__height,
      maxWidth: this.__maxWidth,
      src: this.getSrc(),
      width: this.__width === 'inherit' ? 0 : this.__width,
      offsetX:this.__offsetX,offsetY:this.__offsetY,
      alignment: this.getAlignment(),
      layout: this.__layout,
      ...(this.__rotation ? { rotation: this.__rotation } : {}),
      ...(this.__flipH ? { flipH: true } : {}),
      ...(this.__flipV ? { flipV: true } : {}),
      ...(this.__border ? { border: this.__border } : {}),
      ...(this.__caption ? { caption: this.__caption } : {}),
      ...(this.__decorative ? { decorative: true } : {}),
      ...(this.__drawing ? { drawing: this.__drawing } : {}),
      ...(this.__link ? { link: this.__link } : {}),
      ...(this.__group ? { group: this.__group } : {}),
      ...(this.__shape ? { shape: this.__shape } : {}),
      type: 'image',
      version: 1,
    };
  }

  // ── Getters ───────────────────────────────────────────────────────────────

  getSrc(): string { return this.getLatest().__src; }
  getAltText(): string { return this.__altText; }
  getAlignment(): ImageAlignment { return alignmentFromLayout(this.getLatest().__layout); }
  getLayout(): ImageLayout { return this.getLatest().__layout; }
  getRotation(): ImageRotation { return this.getLatest().__rotation; }
  getFlip(): { flipH: boolean; flipV: boolean } { const n = this.getLatest(); return { flipH: n.__flipH, flipV: n.__flipV }; }
  getBorder(): ImageBorder | null { return this.getLatest().__border; }
  getCaption(): string { return this.getLatest().__caption; }
  isDecorative(): boolean { return this.getLatest().__decorative; }
  getOffset(): { x: number; y: number } { const n = this.getLatest(); return { x: n.__offsetX, y: n.__offsetY }; }
  getDrawing(): Drawing | null { return this.__drawing; }
  getDimensions(): { width: 'inherit' | number; height: 'inherit' | number } { return { width: this.__width, height: this.__height }; }
  setDrawing(drawing: Drawing | null): this { const wr = this.getWritable(); wr.__drawing = drawing; return wr; }
  setAltText(altText: string, decorative = false): this { const wr = this.getWritable(); wr.__altText = altText; wr.__decorative = decorative; return wr; }
  setLayout(layout: Partial<ImageLayout>): this { const wr = this.getWritable(); wr.__layout = normalizeLayout({ ...wr.__layout, ...layout }, undefined); return wr; }
  setRotation(rotation: number): this { const wr = this.getWritable(); wr.__rotation = normalizeRotation(rotation); return wr; }
  setFlip(flipH: boolean, flipV: boolean): this { const wr = this.getWritable(); wr.__flipH = flipH; wr.__flipV = flipV; return wr; }
  setBorder(border: ImageBorder | null): this { const wr = this.getWritable(); wr.__border = normalizeBorder(border); return wr; }
  getLink(): string { return this.getLatest().__link; }
  getGroup(): string { return this.getLatest().__group; }
  setLink(link: string): this { const wr = this.getWritable(); wr.__link = normalizePictureLink(link); return wr; }
  setGroup(group: string): this { const wr = this.getWritable(); wr.__group = normalizeGroup(group); return wr; }
  setCaption(caption: string): this { const wr = this.getWritable(); wr.__caption = caption.trim().slice(0, 500); return wr; }

  // ── Setters (must be called inside editor.update()) ───────────────────────

  /** In line, float left/right, or centred on its own line (the quick buttons on the picture). */
  setAlignment(alignment: ImageAlignment): this {
    const wr = this.getWritable();
    wr.__layout = normalizeLayout(undefined, alignment);
    return wr;
  }

  setDimensions(width: number | 'inherit', height: number | 'inherit'): this {
    const wr = this.getWritable();
    wr.__width = width;
    wr.__height = height;
    return wr;
  }

  getPosition():{x:number;y:number}{const n=this.getLatest();return {x:n.__offsetX,y:n.__offsetY};}
  setPosition(x:number,y:number):this {const node=this.getWritable();node.__offsetX=Math.round(x);node.__offsetY=Math.round(y);return node;}

  /** A new picture (crop, replace, edit…) becomes the new starting point, so any shape is dropped. */
  setSrc(src: string): this {
    const wr = this.getWritable();
    wr.__src = src;
    wr.__shape = null;
    return wr;
  }

  getShape(): PictureShapeState | null { return this.getLatest().__shape; }
  /** Shows `src`, the picture cut to `shape`. */
  setShape(shape: PictureShapeState, src: string): this {
    const wr = this.getWritable();
    wr.__shape = normalizeShape(shape);
    wr.__src = src;
    return wr;
  }
  /** Back to the picture as it was before Crop to Shape. */
  clearShape(): this {
    const shape = this.getLatest().__shape;
    if (!shape) return this;
    const wr = this.getWritable();
    wr.__src = shape.source;
    wr.__shape = null;
    return wr;
  }

  // ── DOM ───────────────────────────────────────────────────────────────────

  /** Text wrapping styles on the outer wrapper span. */
  private _applyAlignmentStyle(el: HTMLElement): void {
    Object.assign(el.style, wrapperStyle(this.__layout));
    el.setAttribute('data-wrap', this.__layout.wrap);
  }

  createDOM(config: EditorConfig): HTMLElement {
    const span = document.createElement('span');
    const className = config.theme.image;
    if (className !== undefined) span.className = className;
    this._applyAlignmentStyle(span);
    return span;
  }

  updateDOM(prevNode: ImageNode, dom: HTMLElement): false {
    // Re-apply alignment style whenever the node changes
    if (prevNode.__layout !== this.__layout) {
      this._applyAlignmentStyle(dom);
    }
    return false; // reuse existing DOM element
  }

  decorate(): React.ReactNode {
    return React.createElement(Suspense, {fallback:null}, React.createElement(ImageComponent, {
      offsetX:this.__offsetX,offsetY:this.__offsetY,src:this.__src,altText:this.__altText,width:this.__width,height:this.__height,maxWidth:this.__maxWidth,nodeKey:this.__key,alignment:this.getAlignment(),
      wrap:this.__layout.wrap,rotation:this.__rotation,flipH:this.__flipH,flipV:this.__flipV,border:this.__border,caption:this.__caption,decorative:this.__decorative,link:this.__link,group:this.__group,shape:this.__shape?.kind??'',shapeBorder:this.__shape?.border??'',
    }));
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────

export function $createImageNode({
  altText,
  height,
  maxWidth = 500,
  src,
  width,
  alignment,
  key,
  drawing,
  layout,
  rotation,
  flipH,
  flipV,
  border,
  caption,
  decorative,
  link,
  group,
  shape,
}: ImagePayload): ImageNode {
  const node = new ImageNode(src, altText, maxWidth, width, height, alignment, key);
  if (drawing) node.__drawing = drawing;
  if (layout) node.__layout = normalizeLayout(layout, alignment);
  node.__rotation = normalizeRotation(rotation ?? 0);
  node.__flipH = Boolean(flipH);
  node.__flipV = Boolean(flipV);
  node.__border = normalizeBorder(border);
  node.__caption = typeof caption === 'string' ? caption.trim().slice(0, 500) : '';
  node.__decorative = Boolean(decorative);
  node.__link = normalizePictureLink(link);
  node.__group = normalizeGroup(group);
  node.__shape = normalizeShape(shape);
  return node;
}

/** Only web, email and phone links are kept on a picture (never javascript: or data:). */
export function normalizePictureLink(link: unknown): string {
  return typeof link === 'string' && /^(https?:\/\/|mailto:|tel:)\S+$/i.test(link.trim()) ? link.trim().slice(0, 2000) : '';
}

function normalizeGroup(group: unknown): string {
  return typeof group === 'string' && /^[\w-]{1,40}$/.test(group) ? group : '';
}

export function $isImageNode(
  node: LexicalNode | null | undefined,
): node is ImageNode {
  return node instanceof ImageNode;
}

function convertImageElement(domNode: Node): null | DOMConversionOutput {
  if (domNode instanceof HTMLImageElement) {
    const { alt: altText, src, width, height } = domNode;
    if(!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(src))return null;
    const alignment = domNode.getAttribute('data-alignment');
    const node = $createImageNode({ altText, height, src, width, alignment: alignment === 'left' || alignment === 'right' || alignment === 'center' ? alignment : undefined });
    const caption = domNode.closest('figure')?.querySelector('figcaption')?.textContent?.trim();
    if (caption) node.__caption = caption.slice(0, 500);
    if (domNode.dataset.group) node.__group = normalizeGroup(domNode.dataset.group);
    node.__offsetX=Number(domNode.dataset.offsetX)||0;node.__offsetY=Number(domNode.dataset.offsetY)||0;
    return { node };
  }
  return null;
}
