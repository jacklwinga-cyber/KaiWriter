import { describe, expect, it } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import { importDocumentFile, htmlToEditorState } from '../importDocument';
import { htmlToRtf, rtfText, rtfToHtml } from '../rtfDocument';

interface N { type: string; text?: string; format?: number; url?: string; tag?: string; listType?: string; children?: N[] }
const all = (n: N): N[] => [n, ...(n.children ?? []).flatMap(all)];
const state = (html: string) => (JSON.parse(htmlToEditorState(html)) as { root: N }).root;
const roundTrip = (html: string) => rtfToHtml(htmlToRtf(html).rtf).html;
// A 1×1 transparent PNG.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

describe('RTF export', () => {
  it('escapes RTF characters, writes Western characters as code-page bytes and others as Unicode', () => {
    expect(rtfText('a\\b{c}')).toBe('a\\\\b\\{c\\}');
    expect(rtfText('£é')).toBe("\\'a3\\'e9");
    expect(rtfText('“ok” Ж')).toBe("\\'93ok\\'94 \\u1046\\'3f");
    expect(rtfText('😀')).toBe("\\u-10179\\'3f\\u-8704\\'3f");
  });

  it('writes a document Word, LibreOffice and TextEdit can open', () => {
    const { rtf } = htmlToRtf('<h1>Title</h1><p>Body</p>');
    expect(rtf.startsWith('{\\rtf1\\ansi')).toBe(true);
    expect(rtf.endsWith('}')).toBe(true);
    // Every group closes.
    let depth = 0;
    for (let k = 0; k < rtf.length; k += 1) { if (rtf[k] === '\\') { k += 1; continue; } if (rtf[k] === '{') depth += 1; if (rtf[k] === '}') depth -= 1; expect(depth).toBeGreaterThanOrEqual(0); }
    expect(depth).toBe(0);
    expect(rtf).toContain('heading 1;');
    expect(rtf).toContain('\\s1\\outlinelevel0');
  });

  it('writes an empty paragraph as an empty paragraph, not a line break', () => {
    const { rtf } = htmlToRtf('<p>One</p><p><br></p><p>Two<br>three</p>');
    expect(rtf).toContain('\\fs22 \\par');
    expect(rtf).toContain('Two\\line three\\par');
    expect(all(state(rtfToHtml(rtf).html)).filter((n) => n.type === 'linebreak').length).toBe(1);
  });

  it('counts pictures it cannot carry', () => {
    expect(htmlToRtf('<p><img src="https://example.com/a.gif" width="5" height="5"></p>').skippedPictures).toBe(1);
  });
});

describe('RTF round trip', () => {
  it('keeps text, formatting, alignment and special characters', () => {
    const root = state(roundTrip('<p style="text-align: center"><b>Bold</b> <i>italic</i> <u>under</u> <s>gone</s> H<sub>2</sub>O x<sup>2</sup> £5 “quoted” {braces} back\\slash 😀</p>'));
    const text = all(root).filter((n) => n.type === 'text');
    expect(text.map((t) => t.text).join('')).toBe('Bold italic under gone H2O x2 £5 “quoted” {braces} back\\slash 😀');
    const fmt = (t: string) => text.find((n) => n.text === t)?.format ?? 0;
    expect(fmt('Bold') & 1).toBe(1);
    expect(fmt('italic') & 2).toBe(2);
    expect(fmt('under') & 8).toBe(8);
    expect(fmt('gone') & 4).toBe(4);
    expect(fmt('2') & (32 | 64)).not.toBe(0);
    expect(roundTrip('<p style="text-align: center">x</p>')).toContain('text-align: center');
  });

  it('keeps headings, quotes, lists, tables, links, notes, pictures and page breaks', () => {
    const html = '<h2>Section</h2><blockquote><p>Quoted</p></blockquote>'
      + '<ol><li>One<ol><li>One A</li></ol></li><li>Two</li></ol><ul><li>Dot</li></ul>'
      + '<table><tbody><tr><td><p>A1</p></td><td><p>B1</p></td></tr><tr><td><p>A2</p></td><td><p>B2</p></td></tr></tbody></table>'
      + '<p>See <a href="https://example.com/a?b=1">the site</a>.<sup data-note="footnote" title="A note.">1</sup></p>'
      + `<p><img src="data:image/png;base64,${PNG}" width="40" height="20" alt=""></p>`
      + '<div data-page-break="true"></div><p>After</p>';
    const root = state(roundTrip(html));
    const nodes = all(root);
    expect(nodes.find((n) => n.type === 'heading')?.tag).toBe('h2');
    expect(nodes.some((n) => n.type === 'quote')).toBe(true);
    expect(nodes.filter((n) => n.type === 'list').map((l) => l.listType)).toEqual(['number', 'number', 'bullet']);
    expect(nodes.filter((n) => n.type === 'tablecell').length).toBe(4);
    expect(nodes.find((n) => n.type === 'link')?.url).toBe('https://example.com/a?b=1');
    expect(nodes.filter((n) => n.type === 'note').map((n) => n.text)).toEqual(['A note.']);
    const img = nodes.find((n) => n.type === 'image') as N & { src?: string; width?: number };
    expect(img?.src).toBe(`data:image/png;base64,${PNG}`);
    expect(img?.width).toBe(40);
    expect(nodes.some((n) => n.type === 'pagebreak')).toBe(true);
    expect(nodes.filter((n) => n.type === 'text' && (n.text === 'Section' || n.text === 'Quoted')).map((n) => n.format)).toEqual([0, 0]);
  });
});

describe('RTF from other programs', () => {
  it('reads RTF written the way Word writes it', () => {
    const rtf = String.raw`{\rtf1\ansi\ansicpg1252\deff0\uc1{\fonttbl{\f0\froman Times New Roman;}}{\colortbl;\red255\green0\blue0;}
{\stylesheet{\s0 Normal;}{\s1\sbasedon0 heading 1;}{\s2\sbasedon0 heading 2;}}
{\*\generator Microsoft Word;}{\info{\title Secret title}{\author Someone}}
{\header \pard\plain Running head\par}
\pard\plain\s1 Report\par
\pard\plain\s0 Caf\'e9 costs \'a3 4 \endash  ~u8364? 5 and {~uc2~u8220\'93\'94x} caps\par
\pard\plain\s0{\*\bkmkstart one}{\*\bkmkend one}Visit {\field{\*\fldinst {HYPERLINK "https://example.org/"}}{\fldrslt {\ul\cf1 example}}} now.\par
{\listtext\pard\plain\f0 \'b7\tab}\pard\plain\s0\ls1\ilvl0 First bullet\par
{\listtext\pard\plain\f0 2.\tab}\pard\plain\s0\ls2\ilvl0 Numbered\par
\pard\plain\s0 Pic {\*\shppict{\pict\pngblip\picw1\pich1\picwgoal300\pichgoal150 ${Buffer.from(PNG, 'base64').toString('hex')}}}{\nonshppict{\pict\wmetafile8 0102}} end\par
\pard\plain\s0 Footnote{\super\chftn}{\footnote\pard\plain{\super\chftn} Note text.}\par
\trowd\cellx2000\cellx4000\pard\intbl Cell one\cell\pard\intbl Cell two\cell\row
\pard\plain\s2\qc Centred heading\par
}`.replace(/~u/g, '\\u'); // \u written as ~u: the test compiler would read \u8364 as a JavaScript escape
    const { html, unsupportedPictures } = rtfToHtml(rtf);
    expect(unsupportedPictures).toBe(0);
    expect(html).not.toContain('Secret title');
    expect(html).not.toContain('Running head');
    expect(html).not.toContain('Times New Roman');
    const nodes = all(state(html));
    const text = nodes.filter((n) => n.type === 'text').map((n) => n.text).join('|');
    expect(text).toContain('Café costs £ 4 – € 5 and “x caps');
    expect(nodes.filter((n) => n.type === 'heading').map((n) => n.tag)).toEqual(['h1', 'h2']);
    expect(nodes.find((n) => n.type === 'link')?.url).toBe('https://example.org/');
    expect(nodes.filter((n) => n.type === 'list').map((l) => l.listType)).toEqual(['bullet', 'number']);
    expect(nodes.filter((n) => n.type === 'image').length).toBe(1);
    expect(nodes.filter((n) => n.type === 'note').map((n) => n.text)).toEqual(['Note text.']);
    expect(nodes.filter((n) => n.type === 'tablecell').length).toBe(2);
    expect(html).toContain('<h2 style="text-align: center">');
  });

  it('reads plain RTF from TextEdit and counts pictures it cannot read', () => {
    const rtf = '{\\rtf1\\ansi\\ansicpg1252\\cocoartf2709\n{\\fonttbl\\f0\\fswiss\\fcharset0 Helvetica;}\n\\pard\\tx560\\pardirnatural\\partightenfactor0\n\\f0\\fs24 \\cf0 Line one\\\nLine two\n\n{\\pict\\emfblip 0102}}';
    const { html, unsupportedPictures } = rtfToHtml(rtf);
    expect(unsupportedPictures).toBe(1);
    expect(html).toContain('Line one');
    expect(html).toContain('Line two');
  });

  it('reads pictures and page breaks the way LibreOffice writes them', () => {
    const hex = Buffer.from(PNG, 'base64').toString('hex');
    const rtf = `{\\rtf1\\ansi{\\stylesheet{\\s0 Normal;}}\\pard\\plain\\s0 Before{\\*\\shppict{\\pict{\\*\\picprop{\\sp{\\sn wzDescription}{\\sv cafe}}}\\picscalex50\\picscaley50\\picw1\\pich1\\picwgoal1200\\pichgoal600\\pngblip ${hex}}}\\par\\pard\\plain\\s0\\pagebb After\\par}`;
    const nodes = all(state(rtfToHtml(rtf).html));
    const img = nodes.find((n) => n.type === 'image') as N & { src?: string; width?: number; height?: number };
    expect(img?.src).toBe(`data:image/png;base64,${PNG}`);
    expect([img?.width, img?.height]).toEqual([40, 20]);
    expect(nodes.map((n) => n.type).filter((t) => t === 'pagebreak' || t === 'paragraph')).toEqual(['paragraph', 'pagebreak', 'paragraph']);
  });

  it('refuses a file that is not RTF', () => {
    expect(() => rtfToHtml('hello')).toThrow(/not an RTF/);
  });

  it('opens an .rtf file from the Open dialog', async () => {
    const file = new NodeFile([htmlToRtf('<h1>Hello</h1><p>World £</p>').rtf], 'letter.rtf') as unknown as File;
    const opened = await importDocumentFile(file);
    expect(opened.name).toBe('letter');
    expect(opened.warnings.join(' ')).toMatch(/Rich Text/);
    const nodes = all((JSON.parse(opened.content) as { root: N }).root);
    expect(nodes.filter((n) => n.type === 'text').map((n) => n.text)).toEqual(['Hello', 'World £']);
  });
});
