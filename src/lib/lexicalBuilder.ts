/** Helpers to build Lexical serialized editor states for templates. */

type TextNode = {
  detail: number;
  format: number;
  mode: 'normal';
  style: string;
  text: string;
  type: 'text';
  version: 1;
};

type BlockNode = {
  children: (TextNode | BlockNode)[];
  [extra: string]: unknown;
  direction: 'ltr';
  format: string;
  indent: number;
  type: string;
  version: 1;
  tag?: string;
  listType?: 'bullet' | 'number';
  value?: number;
  textFormat?: number;
  textStyle?: string;
};

function text(content: string, format = 0, style = ''): TextNode {
  return {
    detail: 0,
    format,
    mode: 'normal',
    style,
    text: content,
    type: 'text',
    version: 1,
  };
}

function paragraph(...children: TextNode[]): BlockNode {
  return {
    children,
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'paragraph',
    version: 1,
    textFormat: 0,
    textStyle: '',
  };
}

function heading(tag: 'h1' | 'h2' | 'h3', content: string, style = ''): BlockNode {
  return {
    children: [text(content, 0, style)],
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'heading',
    tag,
    version: 1,
  };
}

function bulletItem(content: string): BlockNode {
  return {
    children: [text(content)],
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'listitem',
    version: 1,
    value: 1,
  };
}

function bulletList(...items: string[]): BlockNode {
  return {
    children: items.map(bulletItem),
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'list',
    listType: 'bullet',
    version: 1,
  };
}

export function buildEditorState(...blocks: BlockNode[]): string {
  return JSON.stringify({
    root: {
      children: blocks,
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'root',
      version: 1,
    },
  });
}

// ── Richer blocks for designed templates ────────────────────────────────

/** Text format bits, as Lexical stores them. */
export const FORMAT = { bold: 1, italic: 2, strikethrough: 4, underline: 8, smallCaps: 0 } as const;

interface RunOptions { bold?: boolean; italic?: boolean; underline?: boolean; color?: string; size?: number; font?: string; spacing?: number }
/** A styled run of text. */
function run(content: string, o: RunOptions = {}): TextNode {
  const format = (o.bold ? 1 : 0) | (o.italic ? 2 : 0) | (o.underline ? 8 : 0);
  const style = [o.color && `color: ${o.color}`, o.size && `font-size: ${o.size}px`, o.font && `font-family: ${o.font}`, o.spacing && `letter-spacing: ${o.spacing}px`]
    .filter(Boolean).join('; ');
  return text(content, format, style);
}

type Inline = string | TextNode | TextNode[];
const runs = (content: Inline): TextNode[] => typeof content === 'string' ? [text(content)] : Array.isArray(content) ? content : [content];

/** A paragraph with alignment ('left' | 'center' | 'right' | 'justify'). */
function para(content: Inline, align = ''): BlockNode {
  return { ...paragraph(...runs(content)), format: align };
}

/** Several lines in one paragraph, separated by line breaks (Shift+Enter in Word). */
function lines(rows: Inline[], align = ''): BlockNode {
  const children: (TextNode | BlockNode)[] = [];
  rows.forEach((row, i) => {
    if (i) children.push({ type: 'linebreak', version: 1 } as unknown as TextNode);
    children.push(...runs(row));
  });
  return { ...paragraph(), children, format: align };
}

function numberedList(...items: Inline[]): BlockNode {
  return {
    children: items.map((item, i) => ({ children: runs(item), direction: 'ltr', format: '', indent: 0, type: 'listitem', version: 1, value: i + 1 })),
    direction: 'ltr', format: '', indent: 0, type: 'list', listType: 'number', start: 1, tag: 'ol', version: 1,
  };
}

function richBulletList(...items: Inline[]): BlockNode {
  return {
    children: items.map((item, i) => ({ children: runs(item), direction: 'ltr', format: '', indent: 0, type: 'listitem', version: 1, value: i + 1 })),
    direction: 'ltr', format: '', indent: 0, type: 'list', listType: 'bullet', start: 1, tag: 'ul', version: 1,
  };
}

function rule(): BlockNode {
  return { type: 'horizontalrule', version: 1, children: [], direction: 'ltr', format: '', indent: 0 };
}

const NO_BORDER = { width: 0, color: '#ffffff', style: 'none' } as const;

interface CellSpec { content: Inline | BlockNode[]; align?: string; background?: string; header?: boolean; borderless?: boolean; colSpan?: number }
type Cell = Inline | CellSpec;

interface TableOptions {
  /** A table style from the Table Design gallery. */
  style?: string;
  header?: boolean;
  total?: boolean;
  banded?: boolean;
  /** Column widths in px (an A4 page with normal margins is about 600 px wide). */
  widths?: number[];
  /** Per-column alignment, e.g. ['left', 'right']. */
  align?: string[];
  /** No lines at all (layout tables such as letterheads and signature blocks). */
  borderless?: boolean;
  /** Font size in px for plain-text cells (smaller type for wide tables). */
  size?: number;
}

function isSpec(cell: Cell): cell is CellSpec {
  return typeof cell === 'object' && !Array.isArray(cell) && 'content' in cell;
}

/** A real Word-style table: header row, table style, widths and alignment. */
function table(rows: Cell[][], o: TableOptions = {}): BlockNode {
  return {
    children: rows.map((row, r) => ({
      children: row.map((cell, c) => {
        const spec: CellSpec = isSpec(cell) ? cell : { content: cell };
        const align = spec.align ?? o.align?.[c] ?? '';
        const blocks = Array.isArray(spec.content) && spec.content.length && (spec.content[0] as BlockNode).type !== 'text'
          ? spec.content as BlockNode[]
          : [para(o.size && typeof spec.content === 'string' ? [run(spec.content, { size: o.size, bold: r === 0 && o.header !== false && !o.borderless })] : spec.content as Inline, align)];
        // An empty cell in a table with small type remembers that size, so what is typed into it
        // matches the filled rows (and fits narrow columns such as a date).
        if (o.size && spec.content === '' && blocks.length === 1 && blocks[0].type === 'paragraph') {
          blocks[0] = { ...blocks[0], children: [], textStyle: `font-size: ${o.size}px` };
        }
        const header = spec.header ?? (o.header !== false && r === 0 && !o.borderless);
        const borderless = spec.borderless ?? o.borderless;
        return {
          children: blocks, direction: 'ltr', format: '', indent: 0, type: 'tablecell', version: 1,
          ...(borderless ? { $: { kwCell: { borders: { top: NO_BORDER, right: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER } } } } : {}),
          backgroundColor: spec.background ?? null, colSpan: spec.colSpan ?? 1, headerState: header ? 1 : 0, rowSpan: 1,
        };
      }),
      direction: 'ltr', format: '', indent: 0, type: 'tablerow', version: 1,
    })),
    direction: 'ltr', format: '', indent: 0, type: 'table', version: 1,
    $: { kwTable: {
      style: o.borderless ? 'plain' : (o.style ?? 'grid-light'), headerRow: o.header !== false && !o.borderless, totalRow: !!o.total,
      firstColumn: false, lastColumn: false, bandedRows: o.banded ?? false, bandedColumns: false, repeatHeader: true,
    } },
    ...(o.widths ? { colWidths: o.widths } : {}),
  };
}

export const lexicalBuilder = {
  text,
  paragraph,
  heading,
  bulletList,
  buildEditorState,
  run,
  para,
  lines,
  numberedList,
  richBulletList,
  rule,
  table,
};

export type { BlockNode, TextNode, Cell, CellSpec, TableOptions, Inline };
