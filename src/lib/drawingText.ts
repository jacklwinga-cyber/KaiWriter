/** Text measuring and wrapping for drawings (shapes, charts and SmartArt). */

export const FONT = 'Arial, Helvetica, sans-serif';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export type Measure = (text: string, fontSize: number, bold: boolean) => number;

/** Text width in px: measured with a canvas in the browser, estimated elsewhere. */
export const measureText: Measure = (() => {
  let ctx: CanvasRenderingContext2D | null | undefined;
  return (text: string, fontSize: number, bold: boolean) => {
    if (ctx === undefined) {
      try { ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null; } catch { ctx = null; }
    }
    if (ctx) {
      ctx.font = `${bold ? 'bold ' : ''}${fontSize}px ${FONT}`;
      return ctx.measureText(text).width;
    }
    return text.length * fontSize * (bold ? 0.58 : 0.53);
  };
})();

/** Text broken into lines no wider than `width`. */
export function wrapLines(text: string, width: number, fontSize: number, bold: boolean, measure: Measure = measureText): string[] {
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/(\s+)/)) {
      const next = line + word;
      if (line && word.trim() && measure(next, fontSize, bold) > width) {
        out.push(line.trimEnd());
        line = word;
      } else line = next;
    }
    out.push(line.trimEnd());
  }
  return out;
}

