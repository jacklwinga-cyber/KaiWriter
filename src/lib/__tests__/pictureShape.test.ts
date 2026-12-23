import { describe, expect, it } from 'vitest';
import { createEditor, $getRoot, $createParagraphNode, $getNodeByKey, $isElementNode } from 'lexical';
import { ImageNode, $createImageNode, $isImageNode } from '../../components/editor/nodes/ImageNode';
import { PICTURE_SHAPES, borderSignature, isPictureShape, shapePolygon } from '../pictureShape';

const SRC = 'data:image/png;base64,iVBORw0KGgo=';
const SHAPED = 'data:image/png;base64,c2hhcGVk';

describe('Crop to Shape', () => {
  it('every polygon shape stays inside the picture and touches its edges', () => {
    for (const { id } of PICTURE_SHAPES) {
      const poly = shapePolygon(id);
      if (!poly) continue;
      expect(poly.length, id).toBeGreaterThanOrEqual(3);
      for (const [x, y] of poly) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(1); }
      const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
      expect(Math.min(...xs), id).toBeCloseTo(0, 5); expect(Math.max(...xs), id).toBeCloseTo(1, 5);
      expect(Math.min(...ys), id).toBeCloseTo(0, 5); expect(Math.max(...ys), id).toBeCloseTo(1, 5);
    }
  });

  it('accepts only known shapes and describes borders', () => {
    expect(isPictureShape('oval')).toBe(true);
    expect(isPictureShape('rectangle')).toBe(false);
    expect(borderSignature(null)).toBe('');
    expect(borderSignature({ width: 0, color: '#000' })).toBe('');
    expect(borderSignature({ width: 2, color: '#ff0000' })).toBe('2:#ff0000');
  });

  it('keeps the original, saves with the document, and can be undone by Reset', () => {
    const editor = createEditor({ nodes: [ImageNode], onError: (e) => { throw e; } });
    let key = '';
    editor.update(() => {
      const img = $createImageNode({ src: SRC, altText: 'Photo', width: 200, height: 100 });
      key = img.getKey();
      $getRoot().append($createParagraphNode().append(img));
      img.setShape({ kind: 'oval', source: SRC, border: '' }, SHAPED);
    }, { discrete: true });
    const json = JSON.stringify(editor.getEditorState().toJSON());
    expect(json).toContain('"shape":{"kind":"oval"');
    const copy = createEditor({ nodes: [ImageNode], onError: (e) => { throw e; } });
    copy.setEditorState(copy.parseEditorState(json));
    copy.update(() => {
      const para = $getRoot().getFirstChild();
      const img = $isElementNode(para) ? para.getFirstChild() : null;
      if (!$isImageNode(img)) throw new Error('no image');
      expect(img.getShape()?.kind).toBe('oval');
      expect(img.getSrc()).toBe(SHAPED);
      img.clearShape();
      expect(img.getSrc()).toBe(SRC);
      expect(img.getShape()).toBeNull();
    }, { discrete: true });
    editor.update(() => {
      const img = $getNodeByKey(key);
      if (!$isImageNode(img)) throw new Error('no image');
      img.setSrc('data:image/png;base64,bmV3');
      expect(img.getShape()).toBeNull();
    }, { discrete: true });
  });

  it('refuses a saved shape whose original is not an embedded picture', () => {
    const editor = createEditor({ nodes: [ImageNode], onError: (e) => { throw e; } });
    editor.update(() => {
      const img = $createImageNode({ src: SRC, altText: '', shape: { kind: 'oval', source: 'https://evil.example/x.png', border: '' } });
      expect(img.getShape()).toBeNull();
      const bad = $createImageNode({ src: SRC, altText: '', shape: { kind: 'blob' as never, source: SRC, border: '' } });
      expect(bad.getShape()).toBeNull();
    }, { discrete: true });
  });
});
