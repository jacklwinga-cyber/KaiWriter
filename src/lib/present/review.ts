/**
 * Checks a presentation before it is shown: placeholders still waiting for real content, text
 * running out of its box or off the slide, objects on top of each other, hard-to-read colours or
 * sizes, too much text, empty picture frames, mixed fonts and figures to check. The checks only
 * report; each problem can be selected, fixed or ignored by the person.
 */
import { isDataBlock } from '../design/dataBlock';
import type { Artboard, DesignNode, TextNode } from '../design/model';
import { overflowingText, PLACEHOLDER } from './layouts';
import { metaOf, type Presentation } from './model';
import { contrastRatio, hexRgb } from './contrast';
export { contrastRatio } from './contrast';

export type ReviewKind = 'placeholder' | 'clipped' | 'off-slide' | 'overlap' | 'contrast' | 'too-much-text' | 'small-text' | 'missing-picture' | 'fonts' | 'figure'
  | 'alt-text' | 'no-title' | 'same-title' | 'reading-order' | 'table-header' | 'quote-figure';
export interface ReviewIssue { slideId: string; slideNumber: number; kind: ReviewKind; nodeIds: string[]; message: string; severity: 'fix' | 'check' }

const LAYOUT_PROMPTS = [...Object.values(PLACEHOLDER), 'SECTION', 'What the number means', '— Name, role', 'Thank you — questions welcome', 'Option A', 'Option B'];
const isText = (n: DesignNode): n is TextNode => n.type === 'text';
const shown = (n: DesignNode) => !n.hidden && (n.opacity ?? 1) > 0.05;

const area = (a: DesignNode, b: DesignNode) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** The fill behind the middle of a text box: the topmost filled shape under it, else the slide. */
function backgroundUnder(a: Artboard, t: TextNode): string {
  const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
  for (let k = a.children.indexOf(t) - 1; k >= 0; k--) {
    const n = a.children[k];
    if (!shown(n) || n.type === 'text' || n.type === 'group') continue;
    if (!(cx >= n.x && cx <= n.x + n.w && cy >= n.y && cy <= n.y + n.h)) continue;
    // A picture behind the text: its colours can't be judged here.
    if (n.type === 'image') return '';
    const fill = (n as { fill?: unknown }).fill;
    if ((n.opacity ?? 1) >= 0.6 && typeof fill === 'string' && hexRgb(fill)) return fill;
  }
  return a.background ?? '#FFFFFF';
}

/** Problems on the slides, in slide order. Hidden slides are checked too (they may be shown later). */
export function reviewPresentation(p: Presentation, options: { maxWords?: number; minFontPt?: number } = {}): ReviewIssue[] {
  const maxWords = options.maxWords ?? 80;
  // Sizes are in points on a slide; other sizes are compared by their shorter side against 540 pt.
  const scale = Math.min(p.size.w, p.size.h) / 540;
  const minSize = (options.minFontPt ?? 12) * scale;
  const out: ReviewIssue[] = [];
  const fonts = new Map<string, string[]>();
  const titles = new Map<string, Array<{ id: string; n: number; node: string }>>();
  p.deck.artboards.forEach((a, i) => {
    const slideNumber = i + 1;
    const add = (kind: ReviewKind, nodeIds: string[], message: string, severity: ReviewIssue['severity'] = 'fix') => out.push({ slideId: a.id, slideNumber, kind, nodeIds, message, severity });
    const meta = metaOf(p, a.id);
    const roles = meta.roles ?? {};
    const texts = a.children.filter((n): n is TextNode => isText(n) && shown(n) && !/-kpm-/.test(n.id));
    // Placeholders: layout prompts and [bracketed] lines.
    for (const t of texts) {
      const v = t.text.trim();
      if (LAYOUT_PROMPTS.includes(v) || /^Step \d$/.test(v)) add('placeholder', [t.id], `An empty ${roles[t.id] ?? 'text'} box still shows its prompt (“${v.slice(0, 40)}”). Type in it or delete it.`);
      else {
        const br = v.match(/\[[^\]\n]{1,80}\]/g);
        if (br) add('placeholder', [t.id], `Placeholder to replace: ${br.slice(0, 3).join(', ')}${br.length > 3 ? ` and ${br.length - 3} more` : ''}.`);
      }
      fonts.set(t.fontFamily, [...(fonts.get(t.fontFamily) ?? []), a.id]);
    }
    for (const g of a.children.filter((n) => isDataBlock(n))) {
      const d = (g as { data: { kind: string; rows?: string[][]; categories?: string[]; items?: Array<{ text: string; note?: string }> } }).data;
      const cells = d.kind === 'table' ? (d.rows ?? []).flat() : d.kind === 'diagram' ? (d.items ?? []).flatMap((i) => [i.text, i.note ?? '']) : d.categories ?? [];
      const br = cells.filter((c) => /\[[^\]]{1,80}\]/.test(c) || (d.kind === 'diagram' && /^(Step|Milestone|Level|Idea|Option|Team) \d+$|^(Lead|Shared|Point)$/.test(c.trim())));
      if (br.length) add('placeholder', [g.id], `The ${d.kind} has ${br.length} placeholder ${br.length === 1 ? 'cell' : 'cells'} to fill in (${br.slice(0, 2).join(', ')}).`);
    }
    // Clipped text and objects off the slide.
    const clipped = new Set(overflowingText(a).map((n) => n.id));
    for (const id of clipped) add('clipped', [id], 'Text runs past the edge of the slide and will be cut off.');
    for (const n of a.children) {
      if (!shown(n) || clipped.has(n.id) || /-kpm-/.test(n.id)) continue;
      const out1 = n.x + n.w < 1 || n.y + n.h < 1 || n.x > a.w - 1 || n.y > a.h - 1;
      const part = !out1 && n.type !== 'image' && (n.x < -2 || n.y < -2 || n.x + n.w > a.w + 2 || n.y + n.h > a.h + 2) && roles[n.id] !== 'picture' && roles[n.id] !== 'accent';
      if (out1) add('off-slide', [n.id], `“${n.name}” is completely off the slide, so it won’t be seen.`);
      else if (part) add('off-slide', [n.id], `“${n.name}” goes past the edge of the slide.`, 'check');
    }
    // Text on text (or on a table or chart).
    const solid = a.children.filter((n) => shown(n) && (isText(n) || isDataBlock(n)) && !/-kpm-/.test(n.id));
    for (let x = 0; x < solid.length; x++) for (let y = x + 1; y < solid.length; y++) {
      const m = solid[x], n = solid[y];
      if (isText(m) && !m.text.trim() || isText(n) && !n.text.trim()) continue;
      const overlap = area(m, n);
      if (overlap > 0.15 * Math.min(m.w * m.h, n.w * n.h)) add('overlap', [m.id, n.id], `“${m.name}” and “${n.name}” overlap.`);
    }
    // Readability: contrast, size and amount of text.
    let total = 0;
    for (const t of texts) {
      if (!t.text.trim()) continue;
      total += words(t.text);
      const bg = backgroundUnder(a, t);
      const ratio = bg ? contrastRatio(t.colour, bg) : null;
      const large = t.fontSize >= 24 * scale || (t.fontSize >= 18.5 * scale && (t.fontWeight ?? 400) >= 700);
      if (ratio !== null && ratio < (large ? 3 : 4.5)) add('contrast', [t.id], `Text in “${t.name}” is hard to read against its background (contrast ${ratio.toFixed(1)} : 1; aim for ${large ? 3 : 4.5} : 1).`);
      if (t.fontSize < minSize && roles[t.id] !== 'footer' && roles[t.id] !== 'number') add('small-text', [t.id], `Text in “${t.name}” is small for a slide (${Math.round(t.fontSize / scale)} pt; 12 pt or more reads well from the back of a room).`, 'check');
      const items = t.list ? t.text.split('\n').filter((l) => l.trim()).length : 0;
      if (items > 7) add('too-much-text', [t.id], `“${t.name}” has ${items} points; six or fewer are easier to follow. Split it over two slides.`, 'check');
    }
    if (total > maxWords) add('too-much-text', texts.map((t) => t.id), `This slide has ${total} words; under ${maxWords} keeps it readable. Move detail to the speaker notes.`, 'check');
    // Empty picture frames.
    for (const n of a.children) if (roles[n.id] === 'picture' && n.type !== 'image' && shown(n)) add('missing-picture', [n.id], 'A picture frame is empty. Add a picture or delete the frame.');
    // Accessibility: descriptions, titles, reading order and table headers.
    for (const n of a.children) {
      if (n.type !== 'image' || !shown(n) || /-kpm-/.test(n.id) || n.decorative || n.alt?.trim()) continue;
      add('alt-text', [n.id], `The picture “${n.name}” has no description for people using a screen reader. Add one, or mark it as decoration.`);
    }
    for (const g of a.children.filter((n) => isDataBlock(n))) {
      const d = (g as { data: { kind: string; header?: boolean } }).data;
      if (d.kind === 'table' && d.header === false) add('table-header', [g.id], 'The table has no header row, so a screen reader can’t say what each column holds. Turn on the header row.', 'check');
    }
    const titleNode = texts.find((t) => roles[t.id] === 'title');
    const title = titleNode?.text.trim() ?? '';
    if (!title || LAYOUT_PROMPTS.includes(title)) {
      if (!meta.hidden && texts.length) add('no-title', titleNode ? [titleNode.id] : [], 'This slide has no title. A title lets screen reader users find the slide, and names it in the slide list and exports.', 'check');
    } else {
      titles.set(title.toLowerCase(), [...(titles.get(title.toLowerCase()) ?? []), { id: a.id, n: slideNumber, node: titleNode!.id }]);
      const first = texts[0];
      if (first && first.id !== titleNode!.id) add('reading-order', [titleNode!.id], `A screen reader reads “${first.text.trim().slice(0, 30)}” before the title. Use “Put the title first” to fix the reading order; the slide looks the same.`, 'check');
    }
    // Exact figures from a quotation: each must still be on the slide, as written.
    if (meta.figures) {
      const shownText = [...texts.map((t) => t.text), ...a.children.filter((n) => isDataBlock(n)).flatMap((g) => (g.data.kind === 'table' ? g.data.rows.flat() : []))].join('\n');
      const missing = [...new Set(meta.figures.values)].filter((v) => !shownText.includes(v));
      if (missing.length) add('quote-figure', [], `${missing.slice(0, 3).map((v) => `“${v}”`).join(', ')}${missing.length > 3 ? ` and ${missing.length - 3} more` : ''} from ${meta.figures.source || 'the quotation'} ${missing.length === 1 ? 'is' : 'are'} no longer on this slide. Approved amounts should match the quotation exactly: put ${missing.length === 1 ? 'it' : 'them'} back, or change the quotation in KaiInvoice and bring it in again.`);
    }
    // Figures that came from an AI reply.
    for (const f of meta.check ?? []) {
      const where = texts.filter((t) => t.text.includes(f)).map((t) => t.id);
      if (where.length) add('figure', where, `Check “${f}”: it came from the AI assistant and was not in what you gave it.`, 'check');
    }
  });
  for (const [, list] of titles) {
    if (list.length < 2) continue;
    for (const s of list) out.push({ slideId: s.id, slideNumber: s.n, kind: 'same-title', nodeIds: [s.node], severity: 'check',
      message: `Slides ${list.map((x) => x.n).join(', ')} have the same title. Different titles help people tell them apart (add “(continued)” or a number).` });
  }
  out.sort((x, y) => x.slideNumber - y.slideNumber);
  if (fonts.size > 3) {
    const [first] = p.deck.artboards;
    out.push({ slideId: first?.id ?? '', slideNumber: 1, kind: 'fonts', nodeIds: [], message: `The slides use ${fonts.size} fonts (${[...fonts.keys()].slice(0, 5).join(', ')}). Two or three look more consistent; a theme sets them.`, severity: 'check' });
  }
  return out;
}

export const REVIEW_LABEL: Record<ReviewKind, string> = {
  placeholder: 'Placeholder', clipped: 'Cut-off text', 'off-slide': 'Off the slide', overlap: 'Overlap', contrast: 'Contrast',
  'too-much-text': 'Too much text', 'small-text': 'Small text', 'missing-picture': 'Empty picture', fonts: 'Fonts', figure: 'Check figure',
  'alt-text': 'Picture description', 'no-title': 'No title', 'same-title': 'Same title', 'reading-order': 'Reading order', 'table-header': 'Table header', 'quote-figure': 'Quotation figure',
};
