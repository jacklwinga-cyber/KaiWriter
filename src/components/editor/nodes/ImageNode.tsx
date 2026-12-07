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
import React, { Suspense } from 'react';
import {
  alignmentFromLayout,
  imageTransform,
  normalizeBorder,
  normalizeLayout,
  normalizeRotation,
  wrapperStyle,
  type ImageAlignment,
  type ImageBorder,
  type ImageLayout,
  type ImageRotation,
} from './imageLayout';
import { normalizeDrawing, type Drawing } from '../../../lib/drawings';

const ImageComponent = React.lazy(() => import('./ImageComponent'));

export type { ImageAlignment, ImageBorder, ImageLayout, ImageRotation } from './imageLayout';

// ── Types ──────────────────────────────────────────────────────────────────

export interface ImagePayload {
  altText: string;
  height?: number;
  key?: NodeKey;
  maxWidth?: number;
  src: string;
  width?: number;
  /** v1 alignment; used when `layout` is not given. */
  alignment?: ImageAlignment;
  layout?: Partial<ImageLayout>;
  rotation?: ImageRotation;
  flipH?: boolean;
  flipV?: boolean;
  border?: ImageBorder | null;
  caption?: string;
  /** Purely decorative: screen readers skip it (empty alt text). */
  decorative?: boolean;
  /** A shape, text box or chart drawn as this picture (Insert tab); null for a photo. */
  drawing?: Drawing | null;
}

export type SerializedImageNode = Spread<
  {
    altText: string;
    height?: number;
    maxWidth?: number;
    src: string;
    width?: number;
    /** Kept for older app versions (v1); `layout` is authoritative from v2. */
    alignment?: ImageAlignment;
    layout?: ImageLayout;
    rotation?: ImageRotation;
    flipH?: boolean;
    flipV?: boolean;
    border?: ImageBorder | null;
    caption?: string;
    decorative?: boolean;
    drawing?: Drawing;
    type: 'image';
    version: 1 | 2;
  },
  SerializedLexicalNode
>;

// ── Node ───────────────────────────────────────────────────────────────────

export class ImageNode extends DecoratorNode<React.ReactNode> {
  __src: string;
  __altText: string;
  __width: 'inherit' | number;
  __height: 'inherit' | number;
  __maxWidth: number;
  __layout: ImageLayout;
  __rotation: ImageRotation;
  __flipH: boolean;
  __flipV: boolean;
  __border: ImageBorder | null;
  __caption: string;
  __decorative: boolean;
  __drawing: Drawing | null;

  static getType(): string {
    return 'image';
  }

  static clone(node: ImageNode): ImageNode {
    const clone = new ImageNode(node.__src, node.__altText, node.__maxWidth, node.__width, node.__height, undefined, node.__key);
    clone.__layout = node.__layout;
    clone.__rotation = node.__rotation;
    clone.__flipH = node.__flipH;
    clone.__flipV = node.__flipV;
    clone.__border = node.__border;
    clone.__caption = node.__caption;
    clone.__decorative = node.__decorative;
    clone.__drawing = node.__drawing;
    return clone;
  }

  static importJSON(serializedNode: SerializedImageNode): ImageNode {
    const { altText, height, width, maxWidth, src, alignment, layout, rotation, flipH, flipV, border, caption, decorative, drawing } =
      serializedNode;
    return $createImageNode({
      altText, height, maxWidth, src, width, alignment, layout, rotation, flipH, flipV, border, caption, decorative, drawing,
    });
  }

  exportDOM(): DOMExportOutput {
    const element = document.createElement('img');
    element.setAttribute('src', this.__src);
    element.setAttribute('alt', this.__decorative ? '' : this.__altText);
    if (this.__width !== 'inherit') element.setAttribute('width', String(this.__width));
    if (this.__height !== 'inherit') element.setAttribute('height', String(this.__height));
    const alignment = alignmentFromLayout(this.__layout);
    if (alignment !== 'inline') element.setAttribute('data-alignment', alignment);
    if (this.__layout.wrap !== 'inline') element.setAttribute('data-wrap', this.__layout.wrap);
    const transform = imageTransform(this.__rotation, this.__flipH, this.__flipV);
    if (transform) element.style.transform = transform;
    if (this.__border) element.style.border = `${this.__border.width}px solid ${this.__border.color}`;
    if (!this.__caption) return { element };
    const figure = document.createElement('figure');
    const figcaption = document.createElement('figcaption');
    figcaption.textContent = this.__caption;
    figure.append(element, figcaption);
    return { element: figure };
  }

  static importDOM(): DOMConversionMap | null {
    return {
      img: (_node: Node) => ({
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
    this.__rotation = 0;
    this.__flipH = false;
    this.__flipV = false;
    this.__border = null;
    this.__caption = '';
    this.__decorative = false;
    this.__drawing = null;
  }

  exportJSON(): SerializedImageNode {
    return {
      altText: this.getAltText(),
      height: this.__height === 'inherit' ? 0 : this.__height,
      maxWidth: this.__maxWidth,
      src: this.getSrc(),
      width: this.__width === 'inherit' ? 0 : this.__width,
      alignment: alignmentFromLayout(this.__layout),
      layout: this.__layout,
      rotation: this.__rotation,
      flipH: this.__flipH,
      flipV: this.__flipV,
      border: this.__border,
      caption: this.__caption,
      decorative: this.__decorative,
      ...(this.__drawing ? { drawing: this.__drawing } : {}),
      type: 'image',
      version: 2,
    };
  }

  // ── Getters ───────────────────────────────────────────────────────────────

  getSrc(): string { return this.getLatest().__src; }
  getAltText(): string { return this.getLatest().__altText; }
  getAlignment(): ImageAlignment { return alignmentFromLayout(this.getLatest().__layout); }
  getLayout(): ImageLayout { return this.getLatest().__layout; }
  getRotation(): ImageRotation { return this.getLatest().__rotation; }
  getFlip(): { flipH: boolean; flipV: boolean } { const n = this.getLatest(); return { flipH: n.__flipH, flipV: n.__flipV }; }
  getBorder(): ImageBorder | null { return this.getLatest().__border; }
  getCaption(): string { return this.getLatest().__caption; }
  isDecorative(): boolean { return this.getLatest().__decorative; }
  getDrawing(): Drawing | null { return this.getLatest().__drawing; }
  getDimensions(): { width: 'inherit' | number; height: 'inherit' | number } {
    const n = this.getLatest();
    return { width: n.__width, height: n.__height };
  }

  // ── Setters (must be called inside editor.update()) ───────────────────────

  /** v1 API: inline / left / center / right. */
  setAlignment(alignment: ImageAlignment): this {
    return this.setLayout(normalizeLayout(undefined, alignment));
  }

  setLayout(layout: Partial<ImageLayout>): this {
    const wr = this.getWritable();
    wr.__layout = normalizeLayout({ ...wr.__layout, ...layout }, undefined);
    return wr;
  }

  setDimensions(width: number | 'inherit', height: number | 'inherit'): this {
    const wr = this.getWritable();
    wr.__width = width;
    wr.__height = height;
    return wr;
  }

  setSrc(src: string): this {
    const wr = this.getWritable();
    wr.__src = src;
    return wr;
  }

  setAltText(altText: string, decorative = false): this {
    const wr = this.getWritable();
    wr.__altText = altText;
    wr.__decorative = decorative;
    return wr;
  }

  setRotation(rotation: ImageRotation): this {
    const wr = this.getWritable();
    wr.__rotation = normalizeRotation(rotation);
    return wr;
  }

  setFlip(flipH: boolean, flipV: boolean): this {
    const wr = this.getWritable();
    wr.__flipH = flipH;
    wr.__flipV = flipV;
    return wr;
  }

  setBorder(border: ImageBorder | null): this {
    const wr = this.getWritable();
    wr.__border = normalizeBorder(border);
    return wr;
  }

  setDrawing(drawing: Drawing | null): this {
    const wr = this.getWritable();
    wr.__drawing = drawing ? normalizeDrawing(drawing) : null;
    return wr;
  }

  setCaption(caption: string): this {
    const wr = this.getWritable();
    wr.__caption = caption.trim().slice(0, 500);
    return wr;
  }

  // ── DOM ───────────────────────────────────────────────────────────────────

  private _applyLayout(el: HTMLElement): void {
    Object.assign(el.style, wrapperStyle(this.__layout));
    el.setAttribute('data-wrap', this.__layout.wrap);
  }

  createDOM(config: EditorConfig): HTMLElement {
    const span = document.createElement('span');
    const className = config.theme.image;
    if (className !== undefined) span.className = className;
    this._applyLayout(span);
    return span;
  }

  updateDOM(prevNode: ImageNode, dom: HTMLElement): false {
    if (prevNode.__layout !== this.__layout) this._applyLayout(dom);
    return false; // reuse existing DOM element
  }

  isInline(): boolean {
    return true;
  }

  decorate(): React.ReactNode {
    return (
      <Suspense fallback={null}>
        <ImageComponent
          src={this.__src}
          altText={this.__altText}
          width={this.__width}
          height={this.__height}
          maxWidth={this.__maxWidth}
          nodeKey={this.getKey()}
          layout={this.__layout}
          rotation={this.__rotation}
          flipH={this.__flipH}
          flipV={this.__flipV}
          border={this.__border}
          caption={this.__caption}
          decorative={this.__decorative}
          drawing={this.__drawing}
        />
      </Suspense>
    );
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
  layout,
  rotation,
  flipH,
  flipV,
  border,
  caption,
  decorative,
  drawing,
  key,
}: ImagePayload): ImageNode {
  const node = new ImageNode(src, altText, maxWidth, width, height, alignment, key);
  if (layout) node.__layout = normalizeLayout(layout, alignment);
  node.__rotation = normalizeRotation(rotation ?? 0);
  node.__flipH = Boolean(flipH);
  node.__flipV = Boolean(flipV);
  node.__border = normalizeBorder(border);
  node.__caption = typeof caption === 'string' ? caption.trim().slice(0, 500) : '';
  node.__decorative = Boolean(decorative);
  node.__drawing = drawing ? normalizeDrawing(drawing) : null;
  return node;
}

export function $isImageNode(
  node: LexicalNode | null | undefined,
): node is ImageNode {
  return node instanceof ImageNode;
}

function convertImageElement(domNode: Node): null | DOMConversionOutput {
  if (domNode instanceof HTMLImageElement) {
    const { alt: altText, src } = domNode;
    // Only explicit size attributes count (a detached <img> reports 0 for width/height).
    const width = Number(domNode.getAttribute('width')) || undefined;
    const height = Number(domNode.getAttribute('height')) || undefined;
    const alignment = domNode.getAttribute('data-alignment') as ImageAlignment | null;
    const node = $createImageNode({ altText, height, src, width, alignment: alignment ?? undefined });
    // A <figure><img><figcaption> from KaiWriter (or the web) keeps its caption.
    const caption = domNode.closest('figure')?.querySelector('figcaption')?.textContent?.trim();
    if (caption) node.__caption = caption.slice(0, 500);
    return { node };
  }
  return null;
}
