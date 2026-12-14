import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { colourCmyk, contrastRatio, newBrandProfile, normalizeBrandProfile, rgbToCmyk, safeUrl } from '../brand/brandProfile';
import { alphaBounds, designLogoSvg, recolourPixels, recolourSvg, removeBackgroundPixels, resolveLogo, sanitizeSvg, svgSize, variantColour } from '../brand/logoArt';
import { deleteBrandProfile, listBrandProfiles, saveBrandProfile } from '../brand/brandStore';
import { prepareBrandRestore } from '../brand/brandBackup';

const palette = { dark: '#111111', mono: '#162C43' };

describe('brand profiles', () => {
  it('normalises unsafe or broken values into a complete profile', () => {
    const p = normalizeBrandProfile({
      id: '../x', name: 'A'.repeat(500),
      colours: [{ hex: '#12ab34', role: 'nope', cmyk: [10, 200, -5, 'x'] }, { hex: 'red' }],
      social: [{ platform: 'X', url: 'javascript:alert(1)' }, { platform: 'LinkedIn', url: 'linkedin.com/company/acme' }],
      imagery: [{ data: 'https://tracker.invalid/a.png' }, { data: 'data:image/png;base64,AAAA', name: 'ok' }],
      logos: { primary: { sources: { horizontal: { kind: 'svg', data: '<script>1</script>' }, stacked: { kind: 'png', data: 'data:image/png;base64,AAAA', width: 10, height: 5 } } } },
      typography: { heading: { family: 'Inter"; }<', weight: 1234, sizePt: 9999 } },
    });
    expect(p.id).not.toBe('../x');
    expect(p.name).toHaveLength(80);
    expect(p.colours).toHaveLength(1);
    expect(p.colours[0]).toMatchObject({ hex: '#12AB34', role: 'accent' });
    expect(p.social.map((s) => s.url)).toEqual(['', 'https://linkedin.com/company/acme']);
    expect(p.imagery).toHaveLength(1);
    expect(p.logos.primary.sources.horizontal).toBeUndefined();
    expect(p.logos.primary.sources.stacked?.width).toBe(10);
    expect(p.typography.heading).toMatchObject({ family: 'Inter', weight: 900, sizePt: 200 });
  });
  it('converts colours for print and checks contrast', () => {
    expect(rgbToCmyk([0, 0, 0])).toEqual([0, 0, 0, 100]);
    expect(rgbToCmyk([255, 0, 0])).toEqual([0, 100, 100, 0]);
    expect(colourCmyk({ hex: '#FF0000', cmyk: [1, 2, 3, 4] })).toEqual([1, 2, 3, 4]);
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(safeUrl('mailto:a@b.co')).toBe('mailto:a@b.co');
    expect(safeUrl('data:text/html,x')).toBe('');
  });
  it('stores several profiles on the device', async () => {
    const a = await saveBrandProfile(newBrandProfile('Alpha'));
    const b = await saveBrandProfile(newBrandProfile('Beta'));
    const names = (await listBrandProfiles()).map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['Alpha', 'Beta']));
    await deleteBrandProfile(a.id);
    expect((await listBrandProfiles()).map((p) => p.id)).toContain(b.id);
    expect((await listBrandProfiles()).map((p) => p.id)).not.toContain(a.id);
  });
  it('restores profiles from a backup as copies, keeping template links', async () => {
    const before = (await listBrandProfiles()).length;
    const p = newBrandProfile('Gamma');
    p.templates.push({ id: 't1', name: 'Letterhead', kind: 'design', designId: 'd1', updatedAt: 1 });
    await (await prepareBrandRestore({ profiles: [p], designs: [] })).apply();
    const rows = await listBrandProfiles();
    expect(rows).toHaveLength(before + 1);
    expect(rows.find((r) => r.name === 'Gamma (restored)')?.id).not.toBe(p.id);
    await expect(prepareBrandRestore({ profiles: 'x' })).rejects.toThrow();
  });
});

describe('logo files', () => {
  it('removes scripts, handlers and outside links from uploaded SVGs', () => {
    const svg = sanitizeSvg(`<!DOCTYPE svg [<!ENTITY x "y">]><svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" onload="alert(1)">
      <script>alert(1)</script><foreignObject><div/></foreignObject>
      <style>@import url(https://evil.invalid/a.css); .a{fill:url(https://evil.invalid/x)}</style>
      <a href="javascript:alert(1)"><rect class="a" width="10" height="10" style="fill:url(http://x)"/></a>
      <image href="https://tracker.invalid/p.png"/><image href="data:image/png;base64,AAAA"/>
      <use href="#r"/><rect id="r" fill="#336699" onclick="x()"/></svg>`);
    expect(svg).not.toMatch(/script|onload|onclick|foreignObject|evil|tracker|javascript|@import|<a\b/);
    expect(svg).toContain('data:image/png;base64,AAAA');
    expect(svg).toContain('href="#r"');
    expect(svgSize(svg)).toEqual({ width: 40, height: 20 });
    expect(() => sanitizeSvg('<html></html>')).toThrow();
  });
  it('makes light, dark, mono, white and black variations', () => {
    expect(variantColour('#162C43', 'light', palette)).toBe('#FFFFFF');
    expect(variantColour('#B68C40', 'light', palette)).toBe('#B68C40');
    expect(variantColour('#FAFAFA', 'dark', palette)).toBe('#111111');
    expect(variantColour('#B68C40', 'mono', palette)).toBe('#162C43');
    expect(variantColour('#B68C40', 'black', palette)).toBe('#000000');
    expect(variantColour('#000000', 'white', palette)).toBe('#FFFFFF');
    const src = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>.a{fill:#b68c40}</style><rect class="a"/><path fill="rgb(22,44,67)" stroke="#fff"/><stop stop-color="red"/><image href="data:image/png;base64,AAAA"/></svg>';
    const white = recolourSvg(src, 'white', palette);
    expect(white).toContain('fill:#FFFFFF');
    expect(white).toContain('fill="#FFFFFF"');
    expect(white).toContain('kw-variant-tint');
    const light = recolourSvg(src, 'light', palette);
    expect(light).toContain('fill="#FFFFFF"');
    expect(light).toContain('fill:#B68C40');
    expect(recolourSvg(src, 'colour', palette)).toBe(src);
    const px = new Uint8ClampedArray([182, 140, 64, 255, 0, 0, 0, 0]);
    recolourPixels(px, 'mono', palette);
    expect([...px.slice(0, 4)]).toEqual([22, 44, 67, 255]);
  });
  it('finds visible edges and clears a plain background', () => {
    const w = 4, h = 3;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) px.set([255, 255, 255, 255], i * 4);
    px.set([0, 0, 0, 255], (1 * w + 2) * 4);
    expect(removeBackgroundPixels(px, w, h)).toBe(11);
    expect(alphaBounds(px, w, h)).toEqual({ x: 2, y: 1, width: 1, height: 1 });
    expect(alphaBounds(new Uint8ClampedArray(16), 2, 2)).toBeNull();
  });
  it('picks the right file for each layout and variation', () => {
    const p = newBrandProfile('Acme');
    const set = p.logos.primary;
    const symbol = resolveLogo(set, 'symbol', 'black', palette)!;
    expect(symbol.kind).toBe('svg');
    expect(symbol.data).toContain('viewBox="-100 -100 200 200"');
    expect(symbol.data).toContain('#000000');
    expect(designLogoSvg(set.design!, 'stacked')).toContain('Acme');
    const png = { kind: 'png' as const, data: 'data:image/png;base64,AAAA', width: 10, height: 5, name: 'a.png' };
    set.sources.horizontal = png;
    expect(resolveLogo(set, 'stacked', 'mono', palette)).toMatchObject({ name: 'a.png', needsPixelVariant: 'mono' });
    set.overrides['stacked:mono'] = { ...png, name: 'own.png' };
    expect(resolveLogo(set, 'stacked', 'mono', palette)?.name).toBe('own.png');
    expect(resolveLogo(p.logos.secondary, 'horizontal', 'colour', palette)).toBeNull();
  });
});

it('removes every event handler before parsing an SVG', () => {
  const out = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg" onload="a()" onclick=\'b()\' viewBox="0 0 10 10"><circle r="2" onmouseover=c() fill="#f00"/><script>x()</script></svg>');
  expect(out).not.toMatch(/on(load|click|mouseover)|script/i);
  expect(out).toContain('fill="#f00"');
});
