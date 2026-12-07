/**
 * Word character formatting mammoth drops: font, size, colour, highlight and
 * shading, small caps, all caps and character spacing.
 *
 * Before mammoth runs, each run with such formatting gets invisible markers
 * around its text holding the format as CSS. After the editor state is built,
 * the text between the markers takes that CSS as its style.
 */

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const MARK = '⁣';
const START = `${MARK}KW-RUN:`;
const END = `${MARK}KW-RUNEND${MARK}`;
const SPLIT_RE = /⁣KW-RUN:([^⁣]*)⁣|⁣KW-RUNEND⁣/g;

const attr = (el: Element | null | undefined, name: string) => el?.getAttributeNS(W_NS, name) ?? el?.getAttribute(`w:${name}`) ?? null;
const childOf = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).find((c) => c.localName === local) ?? null : null);
const on = (el: Element | null) => !!el && !['0', 'false', 'off'].includes(attr(el, 'val') ?? '');

/** Word's highlight colours. */
const HIGHLIGHTS: Record<string, string> = {
  yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000',
  darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000',
  darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000000', white: '#ffffff',
};

const hex = (v: string | null) => (v && /^[0-9a-f]{6}$/i.test(v) ? `#${v.toLowerCase()}` : null);

/** A run's direct character formatting as KaiWriter text CSS; '' when it has none mammoth drops. */
export function runCssFromRPr(rPr: Element | null): string {
  if (!rPr) return '';
  const css: string[] = [];
  const fonts = childOf(rPr, 'rFonts');
  const font = attr(fonts, 'ascii') ?? attr(fonts, 'hAnsi');
  if (font) css.push(`font-family: ${/[\s,]/.test(font) ? `"${font}"` : font}`);
  const sz = Number(attr(childOf(rPr, 'sz'), 'val'));
  if (Number.isFinite(sz) && sz > 0) css.push(`font-size: ${sz / 2}pt`);
  const color = hex(attr(childOf(rPr, 'color'), 'val'));
  if (color) css.push(`color: ${color}`);
  const highlight = HIGHLIGHTS[attr(childOf(rPr, 'highlight'), 'val') ?? ''];
  const shading = hex(attr(childOf(rPr, 'shd'), 'fill'));
  if (highlight ?? shading) css.push(`background-color: ${highlight ?? shading}`);
  if (on(childOf(rPr, 'smallCaps'))) css.push('font-variant: small-caps');
  if (on(childOf(rPr, 'caps'))) css.push('text-transform: uppercase');
  const spacing = Number(attr(childOf(rPr, 'spacing'), 'val'));
  if (Number.isFinite(spacing) && spacing !== 0) css.push(`letter-spacing: ${spacing / 20}pt`);
  return css.join('; ');
}

/** document.xml with markers around formatted runs' text; null when no run needed them. */
export function markRunFormats(documentXml: string): string | null {
  if (!/<w:(rFonts|sz|color|highlight|shd|smallCaps|caps|spacing)\b/.test(documentXml)) return null;
  const doc = new DOMParser().parseFromString(documentXml, 'application/xml');
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!body) return null;
  let changed = false;
  for (const r of Array.from(body.getElementsByTagNameNS(W_NS, 'r'))) {
    const css = runCssFromRPr(childOf(r, 'rPr'));
    if (!css) continue;
    const texts = Array.from(r.children).filter((c) => c.localName === 't');
    if (!texts.length) continue;
    const first = texts[0];
    const last = texts[texts.length - 1];
    first.textContent = `${START}${css}${MARK}${first.textContent ?? ''}`;
    last.textContent = `${last.textContent ?? ''}${END}`;
    for (const t of [first, last]) t.setAttribute('xml:space', 'preserve');
    changed = true;
  }
  return changed ? new XMLSerializer().serializeToString(doc) : null;
}

interface JsonNode { type: string; text?: string; style?: string; children?: JsonNode[]; [key: string]: unknown }

/** Give the text between run markers its formatting, and remove the markers. */
export function applyRunMarkers(stateJson: string): string {
  if (!stateJson.includes('KW-RUN')) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };
  let current = '';
  const merge = (style: string | undefined, extra: string) => {
    if (!extra) return style ?? '';
    // The run's own formatting wins over what the importer gave the text.
    const props = new Set(extra.split(';').map((d) => d.split(':')[0].trim()));
    const kept = (style ?? '').split(';').map((d) => d.trim()).filter((d) => d && !props.has(d.split(':')[0].trim()));
    return [...kept, extra].join('; ');
  };
  const walk = (children: JsonNode[]): JsonNode[] => {
    const out: JsonNode[] = [];
    for (const child of children) {
      if (child.type === 'text' && child.text?.includes(MARK + 'KW-RUN')) {
        let last = 0;
        const text = child.text;
        const piece = (end: number) => {
          if (end > last) out.push({ ...child, text: text.slice(last, end), style: merge(child.style, current) });
        };
        for (const m of text.matchAll(SPLIT_RE)) {
          piece(m.index!);
          current = m[1] ?? '';
          last = m.index! + m[0].length;
        }
        piece(text.length);
      } else if (child.type === 'text' && current) {
        out.push({ ...child, style: merge(child.style, current) });
      } else {
        if (child.children) child.children = walk(child.children);
        out.push(child);
      }
    }
    return out;
  };
  state.root.children = walk(state.root.children ?? []);
  return JSON.stringify(state).replace(/⁣KW-RUN(?::[^⁣]*)?(?:END)?⁣/g, '');
}
