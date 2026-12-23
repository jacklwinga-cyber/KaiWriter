import { describe, expect, it } from 'vitest';
import { sanitizeSvg, svgSize } from '../imageImport';

describe('SVG pictures are cleaned before they go in a document', () => {
  it('removes scripts, embedded pages, event handlers and javascript links', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100" height="50" onload="alert(1)">
      <script>alert(2)</script>
      <foreignObject><iframe src="https://evil.example"/></foreignObject>
      <a xlink:href="javascript:alert(3)"><rect width="10" height="10" onclick="alert(4)" fill="red"/></a>
      <a href="#ok"><circle r="4"/></a>
      <set attributeName="href" to="javascript:alert(5)"/>
    </svg>`;
    const clean = sanitizeSvg(svg)!;
    expect(clean).not.toMatch(/script|alert|foreignObject|iframe|onload|onclick|javascript/i);
    expect(clean).toContain('fill="red"');
    expect(clean).toContain('href="#ok"');
  });
  it('blocks pictures, fonts and styles loaded from other sites but keeps embedded ones', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
      <style>@import url(https://track.example/a.css); .a{fill:url(#grad)} .b{background:url(https://track.example/p.png)}</style>
      <image href="https://track.example/pixel.png"/>
      <image xlink:href="data:image/png;base64,AAAA"/>
      <use href="https://other.example/sprite.svg#icon"/>
      <rect style="fill:url(http://track.example/x)" />
    </svg>`;
    const clean = sanitizeSvg(svg)!;
    expect(clean).not.toContain('track.example');
    expect(clean).not.toContain('other.example');
    expect(clean).toContain('url(#grad)');
    expect(clean).toContain('data:image/png;base64,AAAA');
  });
  it('rejects text that is not an SVG drawing', () => {
    expect(sanitizeSvg('<html><body>hi</body></html>')).toBeNull();
    expect(sanitizeSvg('not xml at all <')).toBeNull();
  });
  it('reads the size from width and height, or from the viewBox', () => {
    expect(svgSize('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"/>')).toEqual({ width: 120, height: 40 });
    expect(svgSize('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"/>')).toEqual({ width: 24, height: 12 });
    expect(svgSize('<svg xmlns="http://www.w3.org/2000/svg" width="48" viewBox="0 0 24 12"/>')).toEqual({ width: 48, height: 24 });
    expect(svgSize('<svg xmlns="http://www.w3.org/2000/svg" width="50%"/>')).toEqual({ width: 300, height: 150 });
  });
});
