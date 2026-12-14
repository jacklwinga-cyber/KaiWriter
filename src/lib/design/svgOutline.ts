/**
 * Turns the text in an SVG into shapes (glyph outlines) using the fonts bundled with
 * KaiWriter, so a logo looks identical on every computer, in every app and at the printer.
 */
import { fontRuns, loadFontStack, commandsToPath, type FontStack } from './fonts';

const SVG_NS = 'http://www.w3.org/2000/svg';
type Cmd = { command: string; args: number[] };

function attr(el: Element, name: string): string | null {
  // Inherit presentation attributes from parent groups, as SVG does.
  for (let e: Element | null = el; e; e = e.parentElement) {
    const v = e.getAttribute(name);
    if (v !== null) return v;
    const style = e.getAttribute('style');
    const m = style && new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`).exec(style);
    if (m) return m[1].trim();
  }
  return null;
}
const firstFamily = (v: string | null) => (v ?? 'Arimo').split(',')[0].trim().replace(/^['"]|['"]$/g, '') || 'Arimo';
const num = (v: string | null, d: number) => { const n = parseFloat(v ?? ''); return Number.isFinite(n) ? n : d; };

export interface OutlineResult { svg: string; outlined: number; substitutions: string[] }

/** Replaces every <text> element (without <tspan> children) with an equivalent <path>. */
export async function outlineSvgText(svg: string): Promise<OutlineResult> {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  if (doc.querySelector('parsererror')) return { svg, outlined: 0, substitutions: [] };
  const texts = [...doc.getElementsByTagNameNS(SVG_NS, 'text')];
  const stacks = new Map<string, FontStack>();
  const subs = new Set<string>();
  let outlined = 0;
  for (const t of texts) {
    if (t.getElementsByTagNameNS(SVG_NS, 'tspan').length) continue;
    const text = (t.textContent ?? '').replace(/\s+/g, ' ');
    if (!text.trim()) { t.remove(); continue; }
    const family = firstFamily(attr(t, 'font-family'));
    const weight = (() => { const w = attr(t, 'font-weight'); return w === 'bold' ? 700 : num(w, 400); })();
    const italic = /italic|oblique/.test(attr(t, 'font-style') ?? '');
    const key = `${family}|${weight >= 600 ? 700 : 400}|${italic}`;
    let stack = stacks.get(key);
    if (!stack) { stack = await loadFontStack(family, weight, italic); stacks.set(key, stack); }
    if (stack.substitute) subs.add(`${family} → ${stack.substitute}`);
    const size = num(attr(t, 'font-size'), 16);
    const spacing = num(attr(t, 'letter-spacing'), 0);
    const anchor = attr(t, 'text-anchor') ?? 'start';
    const x = num(t.getAttribute('x'), 0); const y = num(t.getAttribute('y'), 0);
    // Lay out each run with its own font, then shift for the anchor.
    const runs = fontRuns(text, stack);
    const pieces: Array<{ cmds: Cmd[]; x: number; scale: number }> = [];
    let pen = 0;
    const chars = [...text];
    let ci = 0;
    for (const run of runs) {
      const f = stack.fonts[run.font]; const scale = size / f.unitsPerEm;
      const laid = f.layout(run.text);
      laid.glyphs.forEach((g, i) => {
        const pos = laid.positions[i];
        pieces.push({ cmds: (g.path as unknown as { commands: Cmd[] }).commands, x: pen + pos.xOffset * scale, scale });
        pen += pos.xAdvance * scale + (ci < chars.length - 1 ? spacing : 0);
        ci++;
      });
    }
    const shift = anchor === 'middle' ? -pen / 2 : anchor === 'end' ? -pen : 0;
    const d = pieces.map((p) => commandsToPath(p.cmds, x + shift + p.x, y, p.scale)).join('');
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    for (const a of ['fill', 'opacity', 'fill-opacity', 'transform', 'stroke', 'stroke-width', 'class', 'id']) { const v = t.getAttribute(a); if (v !== null) path.setAttribute(a, v); }
    if (!path.hasAttribute('fill') && !attr(t, 'fill')) path.setAttribute('fill', '#000000');
    const label = doc.createElementNS(SVG_NS, 'title'); label.textContent = text.trim();
    path.appendChild(label);
    t.replaceWith(path);
    outlined++;
  }
  return { svg: new XMLSerializer().serializeToString(doc), outlined, substitutions: [...subs] };
}
