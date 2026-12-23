import { describe, expect, it } from 'vitest';
import { lexicalToPreviewHtml } from '../lexicalPreviewHtml';

const doc = (children: unknown[]) => ({ root: { children } });
const text = (t: string, style = '') => ({ type: 'text', text: t, style });

describe('template preview HTML', () => {
  it('draws tables with column widths, header cells and shading', () => {
    const html = lexicalToPreviewHtml(doc([{
      type: 'table', colWidths: [300, 100], $: { kwTable: { style: 'grid-light' } },
      children: [
        { type: 'tablerow', children: [{ type: 'tablecell', headerState: 1, children: [{ type: 'paragraph', children: [text('Item')] }] }, { type: 'tablecell', headerState: 1, children: [{ type: 'paragraph', children: [text('£')] }] }] },
        { type: 'tablerow', children: [{ type: 'tablecell', backgroundColor: '#E8EDF3', children: [{ type: 'paragraph', children: [text('Labour')] }] }, { type: 'tablecell', children: [{ type: 'paragraph', format: 'right', children: [text('£520.00')] }] }] },
      ],
    }]));
    expect(html).toContain('<col style="width:75.00%" />');
    expect(html).toContain('<th><p>Item</p></th>');
    expect(html).toContain('<td style="background:#E8EDF3;">');
    expect(html).toContain('<p style="text-align:right">£520.00</p>');
  });

  it('keeps only safe colours, sizes and known fonts from text styles', () => {
    const html = lexicalToPreviewHtml(doc([{ type: 'paragraph', children: [
      text('a', 'color: #1F3A5F; font-size: 20px; font-family: "Courier New", Cousine, monospace'),
      text('b', 'background:url(https://tracker); color: red; font-family: evil'),
      text('c', 'color: #fff" onmouseover="alert(1)'),
    ] }, { type: 'horizontalrule' }]));
    expect(html).toContain('<span style="color:#1F3A5F;font-size:1.250em;font-family:\'Courier New\', Cousine, monospace">a</span>');
    expect(html).not.toMatch(/tracker|url\(|evil|onmouseover|color:red/);
    expect(html).toContain('<hr />');
  });

  it('ignores unknown alignment values and cell background tricks', () => {
    const html = lexicalToPreviewHtml(doc([
      { type: 'paragraph', format: 'left;background:url(x)', children: [text('x')] },
      { type: 'table', children: [{ type: 'tablerow', children: [{ type: 'tablecell', backgroundColor: 'url(x)', children: [] }] }] },
    ]));
    expect(html).not.toContain('url(');
  });
});
