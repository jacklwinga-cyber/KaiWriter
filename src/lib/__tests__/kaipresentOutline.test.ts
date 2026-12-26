import { describe, expect, it } from 'vitest';
import { buildEditorState, lexicalBuilder as b } from '../lexicalBuilder';
import { isDataBlock } from '../design/dataBlock';
import type { TextNode } from '../design/model';
import { presentationFromOutline, layoutFor } from '../present/generate';
import { SLIDE_SIZES, metaOf, type Presentation } from '../present/model';
import { documentBlocks, kindForTopic, outlineFromBrief, outlineFromDocument, readBrief, validateOutline, type Outline } from '../present/outline';
import { contrastRatio, reviewPresentation } from '../present/review';

const BRIEF = 'Create a professional eight-slide client presentation for a bathroom renovation, showing the existing bathroom, proposed design, materials, scope of work, project timeline and quotation.';
const texts = (p: Presentation, i: number) => p.deck.artboards[i].children.filter((n): n is TextNode => n.type === 'text').map((n) => n.text);

describe('reading a brief', () => {
  it('finds the slide count, audience, purpose, tone and listed topics', () => {
    const r = readBrief(BRIEF);
    expect(r.slideCount).toBe(8);
    expect(r.audience).toBe('client');
    expect(r.tone).toBe('professional');
    expect(r.purpose).toBe('proposal');
    expect(r.topic).toBe('Bathroom renovation');
    expect(r.topics).toEqual(['Existing bathroom', 'Proposed design', 'Materials', 'Scope of work', 'Project timeline', 'Quotation']);
    expect(readBrief('A 15 minute training session on ladder safety for apprentices').minutes).toBe(15);
    expect(readBrief('Slides in US English about our launch').language).toBe('en-US');
  });

  it('makes exactly the slides asked for, with placeholders rather than invented facts', () => {
    const o = outlineFromBrief(BRIEF);
    expect(o.slides).toHaveLength(8);
    expect(o.slides.map((s) => s.kind)).toEqual(['title', 'picture', 'picture', 'content', 'content', 'timeline', 'table', 'conclusion']);
    expect(o.slides[6].table[1]).toEqual(['[Item]', '[£ amount]']);
    // No digits (prices, dates, durations) anywhere except the bracketed placeholders' labels.
    const all = JSON.stringify(o.slides.map((s) => [s.title, s.message, s.points, s.points2, s.table]));
    expect(all.replace(/\[[^\]]*\]/g, '')).not.toMatch(/\d/);
  });

  it('fills a brief with no topics from the usual shape of that kind of talk', () => {
    const o = outlineFromBrief('A quarterly progress report for the board');
    expect(o.purpose).toBe('report');
    expect(o.slides.map((s) => s.title)).toEqual(['Quarterly progress report for the board', 'Summary', 'Progress so far', 'Key figures', 'Issues and risks', 'Next steps']);
    expect(kindForTopic('Key figures')).toBe('statistics');
  });
});

describe('checking an outline', () => {
  it('keeps plain text only and limits sizes', () => {
    const o = validateOutline({ title: 'T<script>alert(1)</script>', slides: [{ kind: 'nonsense', title: 'A', points: ['<b>x</b>', 3, null], image: { src: 'https://example.com/x.png' } }, { title: '' }] })!;
    expect(o.title).toBe('T alert(1)');
    expect(o.slides).toHaveLength(1);
    expect(o.slides[0].kind).toBe('content');
    expect(o.slides[0].points).toEqual(['x', '3']);
    expect(o.slides[0].image).toBeNull();
    expect(validateOutline({ slides: [] })).toBeNull();
    expect(validateOutline({ slides: Array.from({ length: 80 }, (_, i) => ({ title: `S${i}` })) })!.slides).toHaveLength(30);
  });
});

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const report = () => {
  const st = JSON.parse(buildEditorState(
    b.heading('h1', 'Kitchen refit report'),
    b.heading('h2', 'Summary'),
    b.paragraph(b.text('The kitchen was finished two days early. The client signed off on 12 March.')),
    b.heading('h2', 'Costs'),
    b.paragraph(b.text('Costs came in under budget.')),
    b.table([['Item', 'Budget', 'Actual'], ['Units', '£6,000', '£5,800'], ['Worktops', '£2,400', '£2,500'], ['Labour', '£4,000', '£3,900']]),
    b.heading('h2', 'Photos'),
    b.paragraph(b.text('The finished room.')),
    b.heading('h2', 'Next steps'),
    b.bulletList('Snagging visit', 'Final invoice', 'Guarantee paperwork'),
  ));
  // A picture in the Photos section, as the editor saves it.
  const photos = st.root.children.findIndex((n: { children?: Array<{ text?: string }> }) => n.children?.[0]?.text === 'The finished room.');
  st.root.children[photos].children.push({ type: 'image', src: PNG, altText: 'Finished kitchen with island', width: 800, height: 600, version: 1 });
  return JSON.stringify(st);
};

describe('converting a document', () => {
  it('reads headings, paragraphs, lists, tables and pictures', () => {
    const blocks = documentBlocks(report());
    expect(blocks.map((x) => x.kind)).toEqual(['heading', 'heading', 'paragraph', 'heading', 'paragraph', 'table', 'heading', 'paragraph', 'image', 'heading', 'list']);
  });

  it('keeps the document’s own words, tables, pictures and sources, and never changes the document', () => {
    const content = report();
    const o = outlineFromDocument(documentBlocks(content), 'Kitchen refit report.docx', 'client');
    expect(content).toBe(report());
    expect(o.title).toBe('Kitchen refit report');
    expect(o.slides.map((s) => [s.kind, s.title])).toEqual([
      ['title', 'Kitchen refit report'], ['agenda', 'Agenda'], ['content', 'Summary'], ['table', 'Costs'], ['content', 'Costs'],
      ['picture', 'Photos'], ['content', 'Next steps'], ['conclusion', 'Next steps'],
    ]);
    expect(o.slides[1].points).toEqual(['Summary', 'Costs', 'Photos', 'Next steps']);
    expect(o.slides[2].points).toEqual(['The kitchen was finished two days early.']);
    expect(o.slides[2].notes).toContain('signed off on 12 March');
    expect(o.slides[2].sources).toEqual(['Section “Summary” of Kitchen refit report.docx']);
    expect(o.slides[3].table[2]).toEqual(['Worktops', '£2,400', '£2,500']);
    expect(o.slides[5].image?.alt).toBe('Finished kitchen with island');
  });

  it('turns number tables into charts for a visual report', () => {
    const o = outlineFromDocument(documentBlocks(report()), 'r.docx', 'visual');
    const chart = o.slides.find((s) => s.kind === 'chart')!;
    expect(chart.table[0]).toEqual(['Item', 'Budget', 'Actual']);
  });
});

describe('the layout engine', () => {
  const size = SLIDE_SIZES[0];
  it('builds editable slides from a brief outline', () => {
    const p = presentationFromOutline(outlineFromBrief(BRIEF), size);
    expect(p.deck.artboards).toHaveLength(8);
    expect(metaOf(p, p.deck.artboards[5].id).layout).toBe('timeline');
    expect(texts(p, 0)).toContain('Bathroom renovation');
    expect(texts(p, 5)).toEqual(expect.arrayContaining(['Project timeline', '[Stage 1]', '[Stage 4]']));
    const table = p.deck.artboards[6].children.find((n) => isDataBlock(n));
    expect(table && isDataBlock(table) && table.data.kind === 'table' && table.data.rows[3]).toEqual(['Total', '[£ total]']);
    // Every object inside the slide.
    for (const a of p.deck.artboards) for (const n of a.children) {
      expect(n.x).toBeGreaterThanOrEqual(-0.5); expect(n.y).toBeGreaterThanOrEqual(-0.5);
      expect(n.x + n.w).toBeLessThanOrEqual(a.w + 0.5); expect(n.y + n.h).toBeLessThanOrEqual(a.h + 0.5);
    }
  });

  it('puts document pictures in their frames with their descriptions, tables as tables, and sources in the notes', () => {
    const o = outlineFromDocument(documentBlocks(report()), 'Kitchen refit report.docx', 'visual');
    const p = presentationFromOutline(o, size);
    const pic = p.deck.artboards.flatMap((a) => a.children).find((n) => n.type === 'image');
    expect(pic && pic.type === 'image' && pic.alt).toBe('Finished kitchen with island');
    const chart = p.deck.artboards.flatMap((a) => a.children).find((n) => isDataBlock(n) && n.data.kind === 'chart');
    expect(chart && isDataBlock(chart) && chart.data.kind === 'chart' && chart.data.series.map((s) => s.values)).toEqual([[6000, 2400, 4000], [5800, 2500, 3900]]);
    expect(chart && isDataBlock(chart) && chart.data.kind === 'chart' && chart.data.format).toBe('gbp');
    expect(metaOf(p, p.deck.artboards[1].id).notes).toContain('Source: Section “Summary”');
  });

  it('chooses layouts from the content', () => {
    expect(layoutFor({ ...outlineFromBrief('x').slides[1], kind: 'columns', points: ['a', 'b', 'c'] })).toBe('three-column');
    expect(layoutFor({ ...outlineFromBrief('x').slides[1], kind: 'timeline', points: ['a', 'b', 'c', 'd', 'e', 'f'] })).toBe('title-content');
  });
});

describe('reviewing slides', () => {
  const size = SLIDE_SIZES[0];
  it('lists placeholders until they are replaced', () => {
    const p = presentationFromOutline(outlineFromBrief(BRIEF), size);
    const issues = reviewPresentation(p);
    expect(issues.filter((i) => i.kind === 'placeholder').length).toBeGreaterThanOrEqual(7);
    expect(issues.some((i) => i.kind === 'missing-picture')).toBe(true);
  });

  it('finds clipped, off-slide, overlapping, low-contrast, crowded text and figures to check', () => {
    const o: Outline = validateOutline({ title: 'T', slides: [{ kind: 'content', title: 'Costs', points: ['One', 'Two'] }] })!;
    let p = presentationFromOutline(o, size);
    const a = p.deck.artboards[0];
    const [title, body] = a.children.filter((n): n is TextNode => n.type === 'text');
    const long = Array.from({ length: 9 }, (_, i) => `Point number ${i + 1} with enough words to read`).join('\n');
    const children = a.children.map((n) => (n.id === body.id ? { ...body, text: long, colour: '#DDDDDD' } : n.id === title.id ? { ...title, text: 'Costs £4,500', y: body.y } : n));
    children.push({ ...title, id: 'far', name: 'Lost box', text: 'gone', x: a.w + 50 });
    p = { ...p, deck: { ...p.deck, artboards: [{ ...a, children }] }, slides: { [a.id]: { ...metaOf(p, a.id), check: ['£4,500'] } } };
    const kinds = new Set(reviewPresentation(p).map((i) => i.kind));
    expect([...kinds].sort()).toEqual(['contrast', 'figure', 'off-slide', 'overlap', 'too-much-text']);
  });

  it('measures contrast the WCAG way', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 1);
    expect(contrastRatio('bad', '#FFFFFF')).toBeNull();
  });
});

describe('built-in themes', () => {
  it('give muted text enough contrast for small text (4.5 : 1)', async () => {
    const { THEMES } = await import('../present/layouts');
    const { contrastRatio } = await import('../present/review');
    for (const t of THEMES) expect(contrastRatio(t.muted, t.background)!, t.id).toBeGreaterThanOrEqual(4.5);
  });
});
