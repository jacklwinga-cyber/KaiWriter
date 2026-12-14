import { describe, expect, it } from 'vitest';
import { editorStateToHtml, editorStateToMarkdown, markdownToEditorState } from '../markdownDocument';

interface N { type: string; text?: string; children?: N[]; [key: string]: unknown }
const all = (n: N): N[] => [n, ...(n.children ?? []).flatMap(all)];
const parse = (json: string) => (JSON.parse(json) as { root: N }).root;

const SAMPLE = `# Title

Some **bold**, *italic*, ~~struck~~ and \`code\` text with a [link](https://example.com).

## Section

> A quote.

- one
- two

1. first
2. second

![Logo](data:image/png;base64,iVBORw0KGgo=)

![Tracker](https://example.com/t.png)

***

| Name | Qty |
| --- | --- |
| Apples | **3** |
| Pears | 4 |
`;

describe('Markdown', () => {
  it('imports headings, formatting, links, lists, quotes, pictures, lines and tables', () => {
    const nodes = all(parse(markdownToEditorState(SAMPLE)));
    expect(nodes.filter((n) => n.type === 'heading').map((n) => n.tag)).toEqual(['h1', 'h2']);
    expect(nodes.find((n) => n.text === 'bold')?.format).toBe(1);
    expect(nodes.find((n) => n.text === 'italic')?.format).toBe(2);
    expect(nodes.find((n) => n.text === 'struck')?.format).toBe(4);
    expect(nodes.find((n) => n.text === 'code')?.format).toBe(16);
    expect(nodes.find((n) => n.type === 'link')?.url).toBe('https://example.com');
    expect(nodes.filter((n) => n.type === 'list').map((n) => n.listType)).toEqual(['bullet', 'number']);
    expect(nodes.some((n) => n.type === 'quote')).toBe(true);
    expect(nodes.filter((n) => n.type === 'image')).toEqual([expect.objectContaining({ altText: 'Logo', src: 'data:image/png;base64,iVBORw0KGgo=' })]);
    // A picture from the web stays a plain link: opening the file fetches nothing.
    expect(nodes.find((n) => n.type === 'link' && n.url === 'https://example.com/t.png')).toBeTruthy();
    expect(nodes.some((n) => n.type === 'horizontalrule')).toBe(true);
    const table = nodes.find((n) => n.type === 'table')!;
    const cells = all(table).filter((n) => n.type === 'tablecell');
    expect(cells.length).toBe(6);
    expect(cells[0].headerState).toBe(1);
    expect(all(cells[3]).find((n) => n.text === '3')?.format).toBe(1);
  });

  it('exports what it imports (round trip)', () => {
    const md = editorStateToMarkdown(JSON.parse(markdownToEditorState(SAMPLE)));
    expect(md).toContain('# Title');
    expect(md).toContain('**bold**');
    expect(md).toContain('[link](https://example.com)');
    expect(md).toContain('![Logo](data:image/png;base64,iVBORw0KGgo=)');
    expect(md).toContain('| Name | Qty |');
    expect(md).toContain('| Apples | **3** |');
    expect(md).toContain('> A quote.');
    expect(editorStateToMarkdown(JSON.parse(markdownToEditorState(md)))).toBe(md);
  });

  it('exports tracked changes as accepted', () => {
    const state = {
      root: { type: 'root', version: 1, direction: null, format: '', indent: 0, children: [{
        type: 'paragraph', version: 1, direction: null, format: '', indent: 0, textFormat: 0, textStyle: '', children: [
          { type: 'text', version: 1, text: 'The ', format: 0, style: '', mode: 'normal', detail: 0 },
          { type: 'tracked-delete', version: 1, author: 'A', date: 1, direction: null, format: '', indent: 0, children: [{ type: 'text', version: 1, text: 'quick', format: 0, style: '', mode: 'normal', detail: 0 }] },
          { type: 'tracked-insert', version: 1, author: 'A', date: 1, direction: null, format: '', indent: 0, children: [{ type: 'text', version: 1, text: 'slow', format: 0, style: '', mode: 'normal', detail: 0 }] },
          { type: 'text', version: 1, text: ' fox', format: 0, style: '', mode: 'normal', detail: 0 },
        ] }] },
    };
    expect(editorStateToMarkdown(state).trim()).toBe('The slow fox');
    expect(editorStateToHtml(state, 'Fox')).toContain('slow');
    expect(editorStateToHtml(state, 'Fox')).not.toContain('quick');
  });

  it('exports a standalone web page', () => {
    const html = editorStateToHtml(JSON.parse(markdownToEditorState(SAMPLE)), 'My <doc>');
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain('<title>My &lt;doc&gt;</title>');
    expect(html).toMatch(/<h1[^>]*>.*Title/);
    expect(html).toContain('<table');
    expect(html).toContain('data:image/png;base64,iVBORw0KGgo=');
  });
});
