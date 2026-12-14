import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { buildParagraphStyle, parseParagraphStyle, nextTabStop } from '../paragraphFormat';
import { lexicalToDocxBlob } from '../exportDocx';

describe('View tab: ruler tab stops', () => {
  it('keeps tab stops in the paragraph style', () => {
    const css = buildParagraphStyle({ tabs: [{ position: 240, align: 'center', leader: 'dot' }, { position: 96, align: 'left' }] }, 'margin-left: 48px');
    const fmt = parseParagraphStyle(css);
    expect(fmt.indentLeft).toBe(48);
    expect(fmt.tabs).toEqual([{ position: 96, align: 'left' }, { position: 240, align: 'center', leader: 'dot' }]);
    expect(parseParagraphStyle(buildParagraphStyle({ tabs: [] }, css)).tabs).toBeUndefined();
  });

  it('falls back to Word’s default stops every half inch', () => {
    expect(nextTabStop(10, []).position).toBe(48);
    expect(nextTabStop(100, [{ position: 300, align: 'right' }]).position).toBe(300);
  });

  it('writes tab stops and tab characters to Word', async () => {
    const style = buildParagraphStyle({ tabs: [{ position: 288, align: 'right', leader: 'dot' }] });
    const state = { root: { type: 'root', children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: null, $: { paragraphStyle: style }, children: [
      { type: 'text', text: 'Name', format: 0, style: '', detail: 0, mode: 'normal', version: 1 },
      { type: 'tab', text: '\t', format: 0, style: '', detail: 2, mode: 'normal', version: 1 },
      { type: 'text', text: 'Page 4', format: 0, style: '', detail: 0, mode: 'normal', version: 1 },
    ] }] } };
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(state, 'T'));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toMatch(/<w:tab w:val="right" w:pos="4320" w:leader="dot"\/>/);
    expect(xml).toMatch(/Name<\/w:t>[\s\S]*<w:tab\/>[\s\S]*Page 4/);
  });
});
