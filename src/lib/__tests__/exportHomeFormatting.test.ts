import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { lexicalToDocxBlob } from '../exportDocx';

const text = (t: string, style = '') => ({ type: 'text', text: t, format: 0, style, detail: 0, mode: 'normal', version: 1 });
const item = (t: string) => ({ type: 'listitem', value: 1, children: [text(t)], direction: null, format: '', indent: 0, version: 1 });
const list = (listType: string, kwList: string, start = 1) => ({ type: 'list', listType, start, tag: listType === 'number' ? 'ol' : 'ul', $: { kwList }, children: [item('one'), item('two')], direction: null, format: '', indent: 0, version: 1 });

const read = (blob: Blob) => new Promise<ArrayBuffer>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.onerror = () => reject(r.error); r.readAsArrayBuffer(blob); });

async function wordXml(children: unknown[]) {
  const state = { root: { type: 'root', children, direction: null, format: '', indent: 0, version: 1 } };
  const zip = await JSZip.loadAsync(await read(await lexicalToDocxBlob(state, 'Test')));
  return { doc: await zip.file('word/document.xml')!.async('string'), numbering: await zip.file('word/numbering.xml')!.async('string') };
}

describe('Word export keeps Home-tab formatting', () => {
  it('writes small caps, all caps and character spacing', async () => {
    const { doc } = await wordXml([{ type: 'paragraph', children: [text('Small', 'font-variant: small-caps;'), text('Caps', 'text-transform: uppercase; letter-spacing: 2pt;')], direction: null, format: '', indent: 0, version: 1 }]);
    expect(doc).toContain('<w:smallCaps');
    expect(doc).toContain('<w:caps');
    expect(doc).toMatch(/<w:spacing w:val="40"/);
  });

  it('gives each list its own numbering with the chosen format and start', async () => {
    const { numbering } = await wordXml([list('number', 'lower-roman', 3), list('bullet', 'check')]);
    expect(numbering).toContain('w:val="lowerRoman"');
    expect(numbering).toMatch(/<w:start w:val="3"/);
    expect(numbering).toContain('✓');
  });
});
