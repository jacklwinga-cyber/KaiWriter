/**
 * Word lists that come from a paragraph style. Word's "List Bullet", "List Number" and many
 * house styles carry their numbering in styles.xml, not on each paragraph. The converter only
 * sees numbering on the paragraph, so such lists used to open as plain paragraphs. This copies
 * the style's numbering (following "based on" styles) onto each paragraph that has none.
 */
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const kid = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).find((c) => c.localName === local) ?? null : null);
const val = (el: Element | null | undefined) => el?.getAttributeNS(W_NS, 'val') ?? el?.getAttribute('w:val') ?? null;

interface StyleNum { numId: string | null; ilvl: string | null; basedOn: string | null }

/** Each paragraph style's own numbering, and the style it is based on. */
function styleNumbering(stylesXml: string): Map<string, StyleNum> {
  const doc = new DOMParser().parseFromString(stylesXml, 'application/xml');
  const out = new Map<string, StyleNum>();
  for (const s of Array.from(doc.getElementsByTagNameNS(W_NS, 'style'))) {
    if ((s.getAttributeNS(W_NS, 'type') ?? s.getAttribute('w:type')) !== 'paragraph') continue;
    const id = s.getAttributeNS(W_NS, 'styleId') ?? s.getAttribute('w:styleId');
    if (!id) continue;
    const numPr = kid(kid(s, 'pPr'), 'numPr');
    out.set(id, { numId: val(kid(numPr, 'numId')), ilvl: val(kid(numPr, 'ilvl')), basedOn: val(kid(s, 'basedOn')) });
  }
  return out;
}

/** The numbering a style gives, after its "based on" chain; null when none (or numId 0). */
function resolve(styles: Map<string, StyleNum>, id: string): { numId: string; ilvl: string } | null {
  let numId: string | null = null; let ilvl: string | null = null;
  const seen = new Set<string>();
  for (let cur: string | null = id; cur && !seen.has(cur) && seen.size < 20; cur = styles.get(cur)?.basedOn ?? null) {
    seen.add(cur);
    const s = styles.get(cur);
    if (!s) break;
    if (numId === null && s.numId !== null) numId = s.numId;
    if (ilvl === null && s.ilvl !== null) ilvl = s.ilvl;
  }
  return numId && numId !== '0' ? { numId, ilvl: ilvl ?? '0' } : null;
}

/** document.xml with style numbering written onto its paragraphs; null when nothing changes. */
export function applyStyleNumbering(documentXml: string, stylesXml: string | undefined): string | null {
  if (!stylesXml || !/<w:numPr\b/.test(stylesXml)) return null;
  const styles = styleNumbering(stylesXml);
  const numbered = new Map<string, { numId: string; ilvl: string }>();
  for (const id of styles.keys()) { const r = resolve(styles, id); if (r) numbered.set(id, r); }
  if (!numbered.size) return null;
  const doc = new DOMParser().parseFromString(documentXml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  let changed = false;
  for (const p of Array.from(doc.getElementsByTagNameNS(W_NS, 'p'))) {
    const pPr = kid(p, 'pPr');
    const style = val(kid(pPr, 'pStyle'));
    const num = style ? numbered.get(style) : undefined;
    if (!pPr || !num || kid(pPr, 'numPr')) continue;
    const numPr = doc.createElementNS(W_NS, 'w:numPr');
    const ilvl = doc.createElementNS(W_NS, 'w:ilvl'); ilvl.setAttributeNS(W_NS, 'w:val', num.ilvl);
    const numId = doc.createElementNS(W_NS, 'w:numId'); numId.setAttributeNS(W_NS, 'w:val', num.numId);
    numPr.append(ilvl, numId);
    // numPr follows pStyle, keepNext, keepLines, pageBreakBefore, framePr and widowControl in Word's schema order.
    const after = ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl'];
    let anchor: Element | null = null;
    for (const c of Array.from(pPr.children)) if (after.includes(c.localName)) anchor = c;
    if (anchor) anchor.after(numPr); else pPr.prepend(numPr);
    changed = true;
  }
  return changed ? new XMLSerializer().serializeToString(doc) : null;
}
