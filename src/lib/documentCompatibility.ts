/**
 * Compatibility checker, like Word's: for each format KaiWriter can save to, what in this
 * document that format keeps differently or leaves out. Each line describes what the exporter
 * actually does (see documentCompatibility.test.ts), and only features the document uses are listed.
 */
interface N { type: string; children?: N[]; text?: string; format?: unknown; style?: unknown; $?: Record<string, unknown>; [key: string]: unknown }

/** Opens File ▸ Check before sending from anywhere, such as Tell Me. */
export const CHECK_DOCUMENT_EVENT = 'kaiwriter-check-document';

export interface FormatReport { format: string; notes: string[] }

interface Features {
  comments: number; tracked: boolean; images: number; equations: number; notes: number; tables: number;
  merged: boolean; shaded: boolean; underline: boolean; subSup: boolean; colour: boolean; fonts: boolean;
  aligned: boolean; breaks: boolean; links: number; formatted: boolean;
}

function features(json: unknown): Features {
  const f: Features = { comments: 0, tracked: false, images: 0, equations: 0, notes: 0, tables: 0, merged: false, shaded: false, underline: false, subSup: false, colour: false, fonts: false, aligned: false, breaks: false, links: 0, formatted: false };
  const commentIds = new Set<string>();
  const walk = (n: N) => {
    switch (n.type) {
      case 'mark': for (const id of (n.ids as string[] | undefined) ?? []) commentIds.add(id); break;
      case 'image': f.images++; break;
      case 'equation': f.equations++; break;
      case 'note': f.notes++; break;
      case 'table': f.tables++; break;
      case 'tablecell':
        if (Number(n.colSpan) > 1 || Number(n.rowSpan) > 1) f.merged = true;
        if (n.backgroundColor || n.$?.kwCell) f.shaded = true;
        break;
      case 'link': case 'autolink': f.links++; break;
      case 'pagebreak': case 'sectionbreak': f.breaks = true; break;
      case 'tracked-insert': case 'tracked-delete': case 'tracked-format': case 'para-mark': f.tracked = true; break;
    }
    if (n.$?.wordRevision) f.tracked = true;
    if (n.type === 'text') {
      const format = Number(n.format) || 0, style = String(n.style ?? '');
      if (format & 8) f.underline = true;
      if (format & (32 | 64)) f.subSup = true;
      if (format) f.formatted = true;
      if (/(?:^|;)\s*(?:color|background(?:-color)?)\s*:/.test(style)) f.colour = true;
      if (/font-(?:family|size)\s*:/.test(style)) f.fonts = true;
      if (style.trim()) f.formatted = true;
    } else if (typeof n.format === 'string' && /^(center|right|justify|end)$/.test(n.format)) f.aligned = true;
    if (n.type === 'heading' || n.type === 'list' || n.type === 'quote' || n.type === 'table') f.formatted = true;
    for (const c of n.children ?? []) walk(c);
  };
  const root = (json as { root?: N })?.root;
  if (root) walk(root);
  f.comments = commentIds.size;
  return f;
}

/** Layout settings the page has (from the document's page layout). */
export interface LayoutInUse { header?: boolean; footer?: boolean; pageNumbers?: boolean; watermark?: boolean; pageColour?: boolean; columns?: boolean }

export function layoutInUse(layout: Record<string, unknown> | null | undefined): LayoutInUse {
  const l = layout ?? {};
  const text = (v: unknown) => typeof v === 'string' && v.trim() !== '';
  return {
    header: text(l.headerText) || text(l.headerLeft) || text(l.headerRight),
    footer: text(l.footerText) || text(l.footerLeft) || text(l.footerRight),
    pageNumbers: l.showPageNumbers === true,
    watermark: text(l.watermark) || text((l.watermark as { text?: string } | undefined)?.text),
    pageColour: text(l.pageColor) && String(l.pageColor).toLowerCase() !== '#ffffff',
    columns: Number(l.columns) > 1,
  };
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function compatibilityReport(json: unknown, layout: LayoutInUse = {}): FormatReport[] {
  const f = features(json);
  const pageParts = [layout.header && 'headers', layout.footer && 'footers', layout.pageNumbers && 'page numbers', layout.watermark && 'the watermark', layout.pageColour && 'the page colour', layout.columns && 'columns'].filter(Boolean) as string[];
  const pageList = ['Page size', 'margins', ...pageParts];
  const pages = `${pageList.slice(0, -1).join(', ')} and ${pageList[pageList.length - 1]} are left out: this format has no pages.`;
  const common: string[] = [];
  if (f.comments) common.push(`${plural(f.comments, 'comment')} ${f.comments === 1 ? 'is' : 'are'} left out.`);
  if (f.tracked) common.push('Tracked changes are saved as if accepted: deleted text is left out and inserted text kept.');
  if (f.equations) common.push(`${plural(f.equations, 'equation')} ${f.equations === 1 ? 'is' : 'are'} written as LaTeX code, not drawn.`);

  const web: string[] = [pages, ...common];
  if (f.breaks) web.push('Page and section breaks only take effect when the page is printed.');

  const md: string[] = [pages, ...common];
  const lostText = [f.underline && 'underline', f.subSup && 'subscript and superscript', f.colour && 'colours and highlights', f.fonts && 'fonts and font sizes'].filter(Boolean) as string[];
  if (lostText.length) md.push(`Text formatting is left out: ${lostText.join(', ')}. Bold, italic and strikethrough are kept.`);
  if (f.aligned) md.push('Centred, right and justified alignment is left out.');
  if (f.merged) md.push('Merged table cells are split into separate cells.');
  if (f.shaded) md.push('Table shading and borders are left out.');
  if (f.breaks) md.push('Page and section breaks are left out.');
  if (f.notes) md.push(`${plural(f.notes, 'footnote')} become${f.notes === 1 ? 's' : ''} Markdown footnotes ([^1]), which some Markdown readers do not show.`);

  const txt: string[] = [];
  if (f.formatted || f.aligned || f.colour || f.fonts) txt.push('All formatting is left out: headings, bold, lists, colours and alignment become plain text.');
  if (f.images) txt.push(`${plural(f.images, 'picture')} ${f.images === 1 ? 'is' : 'are'} left out.`);
  if (f.tables) txt.push(`${plural(f.tables, 'table')} become${f.tables === 1 ? 's' : ''} lines of text with tabs between the cells.`);
  if (f.links) txt.push(`${plural(f.links, 'link')} keep${f.links === 1 ? 's' : ''} only ${f.links === 1 ? 'its' : 'their'} text, not the web address.`);
  if (f.notes) txt.push(`${plural(f.notes, 'footnote')} become${f.notes === 1 ? 's' : ''} [1] markers, with the note text at the end.`);
  txt.push(...common);
  if (pageParts.length || f.breaks) txt.push(pages);

  return [
    { format: 'Word document (.docx)', notes: [] },
    { format: 'Web page (.html)', notes: web },
    { format: 'Markdown (.md)', notes: md },
    { format: 'Plain text (.txt)', notes: txt },
  ];
}
