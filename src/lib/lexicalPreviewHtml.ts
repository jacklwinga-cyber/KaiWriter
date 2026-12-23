interface SerializedNode {
  type: string;
  children?: SerializedNode[];
  text?: string;
  format?: number;
  tag?: string;
  listType?: 'bullet' | 'number';
  style?: string;
  backgroundColor?: string | null;
  headerState?: number;
  colSpan?: number;
  colWidths?: number[];
  $?: { kwTable?: { style?: string }; kwCell?: { borders?: Record<string, { style?: string }> } };
}

const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/i;
/** Fonts a preview may show, by a name found in the run's font list. */
const PREVIEW_FONTS: [string, string][] = [['Times New Roman', "'Times New Roman', Tinos, serif"], ['Georgia', 'Georgia, serif'], ['Courier New', "'Courier New', Cousine, monospace"]];
const ALIGN = new Set(['left', 'center', 'right', 'justify']);

/**
 * The few text styles a preview shows: colour, size (relative to 16 px body text) and weight.
 * Values are matched against strict patterns, so nothing else (e.g. url()) can reach the HTML.
 */
function safeTextStyle(style = ''): string {
  const out: string[] = [];
  for (const part of style.split(';')) {
    const [key, ...rest] = part.split(':');
    const prop = key?.trim().toLowerCase();
    const value = rest.join(':').trim();
    if (prop === 'color' && SAFE_COLOR.test(value)) out.push(`color:${value}`);
    const px = prop === 'font-size' ? /^(\d{1,3}(?:\.\d+)?)px$/.exec(value) : null;
    if (px) out.push(`font-size:${(Number(px[1]) / 16).toFixed(3)}em`);
    const font = prop === 'font-family' ? PREVIEW_FONTS.find(([match]) => value.includes(match)) : undefined;
    if (font) out.push(`font-family:${font[1]}`);
    if (prop === 'letter-spacing' && /^\d{1,2}px$/.test(value)) out.push('letter-spacing:0.08em');
  }
  return out.join(';');
}

function alignAttr(format?: unknown): string {
  return typeof format === 'string' && ALIGN.has(format) ? ` style="text-align:${format}"` : '';
}

const FORMAT_BOLD = 1;
const FORMAT_ITALIC = 2;
const FORMAT_UNDERLINE = 8;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapFormattedText(content: string, format = 0): string {
  let html = escapeHtml(content);
  if (format & FORMAT_BOLD) html = `<strong>${html}</strong>`;
  if (format & FORMAT_ITALIC) html = `<em>${html}</em>`;
  if (format & FORMAT_UNDERLINE) html = `<u>${html}</u>`;
  return html;
}

function inlineChildren(nodes: SerializedNode[] = []): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        const html = wrapFormattedText(node.text ?? '', node.format);
        const css = safeTextStyle(node.style);
        return css ? `<span style="${css}">${html}</span>` : html;
      }
      if (node.type === 'linebreak') return '<br />';
      if (node.children?.length) return inlineChildren(node.children);
      return '';
    })
    .join('');
}

function blockToHtml(node: SerializedNode): string {
  const inner = inlineChildren(node.children);

  switch (node.type) {
    case 'heading':
      return `<${/^h[1-6]$/.test(node.tag??'')?node.tag:'h2'}>${inner || '&nbsp;'}</${/^h[1-6]$/.test(node.tag??'')?node.tag:'h2'}>`;
    case 'paragraph':
      return `<p${alignAttr((node as { format?: unknown }).format)}>${inner || '&nbsp;'}</p>`;
    case 'horizontalrule':
      return '<hr />';
    case 'table': {
      const plain = node.$?.kwTable?.style === 'plain';
      const widths = node.colWidths ?? [];
      const total = widths.reduce((a, n) => a + n, 0);
      const cols = total ? `<colgroup>${widths.map((w) => `<col style="width:${((w / total) * 100).toFixed(2)}%" />`).join('')}</colgroup>` : '';
      const rows = (node.children ?? []).map((row) => `<tr>${(row.children ?? []).map((cell) => {
        const tag = cell.headerState ? 'th' : 'td';
        const bg = cell.backgroundColor && SAFE_COLOR.test(cell.backgroundColor) ? `background:${cell.backgroundColor};` : '';
        const span = cell.colSpan && cell.colSpan > 1 ? ` colspan="${Math.min(cell.colSpan, 20)}"` : '';
        return `<${tag}${span}${bg ? ` style="${bg}"` : ''}>${(cell.children ?? []).map(blockToHtml).join('')}</${tag}>`;
      }).join('')}</tr>`).join('');
      return `<table class="${plain ? 'kw-plain' : 'kw-grid'}">${cols}${rows}</table>`;
    }
    case 'listitem':
      return `<li>${inner || '&nbsp;'}</li>`;
    case 'list': {
      const tag = node.listType === 'number' ? 'ol' : 'ul';
      const items = (node.children ?? []).map(blockToHtml).join('');
      return `<${tag}>${items}</${tag}>`;
    }
    default:
      if (node.children?.length) return node.children.map(blockToHtml).join('');
      return '';
  }
}

export interface LexicalPreviewOptions {
  /** Limit blocks for gallery thumbnails (performance). */
  maxBlocks?: number;
}

/**
 * Renders Lexical editor JSON as HTML for template gallery previews.
 */
export function lexicalToPreviewHtml(
  editorStateJson: string | unknown,
  options: LexicalPreviewOptions = {},
): string {
  const root = (typeof editorStateJson === 'string'
    ? JSON.parse(editorStateJson)
    : editorStateJson) as { root?: SerializedNode };

  const children = root.root?.children ?? [];
  const maxBlocks = options.maxBlocks ?? children.length;
  const slice = maxBlocks > 0 ? children.slice(0, maxBlocks) : children;

  return slice.map(blockToHtml).join('');
}
