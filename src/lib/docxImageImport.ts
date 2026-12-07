/**
 * Picture size and text wrapping from Word, which mammoth drops.
 *
 * Before mammoth runs, each picture's description (its alt text, which mammoth
 * keeps) gets an invisible marker with the size and layout. After conversion,
 * image nodes take the size and layout from the marker, and lose the marker.
 * Cropping is not supported: a cropped picture shows uncropped.
 */

const W_NS = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const MARK = '⁣';
const MARK_RE = /⁣KW-IMG:([^⁣]*)⁣/;
/** English Metric Units per CSS pixel. */
const EMU_PER_PX = 9525;

const childOf = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).find((c) => c.localName === local) ?? null : null);

/** document.xml with each picture's size and layout in its description; null when it has no pictures. */
export function markImageLayouts(documentXml: string): string | null {
  if (!/<wp:(inline|anchor)\b/.test(documentXml)) return null;
  const doc = new DOMParser().parseFromString(documentXml, 'application/xml');
  let changed = false;
  for (const local of ['inline', 'anchor']) {
    for (const el of Array.from(doc.getElementsByTagNameNS(W_NS, local))) {
      const docPr = childOf(el, 'docPr');
      const extent = childOf(el, 'extent');
      if (!docPr || !extent || !el.getElementsByTagNameNS('*', 'blip').length) continue;
      const width = Math.round(Number(extent.getAttribute('cx')) / EMU_PER_PX) || 0;
      const height = Math.round(Number(extent.getAttribute('cy')) / EMU_PER_PX) || 0;
      let wrap = 'inline';
      let align = 'left';
      let offsetX = 0;
      let offsetY = 0;
      if (local === 'anchor') {
        if (childOf(el, 'wrapSquare') || childOf(el, 'wrapTight') || childOf(el, 'wrapThrough')) wrap = 'square';
        else if (childOf(el, 'wrapTopAndBottom')) wrap = 'topBottom';
        else wrap = el.getAttribute('behindDoc') === '1' ? 'behind' : 'front';
        const posH = childOf(el, 'positionH');
        const hAlign = childOf(posH, 'align')?.textContent?.trim();
        if (hAlign === 'right' || hAlign === 'outside') align = 'right';
        else if (hAlign === 'center') align = 'center';
        offsetX = Math.round(Number(childOf(posH, 'posOffset')?.textContent ?? 0) / EMU_PER_PX) || 0;
        offsetY = Math.round(Number(childOf(childOf(el, 'positionV'), 'posOffset')?.textContent ?? 0) / EMU_PER_PX) || 0;
      }
      const descr = docPr.getAttribute('descr') ?? '';
      docPr.setAttribute('descr', `${descr}${MARK}KW-IMG:${width}|${height}|${wrap}|${align}|${offsetX}|${offsetY}${MARK}`);
      changed = true;
    }
  }
  return changed ? new XMLSerializer().serializeToString(doc) : null;
}

interface JsonNode { type: string; altText?: string; children?: JsonNode[]; [key: string]: unknown }

/** Give image nodes their marked size and layout, and remove the markers. */
export function applyImageMarkers(stateJson: string): string {
  if (!stateJson.includes('KW-IMG')) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };
  const walk = (n: JsonNode) => {
    if (n.type === 'image' && typeof n.altText === 'string') {
      const m = MARK_RE.exec(n.altText);
      if (m) {
        const [w, h, wrap, align, x, y] = m[1].split('|');
        n.altText = n.altText.replace(MARK_RE, '').trim();
        if (Number(w) > 0) n.width = Number(w);
        if (Number(h) > 0) n.height = Number(h);
        const layout = { wrap, align: wrap === 'square' && align === 'center' ? 'left' : align, offsetX: Number(x) || 0, offsetY: Number(y) || 0 };
        n.layout = layout;
        n.alignment = wrap === 'square' ? (layout.align === 'right' ? 'right' : 'left') : wrap === 'topBottom' ? layout.align : 'inline';
      }
    }
    n.children?.forEach(walk);
  };
  walk(state.root);
  return JSON.stringify(state).replace(/⁣KW-IMG:[^⁣]*⁣/g, '');
}
