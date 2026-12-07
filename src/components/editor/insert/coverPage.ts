/**
 * Insert ▸ Cover Page: a designed first page (title, subtitle, author, date)
 * followed by a page break. Its blocks are marked, so inserting another
 * cover page replaces it and Remove Current Cover Page takes it out.
 */
import {
  $createParagraphNode, $createTextNode, $getRoot, $getState, $setState, createState, type LexicalNode,
} from 'lexical';
import { $createPageBreakNode } from '../nodes/PageBreakNode';
import { $createImageNode } from '../nodes/ImageNode';
import { $setBlockStyle } from '../paragraphStyleState';
import { blockStyleState } from '../styles/styleState';
import { defaultShape, drawingAltText, drawingDataUrl, type ShapeDrawing } from '../../../lib/drawings';

export type CoverDesign = 'classic' | 'banded' | 'sideline' | 'minimal';
export interface CoverInfo { title: string; subtitle: string; author: string; date: string }

export const COVER_DESIGNS: Array<{ design: CoverDesign; label: string; hint: string; accent: string }> = [
  { design: 'classic', label: 'Classic', hint: 'Centred title and subtitle, author and date below', accent: '#1F3864' },
  { design: 'banded', label: 'Banded', hint: 'A coloured band with the title in white', accent: '#4472C4' },
  { design: 'sideline', label: 'Sideline', hint: 'Left-aligned, with a coloured bar above the title', accent: '#C55A11' },
  { design: 'minimal', label: 'Minimal', hint: 'Plain title low on the page', accent: '#262626' },
];

/** Marks the blocks that make up the cover page. */
export const coverPageState = createState('kwCover', { parse: (v): boolean => v === true });

const mark = <T extends LexicalNode>(node: T): T => { $setState(node, coverPageState, true); return node; };

function para(text: string, css: string, opts: { bold?: boolean; align?: 'left' | 'center' | 'right'; block?: string; style?: string } = {}) {
  const p = mark($createParagraphNode());
  if (opts.align) p.setFormat(opts.align);
  if (opts.block) $setBlockStyle(p, opts.block);
  if (opts.style) $setState(p, blockStyleState, opts.style);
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

export function $insertCoverPage(design: CoverDesign, info: CoverInfo, textWidth: number): void {
  $removeCoverPage();
  const accent = COVER_DESIGNS.find((d) => d.design === design)?.accent ?? '#1F3864';
  const blocks: LexicalNode[] = [];
  const meta = (align: 'left' | 'center') => [
    para(info.author, 'font-size: 14pt; color: #404040', { align }),
    para(info.date, 'font-size: 12pt; color: #595959', { align }),
  ];
  switch (design) {
    case 'banded': {
      const width = Math.max(200, Math.round(textWidth));
      const band: ShapeDrawing = { ...defaultShape('rect'), fill: accent, stroke: null, text: info.title, textColor: '#FFFFFF', fontSize: 34, bold: true, align: 'left' };
      const holder = mark($createParagraphNode());
      holder.append($createImageNode({ src: drawingDataUrl(band, width, 150), altText: drawingAltText(band), width, height: 150, drawing: band }));
      blocks.push(...space(4), holder, para(info.subtitle, `font-size: 18pt; color: ${accent}`, { block: 'margin-top: 12px' }), ...space(10), ...meta('left'));
      break;
    }
    case 'sideline': {
      const bar: ShapeDrawing = { ...defaultShape('rect'), fill: accent, stroke: null };
      const holder = mark($createParagraphNode());
      $setBlockStyle(holder, 'margin-left: 18px');
      holder.append($createImageNode({ src: drawingDataUrl(bar, 96, 8), altText: '', decorative: true, width: 96, height: 8, drawing: bar }));
      blocks.push(
        ...space(5),
        holder,
        para(info.title, `font-size: 36pt; color: ${accent}`, { bold: true, block: `margin-left: 18px`, style: 'Title' }),
        para(info.subtitle, 'font-size: 16pt; color: #595959', { block: 'margin-left: 18px', style: 'Subtitle' }),
        ...space(10),
        ...meta('left').map((p) => { $setBlockStyle(p, 'margin-left: 18px'); return p; }),
      );
      break;
    }
    case 'minimal':
      blocks.push(...space(16), para(info.title, `font-size: 30pt; color: ${accent}`, { style: 'Title' }), para(info.subtitle, 'font-size: 14pt; color: #595959', { style: 'Subtitle' }), ...space(1), ...meta('left'));
      break;
    default:
      blocks.push(
        ...space(8),
        para(info.title, `font-size: 40pt; color: ${accent}`, { bold: true, align: 'center', style: 'Title' }),
        para(info.subtitle, 'font-size: 18pt; color: #595959', { align: 'center', style: 'Subtitle' }),
        ...space(12),
        ...meta('center'),
      );
  }
  blocks.push(mark($createPageBreakNode()));
  const root = $getRoot();
  const first = root.getFirstChild();
  if (first) blocks.forEach((b) => first.insertBefore(b));
  else { root.append(...blocks, $createParagraphNode()); }
}
