/**
 * Insert ▸ Cover Page: a designed first page (title, subtitle, author, date)
 * followed by a page break. Its blocks are marked, so inserting another
 * cover page replaces it and Remove Current Cover Page takes it out.
 */
import {
  $createParagraphNode, $createTextNode, $getRoot, $getState, $setState, createState, type LexicalEditor, type LexicalNode, type ElementFormatType,
} from 'lexical';
import { $createHeadingNode } from '@lexical/rich-text';
import { $createPageBreakNode } from '../nodes/PageBreakNode';
import { $createImageNode } from '../nodes/ImageNode';
import { setParagraphFormat } from '../../../lib/paragraphStyleState';
import { defaultShape, drawingAltText, type ShapeDrawing } from '../../../lib/drawings';
import { drawingPng } from '../../../lib/rasterize';

export type CoverDesign = 'classic' | 'banded' | 'sideline' | 'minimal';
export interface CoverInfo { title: string; subtitle: string; author: string; date: string }

export const COVER_DESIGNS: Array<{ design: CoverDesign; label: string; hint: string; accent: string }> = [
  { design: 'classic', label: 'Classic', hint: 'Centred title and subtitle, author and date below', accent: '#1F3864' },
  { design: 'banded', label: 'Banded', hint: 'A coloured band with the title in white', accent: '#164E63' },
  { design: 'sideline', label: 'Sideline', hint: 'Left-aligned, with a gold bar above the title', accent: '#B7892F' },
  { design: 'minimal', label: 'Minimal', hint: 'Plain title low on the page', accent: '#262626' },
];

/** Marks the blocks that make up the cover page. */
export const coverPageState = createState('kwCover', { parse: (v): boolean => v === true });

const mark = <T extends LexicalNode>(node: T): T => { $setState(node, coverPageState, true); return node; };

function para(text: string, css: string, opts: { bold?: boolean; align?: ElementFormatType; indent?: number; heading?: boolean; spaceBefore?: number } = {}) {
  const p = mark(opts.heading ? $createHeadingNode('h1') : $createParagraphNode());
  if (opts.align) p.setFormat(opts.align);
  if (opts.indent || opts.spaceBefore) setParagraphFormat(p, { indentLeft: opts.indent ?? 0, spaceBefore: opts.spaceBefore ?? 0 });
  if (text) {
    const t = $createTextNode(text);
    if (css) t.setStyle(css);
    if (opts.bold) t.toggleFormat('bold');
    p.append(t);
  }
  return p;
}

/** Empty lines to push the next block down the page. */
const space = (n: number) => Array.from({ length: n }, () => para('', ''));

export function $removeCoverPage(): boolean {
  const marked = $getRoot().getChildren().filter((n) => $getState(n, coverPageState));
  marked.forEach((n) => n.remove());
  return marked.length > 0;
}

export async function insertCoverPage(editor: LexicalEditor, design: CoverDesign, info: CoverInfo, textWidth: number): Promise<void> {
  const accent = COVER_DESIGNS.find((d) => d.design === design)?.accent ?? '#1F3864';
  const width = Math.max(200, Math.round(textWidth));
  const band: ShapeDrawing = { ...defaultShape('rect'), fill: accent, stroke: null, text: info.title, textColor: '#FFFFFF', fontSize: 34, bold: true, align: 'left' };
  const bar: ShapeDrawing = { ...defaultShape('rect'), fill: accent, stroke: null };
  const bandSrc = design === 'banded' ? await drawingPng(band, width, 150) : '';
  const barSrc = design === 'sideline' ? await drawingPng(bar, 96, 8) : '';
  editor.update(() => {
    $removeCoverPage();
    const blocks: LexicalNode[] = [];
    const meta = (align: ElementFormatType, indent = 0) => [
      para(info.author, 'font-size: 14pt; color: #404040', { align, indent }),
      para(info.date, 'font-size: 12pt; color: #595959', { align, indent }),
    ];
    switch (design) {
      case 'banded': {
        const holder = mark($createParagraphNode());
        holder.append($createImageNode({ src: bandSrc, altText: drawingAltText(band), width, height: 150, maxWidth: 2000, drawing: band }));
        blocks.push(...space(4), holder, para(info.subtitle, `font-size: 18pt; color: ${accent}`, { spaceBefore: 12 }), ...space(10), ...meta('left'));
        break;
      }
      case 'sideline': {
        const holder = mark($createParagraphNode());
        setParagraphFormat(holder, { indentLeft: 18 });
        holder.append($createImageNode({ src: barSrc, altText: '', width: 96, height: 8, drawing: bar }));
        blocks.push(
          ...space(5),
          holder,
          para(info.title, `font-size: 36pt; color: ${accent}`, { bold: true, indent: 18, heading: true }),
          para(info.subtitle, 'font-size: 16pt; color: #595959', { indent: 18 }),
          ...space(10),
          ...meta('left', 18),
        );
        break;
      }
      case 'minimal':
        blocks.push(...space(16), para(info.title, `font-size: 30pt; color: ${accent}`, { heading: true }), para(info.subtitle, 'font-size: 14pt; color: #595959'), ...space(1), ...meta('left'));
        break;
      default:
        blocks.push(
          ...space(8),
          para(info.title, `font-size: 40pt; color: ${accent}`, { bold: true, align: 'center', heading: true }),
          para(info.subtitle, 'font-size: 18pt; color: #595959', { align: 'center' }),
          ...space(12),
          ...meta('center'),
        );
    }
    blocks.push(mark($createPageBreakNode()));
    const root = $getRoot();
    const first = root.getFirstChild();
    if (first) blocks.forEach((b) => first.insertBefore(b));
    else root.append(...blocks, $createParagraphNode());
  });
}
