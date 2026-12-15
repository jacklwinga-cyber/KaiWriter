import { describe, expect, it } from 'vitest';
import { normalizeDesign } from '../design/designStore';
import { artboardSvg } from '../design/render';
import { compositionFromReply } from '../design/aiStudio';

const measure = (t: string, font: string) => t.length * (parseFloat(font.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? '12') * 0.55);
/** Attributes that could run code or load something from elsewhere. */
function unsafeAttributes(svg: string): string[] {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const bad: string[] = [];
  for (const el of [...doc.getElementsByTagName('*')]) for (const a of [...el.attributes]) {
    if (/^on/i.test(a.name) || /javascript:|vbscript:/i.test(a.value)) bad.push(`${el.localName} ${a.name}`);
    if (/href$/i.test(a.name) && !/^(#|data:image\/(png|jpeg|webp|svg\+xml)[;,])/i.test(a.value)) bad.push(`${el.localName} ${a.name}=${a.value.slice(0, 40)}`);
    if (/url\(\s*['"]?(?!#)/i.test(a.value)) bad.push(`${el.localName} ${a.name}=${a.value.slice(0, 40)}`);
  }
  return bad;
}
const evil = '"><script>alert(1)</script><g onload="alert(2)"';

/** A project file someone could send: every string field tries to break out of the SVG. */
const hostile = {
  format: 'kaiwriter-design', version: 2, id: 'x', name: evil, folder: evil, thumb: 'javascript:alert(1)',
  artboards: [{
    id: '../../etc', name: evil, x: 0, y: 0, w: 200, h: 100, background: 'red;background:url(http://evil)', unit: 'px', bleed: 0, safe: 0,
    children: [
      { id: 'a', type: 'text', name: evil, x: 0, y: 0, w: 100, h: 20, rotation: 0, opacity: 1, text: `</text>${evil}`, fontFamily: `Inter"><script>x</script>`, fontSize: 12, fontWeight: 400, italic: false, underline: false, letterSpacing: 0, lineHeight: 1.2, align: 'left', colour: '#000" onclick="x', transform: 'none' },
      { id: 'b', type: 'image', name: 'pic', x: 0, y: 0, w: 10, h: 10, rotation: 0, opacity: 1, src: 'javascript:alert(1)', naturalWidth: 1, naturalHeight: 1, fit: 'fill' },
      { id: 'c', type: 'image', name: 'remote', x: 0, y: 0, w: 10, h: 10, rotation: 0, opacity: 1, src: 'https://tracker.example/p.png', naturalWidth: 1, naturalHeight: 1, fit: 'fill' },
      { id: 'd', type: 'rect', name: 'r', x: 0, y: 0, w: 10, h: 10, rotation: 0, opacity: 1, fill: 'url(http://evil)', stroke: '#000" onmouseover="x', strokeWidth: 1,
        fillPaint: { kind: 'linear', angle: 0, cx: 0.5, cy: 0.5, scale: 1, stops: [{ offset: 0, colour: '#fff"/><script>x</script>', opacity: 1 }, { offset: 1, colour: '#000000', opacity: 1 }] },
        effects: [{ kind: 'dropShadow', on: true, colour: 'x" onload="y', opacity: 1, blur: 4, dx: 0, dy: 2, spread: 0 }] },
      { id: 'e', type: 'group', name: 'g', x: 0, y: 0, w: 10, h: 10, rotation: 0, opacity: 1, children: [{ id: 'f', type: 'script', name: 'bad' }] },
    ],
  }],
};

describe('KaiStudio import and export safety', () => {
  it('a hostile project file cannot inject markup, scripts or remote resources into exported SVG', () => {
    const d = normalizeDesign(JSON.parse(JSON.stringify(hostile)))!;
    expect(d).toBeTruthy();
    expect(d.thumb).toBeUndefined();
    expect(d.artboards[0].id).not.toContain('/');
    const svg = artboardSvg(d.artboards[0], { measure });
    expect(svg).not.toMatch(/<script/i);
    expect(unsafeAttributes(svg)).toEqual([]);
    // The exported SVG is well-formed XML.
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
    expect(doc.getElementsByTagName('script')).toHaveLength(0);
  });
  it('AI replies are checked the same way: no markup gets through', () => {
    const reply = JSON.stringify({ title: evil, background: 'red', layers: [{ name: evil, elements: [
      { kind: 'text', name: evil, x: 0, y: 0, w: 50, h: 10, rotation: 0, fill: '#000" onload="x', fill_to: '', gradient_angle: 0, stroke: '', stroke_width: 0, opacity: 1, sides: 0, points: [], closed: true, smooth: false, text: `</text>${evil}`, font_size: 5, bold: false },
    ] }] });
    const { layer, background } = compositionFromReply(reply, { x: 0, y: 0, w: 200, h: 100 });
    expect(background).toBeNull();
    const svg = artboardSvg({ id: 'a', name: 'A', x: 0, y: 0, w: 200, h: 100, background: null, unit: 'px', bleed: 0, safe: 0, children: [layer] }, { measure });
    expect(svg).not.toMatch(/<script/i);
    expect(unsafeAttributes(svg)).toEqual([]);
    expect(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('parsererror')).toHaveLength(0);
  });
});
