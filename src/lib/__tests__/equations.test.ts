import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { mathmlToOmml, mathmlToText, ommlToLatex } from '../equations';

const mathml = (latex: string) => katex.renderToString(latex, { output: 'mathml', throwOnError: false });
const roundTrip = (latex: string) => ommlToLatex(mathmlToOmml(mathml(latex)));

describe('equations', () => {
  it('writes Word equation XML from LaTeX', () => {
    const omml = mathmlToOmml(mathml('x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}'), true);
    expect(omml.startsWith('<m:oMathPara><m:oMath>')).toBe(true);
    expect(omml).toContain('<m:f><m:num>');
    expect(omml).toContain('<m:rad><m:radPr><m:degHide m:val="1"/>');
    expect(omml).toContain('<m:sSup><m:e>');
    expect(mathmlToOmml(mathml('\\sum_{i=1}^{n} i'))).toMatch(/<m:nary><m:naryPr><m:chr m:val="∑"\/><m:limLoc m:val="(subSup|undOvr)"\/><\/m:naryPr><m:sub>.*<\/m:sub><m:sup>.*<\/m:sup><m:e>.*i.*<\/m:e><\/m:nary>/);
    expect(mathmlToOmml(mathml('\\left( a \\right)'))).toContain('<m:d><m:dPr><m:begChr m:val="("/><m:endChr m:val=")"/>');
    expect(mathmlToOmml(mathml('\\hat{x}'))).toContain('<m:acc>');
    expect(mathmlToOmml(mathml('\\sin x'))).toContain('<m:sty m:val="p"/>');
    expect(mathmlToOmml(mathml('a < b & c'))).not.toMatch(/[^&]<\s*b/);
  });

  it('reads Word equations back as LaTeX that renders the same', () => {
    const cases = [
      'x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}',
      'a^2 + b^2 = c^2',
      '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}',
      '\\int_0^\\infty e^{-x} dx = 1',
      '\\left( \\frac{a}{b} \\right)',
      '\\sqrt[3]{x}',
      '\\hat{x} + \\vec{v}',
      '\\alpha \\le \\beta',
      '\\begin{matrix} a & b \\\\ c & d \\end{matrix}',
    ];
    for (const latex of cases) {
      const back = roundTrip(latex);
      expect(back, latex).not.toBe('');
      // The LaTeX read back must render to the same MathML text content as the original.
      const strip = (m: string) => m.replace(/<annotation[\s\S]*?<\/annotation>/, '').replace(/<[^>]+>/g, '').replace(/\s+/g, '');
      expect(strip(mathml(back)), `${latex} → ${back}`).toBe(strip(mathml(latex)));
    }
  });

  it('reads Word’s own functions and limits', () => {
    const omml = '<m:oMath><m:func><m:fName><m:limLow><m:e><m:r><m:rPr><m:sty m:val="p"/></m:rPr><m:t>lim</m:t></m:r></m:e><m:lim><m:r><m:t>x→0</m:t></m:r></m:lim></m:limLow></m:fName><m:e><m:r><m:t>f</m:t></m:r></m:e></m:func></m:oMath>';
    expect(ommlToLatex(omml)).toBe('\\lim_{x\\to 0}f');
  });

  it('writes an equation on one line for PDF text', () => {
    expect(mathmlToText(mathml('a^2+b^2=c^2'))).toBe('a² + b² = c²');
    expect(mathmlToText(mathml('\\frac{1}{x+1}'))).toBe('1/(x + 1)');
    expect(mathmlToText(mathml('\\sqrt{2}'))).toBe('√2');
  });
});

describe('equations in Word files', () => {
  it('exports Word equations and reads them back', async () => {
    const JSZip = (await import('jszip')).default;
    const { lexicalToDocxBlob } = await import('../exportDocx');
    const { importDocumentFile } = await import('../importDocument');
    const t = (text: string) => ({ type: 'text', text, format: 0, style: '', mode: 'normal', detail: 0, version: 1 });
    const doc = {
      root: {
        type: 'root', version: 1, format: '', indent: 0, direction: null,
        children: [
          { type: 'paragraph', version: 1, format: 'center', indent: 0, direction: null, children: [{ type: 'equation', version: 1, latex: 'x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}', display: true }] },
          { type: 'paragraph', version: 1, format: '', indent: 0, direction: null, children: [t('Energy '), { type: 'equation', version: 1, latex: 'E = mc^2', display: false }, t(' holds.')] },
        ],
      },
    };
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Eq'));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toMatch(/xmlns:m="http:\/\/schemas.openxmlformats.org\/officeDocument\/2006\/math"/);
    expect(xml).toContain('<m:oMathPara><m:oMath>');
    expect(xml).toMatch(/Energy <\/w:t><\/w:r><m:oMath>/);
    expect(xml).not.toContain('KWMATH');
    const bytes = await zip.generateAsync({ type: 'arraybuffer' });
    const { content } = await importDocumentFile(new File([bytes], 'eq.docx'));
    const state = JSON.parse(content) as { root: { children: Array<{ children: Array<Record<string, unknown>> }> } };
    const eqs = state.root.children.flatMap((p) => p.children.filter((c) => c.type === 'equation'));
    expect(eqs.map((e) => e.display)).toEqual([true, false]);
    const strip = (m: string) => m.replace(/<annotation[\s\S]*?<\/annotation>/, '').replace(/<[^>]+>/g, '').replace(/\s+/g, '');
    expect(strip(mathml(eqs[0].latex as string))).toBe(strip(mathml('x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}')));
    expect(eqs[1].latex).toBe('E=mc^{2}');
    expect(JSON.stringify(state)).toContain('holds.');
  });
});

describe('equations in PDF', () => {
  it('draws equations on their own line as vector pictures and writes inline ones as text', async () => {
    const { renderEquationsForPdf, equationKey } = await import('../equationRender');
    const { lexicalToPdfDefinition } = await import('../pdfDocument');
    const t = (text: string) => ({ type: 'text', text, format: 0 });
    const state = { root: { type: 'root', children: [
      { type: 'paragraph', format: 'center', children: [{ type: 'equation', latex: 'x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}', display: true }] },
      { type: 'paragraph', children: [t('So '), { type: 'equation', latex: 'a^2+b^2=c^2', display: false }, t('.')] },
    ] } };
    const equations = await renderEquationsForPdf(state);
    const shown = equations[equationKey('x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}', true)];
    expect(shown.svg).toMatch(/^<svg[^>]* width="[\d.]+" height="[\d.]+"/);
    expect(shown.svg).not.toContain('currentColor');
    expect(shown.width).toBeGreaterThan(60);
    const def = lexicalToPdfDefinition(state, { title: 'Eq', equations });
    const content = JSON.stringify(def.content);
    expect(content).toContain('"svg":"<svg');
    expect(content).toContain('a² + b² = c²');
  }, 30000);
});
