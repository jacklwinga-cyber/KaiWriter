/** Heights of footnote texts as the page shows them (10 pt, 1.3 line spacing), measured off-screen. */
export const NOTE_FONT_PX = 40 / 3; // 10 pt
export const NOTE_LINE = 1.3;
/** The short line above a page's footnotes, and the space around it. */
export const NOTE_SEPARATOR = 14;

const cache = new Map<string, number>();
let probe: HTMLDivElement | null = null;

export function noteHeight(text: string, width: number, fontFamily: string): number {
  const key = `${width}|${fontFamily}|${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = `position:absolute;left:-10000px;top:0;visibility:hidden;font-size:${NOTE_FONT_PX}px;line-height:${NOTE_LINE};white-space:pre-wrap;overflow-wrap:break-word`;
    document.body.appendChild(probe);
  }
  probe.style.width = `${width}px`;
  probe.style.fontFamily = fontFamily;
  probe.textContent = `00 ${text || ' '}`;
  const h = Math.ceil(probe.getBoundingClientRect().height) + 2;
  if (cache.size > 2000) cache.clear();
  cache.set(key, h);
  return h;
}

/** Ask the note's mark to open its editor. */
export const OPEN_NOTE_EVENT = 'kw-open-note';
