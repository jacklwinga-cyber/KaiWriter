/**
 * Review ▸ Check Accessibility: problems that make a document hard to use
 * with a screen reader or hard to read — pictures without alt text, empty
 * headings, skipped heading levels, tables without a header row and text
 * whose colour has too little contrast with its background.
 */
import { $isHeadingNode, type HeadingNode } from '@lexical/rich-text';
import { $isTableCellNode, $isTableNode, $isTableRowNode, TableCellHeaderStates } from '@lexical/table';
import { $dfs, $findMatchingParent } from '@lexical/utils';
import { $isTextNode, type LexicalNode, type TextNode } from 'lexical';
import { $isImageNode } from '../nodes/ImageNode';

export type IssueRule = 'alt-text' | 'empty-heading' | 'heading-order' | 'table-header' | 'contrast';

export interface AccessibilityIssue {
  id: string;
  rule: IssueRule;
  severity: 'error' | 'warning';
  /** What is wrong, in a few words. */
  title: string;
  /** Where, and how to fix it. */
  detail: string;
  /** The node to go to. */
  key: string;
  /** Heading order: the level that fits. */
  suggestedLevel?: number;
}

export const RULE_LABELS: Record<IssueRule, string> = {
  'alt-text': 'Missing alternative text',
  'empty-heading': 'Empty headings',
  'heading-order': 'Skipped heading levels',
  'table-header': 'Tables without a header row',
  contrast: 'Hard-to-read text contrast',
};

// ── Colour contrast (WCAG 2) ─────────────────────────────────────────────────

type Rgb = [number, number, number];

const NAMED: Record<string, Rgb> = {
  black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255],
  yellow: [255, 255, 0], gray: [128, 128, 128], grey: [128, 128, 128], silver: [192, 192, 192], orange: [255, 165, 0],
};

/** A CSS colour (#rgb, #rrggbb, rgb(), rgba() or a few names); null if unknown or mostly transparent. */
export function parseColor(value: string | null | undefined): Rgb | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  if (NAMED[v]) return NAMED[v];
  let m = /^#([0-9a-f]{3})$/.exec(v);
  if (m) return [0, 1, 2].map((i) => parseInt(m![1][i] + m![1][i], 16)) as Rgb;
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(v);
  if (m) {
    if (m[2] && parseInt(m[2], 16) < 128) return null;
    return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)) as Rgb;
  }
  m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+%?))?\s*\)$/.exec(v);
  if (m) {
    const alpha = m[4] ? (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])) : 1;
    if (alpha < 0.5) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  return null;
}

function luminance([r, g, b]: Rgb): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio, 1–21. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const styleValue = (style: string, prop: string) => new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i').exec(style)?.[1]?.trim() ?? null;

/** Font size in px from a text style (16px when not set). */
function fontSizePx(style: string): number {
  const v = styleValue(style, 'font-size');
  const m = v ? /^([\d.]+)(px|pt)?$/.exec(v) : null;
  if (!m) return 16;
  return m[2] === 'pt' ? parseFloat(m[1]) * (4 / 3) : parseFloat(m[1]);
}

/** Large text (18pt, or 14pt bold) only needs 3:1. */
function minimumRatio(node: TextNode): number {
  const px = fontSizePx(node.getStyle());
  return px >= 24 || (px >= 18.66 && node.hasFormat('bold')) ? 3 : 4.5;
}

// ── The checks ───────────────────────────────────────────────────────────────

function hexOf([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');
}

function snippet(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > 40 ? `${t.slice(0, 40)}…` : t;
}

function blockOf(node: LexicalNode): LexicalNode {
  return $findMatchingParent(node, (n) => !n.isInline() && n.getParent() !== null && !$isTextNode(n)) ?? node;
}

/** Every accessibility problem in the document, in document order. `pageColor` is the page's background. */
export function $checkAccessibility(pageColor?: string): AccessibilityIssue[] {
  const issues: AccessibilityIssue[] = [];
  const page = parseColor(pageColor) ?? [255, 255, 255];
  let lastLevel = 0;
  const contrastSeen = new Set<string>();

  for (const { node } of $dfs()) {
    if ($isImageNode(node)) {
      const json = node.exportJSON();
      if (!json.decorative && !json.altText?.trim()) {
        const what = json.drawing ? (json.drawing.kind === 'chart' ? 'A chart' : json.drawing.kind === 'smartart' ? 'A SmartArt diagram' : 'A shape or text box') : 'A picture';
        issues.push({
          id: `alt-text:${node.getKey()}`, rule: 'alt-text', severity: 'error', key: node.getKey(),
          title: `${what} has no alt text`,
          detail: 'Select it and choose “Alt text and size…” on its toolbar, or mark it as decorative.',
        });
      }
    } else if ($isHeadingNode(node)) {
      const level = Number((node as HeadingNode).getTag().slice(1));
      const text = node.getTextContent();
      if (!text.trim()) {
        issues.push({
          id: `empty-heading:${node.getKey()}`, rule: 'empty-heading', severity: 'error', key: node.getKey(),
          title: `Empty heading (Heading ${level})`,
          detail: 'Screen readers list it as a heading with nothing in it. Type a heading, or change it to Normal text.',
        });
        continue;
      }
      if (lastLevel && level > lastLevel + 1) {
        issues.push({
          id: `heading-order:${node.getKey()}`, rule: 'heading-order', severity: 'warning', key: node.getKey(), suggestedLevel: lastLevel + 1,
          title: `“${snippet(text)}” skips from Heading ${lastLevel} to Heading ${level}`,
          detail: `Use Heading ${lastLevel + 1} here, so the outline has no gaps.`,
        });
      } else if (!lastLevel && level > 1) {
        issues.push({
          id: `heading-order:${node.getKey()}`, rule: 'heading-order', severity: 'warning', key: node.getKey(), suggestedLevel: 1,
          title: `The first heading, “${snippet(text)}”, is Heading ${level}`,
          detail: 'Start the outline with Heading 1.',
        });
      }
      lastLevel = level;
    } else if ($isTableNode(node)) {
      const first = node.getFirstChild();
      const rows = node.getChildrenSize();
      const hasHeader = $isTableRowNode(first) && first.getChildren().some((c) => $isTableCellNode(c) && (c.getHeaderStyles() & TableCellHeaderStates.ROW) !== 0);
      if (!hasHeader && rows > 1) {
        issues.push({
          id: `table-header:${node.getKey()}`, rule: 'table-header', severity: 'warning', key: node.getKey(),
          title: `Table “${snippet(node.getTextContent()) || 'empty'}” has no header row`,
          detail: 'Screen readers use the header row to say which column a cell is in.',
        });
      }
    } else if ($isTextNode(node) && node.getTextContent().trim()) {
      const style = node.getStyle();
      const fg = parseColor(styleValue(style, 'color'));
      if (!fg) continue;
      const cell = $findMatchingParent(node, $isTableCellNode);
      const bg = parseColor(styleValue(style, 'background-color')) ?? parseColor(cell?.getBackgroundColor() ?? null) ?? page;
      const ratio = contrastRatio(fg, bg);
      const needed = minimumRatio(node);
      if (ratio >= needed) continue;
      const block = blockOf(node);
      const seen = `${block.getKey()}|${hexOf(fg)}|${hexOf(bg)}`;
      if (contrastSeen.has(seen)) continue;
      contrastSeen.add(seen);
      issues.push({
        id: `contrast:${node.getKey()}`, rule: 'contrast', severity: 'warning', key: node.getKey(),
        title: `“${snippet(node.getTextContent())}”: contrast ${ratio.toFixed(1)}:1`,
        detail: `${hexOf(fg)} text on ${hexOf(bg)} needs at least ${needed}:1. Choose a darker or lighter font colour.`,
      });
    }
  }
  return issues;
}
