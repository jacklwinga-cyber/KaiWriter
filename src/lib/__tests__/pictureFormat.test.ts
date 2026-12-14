import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { $createParagraphNode, $getRoot, createEditor } from 'lexical';
import { lexicalToDocxBlob } from '../exportDocx';
import { $createImageNode, $isImageNode, ImageNode } from '../../components/editor/nodes/ImageNode';
import { rotate } from '../../components/editor/nodes/imageLayout';
import { $checkAccessibility } from '../../components/editor/review/accessibility';

// A 1×1 PNG.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';

function editorWith(build: () => void) {
  const editor = createEditor({ nodes: [ImageNode], onError: (e) => { throw e; } });
  editor.update(() => { build(); }, { discrete: true });
  return editor;
}

async function documentXml(state: unknown) {
  const zip = await JSZip.loadAsync(await lexicalToDocxBlob(state, 'T'));
  return (await zip.file('word/document.xml')?.async('string')) ?? '';
}

describe('Picture Format', () => {
  it('keeps wrapping, rotation, flips, border, caption and the decorative flag', () => {
    const editor = editorWith(() => {
      const p = $createParagraphNode();
      const img = $createImageNode({ src: PNG, altText: 'Chart', width: 200, height: 100 });
      img.setLayout({ wrap: 'square', align: 'right' });
      img.setRotation(rotate(img.getRotation(), 90));
      img.setFlip(true, false);
      img.setBorder({ width: 3, color: '#c00000' });
      img.setCaption('  Sales by month  ');
      p.append(img);
      $getRoot().append(p);
    });
    const json = JSON.parse(JSON.stringify(editor.getEditorState().toJSON()));
    const saved = json.root.children[0].children[0];
    expect(saved).toMatchObject({ layout: { wrap: 'square', align: 'right' }, alignment: 'right', rotation: 90, flipH: true, border: { width: 3, color: '#c00000' }, caption: 'Sales by month' });

    const again = createEditor({ nodes: [ImageNode], onError: (e) => { throw e; } });
    again.setEditorState(again.parseEditorState(json));
    again.read(() => {
      const img = $getRoot().getFirstChildOrThrow<import('lexical').ElementNode>().getFirstChild();
      expect($isImageNode(img)).toBe(true);
      if (!$isImageNode(img)) return;
      expect(img.getLayout()).toMatchObject({ wrap: 'square', align: 'right' });
      expect(img.getRotation()).toBe(90);
      expect(img.getFlip()).toEqual({ flipH: true, flipV: false });
      expect(img.getCaption()).toBe('Sales by month');
    });
  });

  it('reads older pictures that only saved an alignment', () => {
    const editor = editorWith(() => {
      const p = $createParagraphNode();
      p.append($createImageNode({ src: PNG, altText: 'Logo', alignment: 'center' }));
      $getRoot().append(p);
    });
    editor.read(() => {
      const img = $getRoot().getFirstChildOrThrow<import('lexical').ElementNode>().getFirstChild();
      if (!$isImageNode(img)) throw new Error('no picture');
      expect(img.getLayout()).toMatchObject({ wrap: 'topBottom', align: 'center' });
      expect(img.getAlignment()).toBe('center');
    });
  });

  it('lets a decorative picture pass the accessibility check', () => {
    const editor = editorWith(() => {
      const p = $createParagraphNode();
      const plain = $createImageNode({ src: PNG, altText: '' });
      const deco = $createImageNode({ src: PNG, altText: '' });
      deco.setAltText('', true);
      p.append(plain, deco);
      $getRoot().append(p);
    });
    const issues = editor.read(() => $checkAccessibility()).filter((i) => i.rule === 'alt-text');
    expect(issues).toHaveLength(1);
  });

  it('writes Word text wrapping, rotation, flip, border and a numbered caption', async () => {
    const image = (extra: Record<string, unknown>) => ({ type: 'image', version: 1, src: PNG, altText: 'Chart', width: 200, height: 100, maxWidth: 500, ...extra });
    const para = (children: unknown[]) => ({ type: 'paragraph', version: 1, format: '', indent: 0, direction: null, children });
    const state = { root: { type: 'root', children: [
      para([image({ layout: { wrap: 'square', align: 'right' }, rotation: 90, flipH: true, border: { width: 2, color: '#c00000' }, caption: 'Sales' })]),
      para([image({ layout: { wrap: 'topBottom', align: 'center' } })]),
      para([image({ layout: { wrap: 'behind', align: 'left' }, decorative: true, altText: 'ignored' })]),
    ] } };
    const xml = await documentXml(state);
    expect(xml).toContain('<wp:wrapSquare');
    expect(xml).toContain('<wp:wrapTopAndBottom');
    expect(xml).toMatch(/behindDoc="1"/);
    expect(xml).toMatch(/<a:xfrm[^>]*rot="5400000"/);
    expect(xml).toMatch(/flipH="(1|true)"/);
    expect(xml).toMatch(/<a:ln [^>]*w="19050"[\s\S]*?C00000/);
    expect(xml).toContain('SEQ Figure');
    expect(xml).toContain(': Sales');
    expect(xml).toMatch(/<wp:docPr [^>]*descr=""/);
  });
});
