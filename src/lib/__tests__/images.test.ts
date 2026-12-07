import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import type { Content } from 'pdfmake/interfaces';
import { $getRoot, $isElementNode, createEditor } from 'lexical';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { $isImageNode, type SerializedImageNode } from '../../components/editor/nodes/ImageNode';
import {
  alignmentFromLayout,
  imageTransform,
  layoutFromAlignment,
  normalizeLayout,
  rotate,
  rotatedBox,
  wrapperStyle,
} from '../../components/editor/nodes/imageLayout';
import { decodeDataUrl, displaySize, imageDimensions, imageVariantKey } from '../imageData';
import { lexicalToDocxBlob } from '../exportDocx';
import { collectImageVariants, lexicalToPdfDefinition } from '../pdfDocument';
import { htmlToEditorState, importDocumentFile } from '../importDocument';

// A real 2×2 PNG.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDIwMDAAAGeCBf8m8m9JAAAAAElFTkSuQmCC';
const bytes = (values: number[]) => new Uint8Array(values);

const image = (extra: object = {}) => ({ type: 'image', version: 2, src: PNG, altText: 'A red square', width: 200, height: 100, maxWidth: 500, ...extra });
const doc = (...children: object[]) => ({ root: { type: 'root', children } });
const para = (...children: object[]) => ({ type: 'paragraph', children });
const text = (t: string) => ({ type: 'text', text: t, format: 0 });

async function documentXml(blob: Blob): Promise<{ xml: string; files: string[] }> {
  const zip = await JSZip.loadAsync(blob);
  return { xml: (await zip.file('word/document.xml')?.async('string')) ?? '', files: Object.keys(zip.files) };
}

describe('image data', () => {
  it('reads sizes from PNG, GIF, JPEG and WebP headers', () => {
    expect(imageDimensions(decodeDataUrl(PNG)!.bytes)).toEqual({ width: 2, height: 2 });
    expect(imageDimensions(bytes([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x01, 0xf0, 0x00]))).toEqual({ width: 320, height: 240 });
    // JPEG: SOI, APP0 (length 4), SOF0 with height 480, width 640
    const jpeg = bytes([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe0, 0x02, 0x80, 0x03, 0, 0, 0, 0]);
    expect(imageDimensions(jpeg)).toEqual({ width: 640, height: 480 });
    const webp = new Uint8Array(30);
    webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58]);
    webp.set([0x1f, 0x03, 0x00, 0xdf, 0x01, 0x00], 24); // 800 × 480
    expect(imageDimensions(webp)).toEqual({ width: 800, height: 480 });
    expect(imageDimensions(bytes([1, 2, 3]))).toBeNull();
    expect(decodeDataUrl('https://example.com/a.png')).toBeNull();
  });

  it('works out the size shown on the page', () => {
    expect(displaySize({ width: 200, height: 100 }, null, 600)).toEqual({ width: 200, height: 100 });
    expect(displaySize({ width: 'inherit', height: 'inherit', maxWidth: 500 }, { width: 2000, height: 1000 }, 600)).toEqual({ width: 500, height: 250 });
    expect(displaySize({ width: 900, height: 300 }, null, 600)).toEqual({ width: 600, height: 200 });
    expect(displaySize({}, null, 600)).toBeNull();
    expect(imageVariantKey('x')).toBe('x');
    expect(imageVariantKey('x', 90, true)).toBe('x#kw-r90h');
  });
});

describe('image layout', () => {
  it('maps older alignment to Word layouts and back', () => {
    expect(layoutFromAlignment('left')).toMatchObject({ wrap: 'square', align: 'left' });
    expect(layoutFromAlignment('center')).toMatchObject({ wrap: 'topBottom', align: 'center' });
    expect(layoutFromAlignment(undefined)).toMatchObject({ wrap: 'inline' });
    expect(alignmentFromLayout({ wrap: 'square', align: 'right', offsetX: 0, offsetY: 0 })).toBe('right');
    expect(alignmentFromLayout({ wrap: 'behind', align: 'left', offsetX: 5, offsetY: 5 })).toBe('inline');
    expect(normalizeLayout({ wrap: 'square', align: 'center' }, undefined).align).toBe('left');
    expect(normalizeLayout({ wrap: 'bogus' as never }, undefined).wrap).toBe('inline');
  });

  it('rotates, swaps the box, and builds the transform', () => {
    expect(rotate(270, 90)).toBe(0);
    expect(rotate(0, -90)).toBe(270);
    expect(rotatedBox(200, 100, 90)).toEqual({ width: 100, height: 200 });
    expect(imageTransform(90, true, false)).toBe('rotate(90deg) scale(-1, 1)');
    expect(imageTransform(0, false, false)).toBe('');
    expect(wrapperStyle({ wrap: 'behind', align: 'left', offsetX: 30, offsetY: 12 })).toMatchObject({ position: 'absolute', left: '30px', top: '12px' });
    expect(wrapperStyle({ wrap: 'square', align: 'right', offsetX: 0, offsetY: 0 })).toMatchObject({ float: 'right' });
  });
});

describe('ImageNode', () => {
  const load = (json: object) => {
    const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    editor.setEditorState(editor.parseEditorState(JSON.stringify(json)));
    return editor;
  };
  const firstImage = (editor: ReturnType<typeof createEditor>): SerializedImageNode | null =>
    editor.getEditorState().read(() => {
      const node = $getRoot().getFirstChild();
      const img = $isElementNode(node) ? node.getChildren().find((c) => $isImageNode(c)) : null;
      return $isImageNode(img) ? img.exportJSON() : null;
    });

  it('opens version 1 documents, turning alignment into a layout', () => {
    const v1 = doc(para({ type: 'image', version: 1, src: PNG, altText: 'old', width: 0, height: 0, maxWidth: 500, alignment: 'right' }));
    const json = firstImage(load({ root: { ...v1.root, direction: null, format: '', indent: 0, version: 1 } }));
    expect(json).toMatchObject({ version: 2, alignment: 'right', layout: { wrap: 'square', align: 'right' }, rotation: 0, caption: '' });
  });

  it('keeps every picture property through save and load', () => {
    const v2 = image({ layout: { wrap: 'behind', align: 'left', offsetX: 40, offsetY: -10 }, rotation: 90, flipH: true, flipV: false, border: { width: 2, color: '#2563eb' }, caption: 'Our office', decorative: false });
    const once = firstImage(load({ root: { ...doc(para(v2)).root, direction: null, format: '', indent: 0, version: 1 } }));
    const twice = firstImage(load({ root: { ...doc(para(once!)).root, direction: null, format: '', indent: 0, version: 1 } }));
    expect(twice).toEqual(once);
    expect(twice).toMatchObject({ layout: { wrap: 'behind', offsetX: 40, offsetY: -10 }, rotation: 90, flipH: true, border: { width: 2, color: '#2563eb' }, caption: 'Our office' });
  });

  it('imports a <figure> caption onto the picture without duplicating its text', () => {
    const state = JSON.parse(htmlToEditorState(`<figure><img src="${PNG}" alt="Chart"><figcaption>Sales by month</figcaption></figure><p>After</p>`));
    const all = JSON.stringify(state);
    expect(all).toContain('"caption":"Sales by month"');
    expect(all.match(/Sales by month/g)).toHaveLength(1);
  });
});

describe('Word export of pictures', () => {
  it('embeds a picture inside a paragraph, with its size and alt text', async () => {
    const { xml, files } = await documentXml(await lexicalToDocxBlob(doc(para(text('Before '), image(), text(' after'))), 'Doc'));
    expect(files.some((f) => /^word\/media\/.+\.png$/.test(f))).toBe(true);
    expect(xml).toContain('<wp:inline');
    expect(xml).toMatch(/<wp:extent cx="1905000" cy="952500"/); // 200 × 100 px
    expect(xml).toContain('descr="A red square"');
    expect(xml).not.toContain('[Image:');
    expect(xml.indexOf('Before')).toBeLessThan(xml.indexOf('<w:drawing>'));
  });

  it('writes wrapping, position, rotation, flip and border', async () => {
    const { xml } = await documentXml(await lexicalToDocxBlob(doc(
      para(image({ layout: { wrap: 'square', align: 'right' } }), text('Text beside it.')),
      para(image({ layout: { wrap: 'behind', offsetX: 10, offsetY: 20 }, rotation: 90, flipH: true, border: { width: 2, color: '#ff0000' } })),
      para(image({ layout: { wrap: 'topBottom', align: 'center' } })),
    ), 'Doc'));
    expect(xml).toContain('<wp:wrapSquare');
    expect(xml).toMatch(/<wp:align>right<\/wp:align>/);
    expect(xml).toContain('behindDoc="1"');
    expect(xml).toMatch(/<wp:posOffset>95250<\/wp:posOffset>/); // 10 px
    expect(xml).toContain('rot="5400000"');
    expect(xml).toMatch(/flipH="(1|true)"/);
    expect(xml).toMatch(/<a:ln w="19050">[\s\S]*?<a:srgbClr val="FF0000"/);
    expect(xml).toContain('<wp:wrapTopAndBottom');
  });

  it('numbers captions with a Word SEQ field', async () => {
    const { xml } = await documentXml(await lexicalToDocxBlob(doc(
      para(image({ caption: 'First' })),
      para(image()),
      para(image({ caption: 'Second' })),
    ), 'Doc'));
    expect(xml).toContain('SEQ Figure');
    expect(xml).toMatch(/Figure [\s\S]*?>1<[\s\S]*?: First/);
    expect(xml).toMatch(/Figure [\s\S]*?>2<[\s\S]*?: Second/);
  });

  it('survives a round trip through Word format', async () => {
    const blob = await lexicalToDocxBlob(doc(para(text('Photo: '), image())), 'Doc');
    const buffer = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(blob);
    });
    const result = await importDocumentFile(new File([buffer], 'Doc.docx'));
    const content = JSON.parse(result.content);
    const json = JSON.stringify(content);
    expect(json).toContain('"type":"image"');
    expect(json).toMatch(/"src":"data:image\/png;base64,/);
    expect(json).toContain('A red square');
  });
});

describe('PDF export of pictures', () => {
  const find = (content: unknown, pred: (c: Record<string, unknown>) => boolean): Record<string, unknown>[] => {
    const out: Record<string, unknown>[] = [];
    const walk = (c: unknown) => {
      if (!c || typeof c !== 'object') return;
      if (Array.isArray(c)) return c.forEach(walk);
      const o = c as Record<string, unknown>;
      if (pred(o)) out.push(o);
      Object.values(o).forEach(walk);
    };
    walk(content);
    return out;
  };

  it('keeps pictures that sit inside paragraphs, in order with the text', () => {
    const def = lexicalToPdfDefinition(doc(para(text('Before'), image(), text('After'))), { title: 'T' });
    const flat = JSON.stringify(def.content);
    expect(find(def.content, (o) => typeof o.image === 'string')).toHaveLength(1);
    expect(flat.indexOf('Before')).toBeLessThan(flat.indexOf('"image"'));
    expect(flat.indexOf('"image"')).toBeLessThan(flat.indexOf('After'));
    expect(find(def.content, (o) => typeof o.image === 'string')[0]).toMatchObject({ width: 150, height: 75 });
  });

  it('puts a square-wrapped picture beside its text, and adds border and caption', () => {
    const def = lexicalToPdfDefinition(doc(
      para(image({ layout: { wrap: 'square', align: 'left' } }), text('Beside the picture.')),
      para(image({ caption: 'A caption', border: { width: 2, color: '#ff0000' } })),
    ), { title: 'T' });
    expect(find(def.content, (o) => Array.isArray(o.columns)).length).toBeGreaterThan(0);
    expect(JSON.stringify(def.content)).toContain('Figure 1: A caption');
    expect(find(def.content, (o) => typeof o.table === 'object').length).toBe(1);
  });

  it('places behind/in-front pictures relative to the paragraph and uses rotated renderings', () => {
    const rotated = image({ rotation: 90 });
    const variants = collectImageVariants(doc(para(rotated), para(image())));
    expect(variants.map((v) => v.key)).toEqual([`${PNG}#kw-r90`, PNG]);
    const def = lexicalToPdfDefinition(
      doc(para(image({ layout: { wrap: 'front', offsetX: 20, offsetY: 8 } }), text('Text')), para(rotated)),
      { title: 'T', images: { [`${PNG}#kw-r90`]: PNG } },
    );
    expect(find(def.content, (o) => typeof o.relativePosition === 'object')[0]).toMatchObject({ relativePosition: { x: 15, y: 6 } });
    // The rotated picture's box is 100 × 200 px → 75 × 150 pt.
    expect(find(def.content, (o) => typeof o.image === 'string' && o.width === 75)[0]).toMatchObject({ height: 150 });
    expect(JSON.stringify(def.content as Content)).not.toContain('[Image:');
  });
});
