/**
 * Equations for PDF: MathJax draws equations on their own line as vector SVG
 * (pdfmake can't show KaTeX's HTML); equations in a line of text are written
 * with Unicode (x², 1/(x + 1)), since pdfmake can't put pictures inside text.
 * Both libraries load only when a document with equations is exported.
 */
import { mathmlToText } from './equations';

export interface PdfEquation { svg: string | null; width: number; height: number; text: string }

/** Points per ex at 12 pt text (MathJax's ex is half an em). */
const PT_PER_EX = 6;

export const equationKey = (latex: string, display: boolean) => `${display ? 'd' : 'i'}:${latex}`;

export async function renderEquationsForPdf(stateJson: unknown): Promise<Record<string, PdfEquation>> {
  const found = new Map<string, { latex: string; display: boolean }>();
  const walk = (n: { type?: string; latex?: unknown; display?: unknown; children?: unknown[] } | undefined) => {
    if (!n) return;
    if (n.type === 'equation' && typeof n.latex === 'string' && n.latex.trim()) found.set(equationKey(n.latex, n.display === true), { latex: n.latex, display: n.display === true });
    (n.children as typeof n[] | undefined)?.forEach(walk);
  };
  walk((stateJson as { root?: never }).root);
  if (!found.size) return {};

  const katex = (await import('katex')).default;
  const out: Record<string, PdfEquation> = {};
  let toSvg: ((latex: string) => string) | null = null;
  if ([...found.values()].some((f) => f.display)) {
    try {
      toSvg = await mathJaxSvg();
    } catch {
      toSvg = null; // equations print as text
    }
  }
  for (const [key, { latex, display }] of found) {
    let text = latex;
    try { text = mathmlToText(katex.renderToString(latex, { output: 'mathml', throwOnError: false, strict: 'ignore', maxExpand: 1000 })) || latex; } catch { /* keep the LaTeX */ }
    let svg: string | null = null;
    let width = 0;
    let height = 0;
    if (display && toSvg) {
      try {
        const raw = toSvg(latex);
        const w = /width="([\d.]+)ex"/.exec(raw);
        const h = /height="([\d.]+)ex"/.exec(raw);
        if (w && h && !raw.includes('data-mjx-error')) {
          width = Number(w[1]) * PT_PER_EX;
          height = Number(h[1]) * PT_PER_EX;
          svg = raw.replace(/currentColor/g, '#000000').replace(/ style="[^"]*"/, '').replace(/width="[\d.]+ex"/, `width="${width}"`).replace(/height="[\d.]+ex"/, `height="${height}"`);
        }
      } catch {
        svg = null;
      }
    }
    out[key] = { svg, width, height, text };
  }
  return out;
}

/** A LaTeX → SVG function from MathJax (TeX with the AMS packages). */
async function mathJaxSvg(): Promise<(latex: string) => string> {
  const [{ mathjax }, { TeX }, { SVG }, { liteAdaptor }, { RegisterHTMLHandler }] = await Promise.all([
    import('mathjax-full/js/mathjax.js'),
    import('mathjax-full/js/input/tex.js'),
    import('mathjax-full/js/output/svg.js'),
    import('mathjax-full/js/adaptors/liteAdaptor.js'),
    import('mathjax-full/js/handlers/html.js'),
    import('mathjax-full/js/input/tex/base/BaseConfiguration.js'),
    import('mathjax-full/js/input/tex/ams/AmsConfiguration.js'),
    import('mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js'),
    import('mathjax-full/js/input/tex/noundefined/NoUndefinedConfiguration.js'),
  ]);
  const adaptor = liteAdaptor();
  RegisterHTMLHandler(adaptor);
  const doc = mathjax.document('', {
    InputJax: new TeX({ packages: ['base', 'ams', 'newcommand', 'noundefined'] }),
    OutputJax: new SVG({ fontCache: 'none' }),
  });
  return (latex: string) => adaptor.innerHTML(doc.convert(latex, { display: true }) as never);
}
