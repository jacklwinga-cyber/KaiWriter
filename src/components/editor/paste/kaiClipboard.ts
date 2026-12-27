/**
 * KaiWriter's own copy of what was copied, carried inside the copied HTML.
 *
 * Ctrl+V gets Lexical's exact copy straight from the clipboard. The ribbon
 * and right-click Paste read the clipboard through the browser, which only
 * hands over HTML and plain text, so a table came back with default grey
 * headings, black lines and the wrong column widths. Copying now also puts
 * the exact copy in the HTML (as an attribute, which the browser keeps), and
 * pasting with Keep Source Formatting uses it.
 */
const ATTR = 'data-kw-clip';
/** Large pastes (many pictures) are left as plain HTML. */
const MAX = 3_000_000;

export function embedClip(html: string, lexicalJson: string): string {
  if (!html || !lexicalJson || lexicalJson.length > MAX) return html;
  return `<span ${ATTR}="${encodeURIComponent(lexicalJson)}"></span>${html}`;
}

/** The exact copy carried in pasted HTML, if it came from KaiWriter. */
export function extractClip(html: string): string | null {
  if (!html || !html.includes(ATTR)) return null;
  const match = new RegExp(`${ATTR}="([^"]*)"`).exec(html);
  if (!match) return null;
  try {
    const json = decodeURIComponent(match[1]);
    const parsed = JSON.parse(json) as { nodes?: unknown };
    return Array.isArray(parsed.nodes) ? json : null;
  } catch {
    return null;
  }
}

/** The HTML without the carried copy (for Merge Formatting and other apps). */
export function stripClip(html: string): string {
  return html.replace(new RegExp(`<span ${ATTR}="[^"]*"></span>`, 'g'), '').replace(new RegExp(`\\s${ATTR}="[^"]*"`, 'g'), '');
}
