import { describe, expect, it } from 'vitest';
import {
  buildIcns, buildIco, encodeOpaquePng, iconRules, iosAppIconContents, macosAppIconContents, pwaManifest, readIcnsTypes, readIcoSizes, readPngInfo, validateIcons, ICNS_TYPES, type AssetFile,
} from '../brand/iconFormats';
import { inflateSync } from 'node:zlib';

const rgba = (w: number, h: number, a = 255) => new Uint8Array(w * h * 4).map((_, i) => (i % 4 === 3 ? a : 120));
/** A minimal RGBA PNG header for validation tests (colour type 6). */
function fakeRgbaPng(w: number, h: number): Uint8Array {
  const b = new Uint8Array(45);
  b.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  const dv = new DataView(b.buffer); dv.setUint32(8, 13); b.set([73, 72, 68, 82], 12); dv.setUint32(16, w); dv.setUint32(20, h); b[24] = 8; b[25] = 6;
  dv.setUint32(33, 0); b.set([73, 69, 78, 68], 37);
  return b;
}

describe('icon formats', () => {
  it('writes opaque PNGs without an alpha channel, with correct pixels', async () => {
    const png = await encodeOpaquePng(4, 2, rgba(4, 2, 0), [10, 20, 30]);
    const info = readPngInfo(png)!;
    expect(info).toMatchObject({ width: 4, height: 2, colourType: 2, hasAlphaChannel: false, bitDepth: 8 });
    // IDAT holds filter byte + RGB per row; transparent pixels became the background.
    const dv = new DataView(png.buffer); const len = dv.getUint32(33);
    const raw = inflateSync(png.subarray(41, 41 + len));
    expect([...raw.subarray(0, 4)]).toEqual([0, 10, 20, 30]);
  });

  it('builds ICO and ICNS containers', () => {
    const ico = buildIco([fakeRgbaPng(16, 16), fakeRgbaPng(32, 32), fakeRgbaPng(48, 48)]);
    expect(readIcoSizes(ico)).toEqual([16, 32, 48]);
    const icns = buildIcns(new Map(ICNS_TYPES.map((t) => [t.px, fakeRgbaPng(t.px, t.px)])));
    expect(readIcnsTypes(icns)).toEqual(ICNS_TYPES.map((t) => t.type));
    expect(new DataView(icns.buffer).getUint32(4)).toBe(icns.length);
  });

  it('writes asset catalogues and a manifest', () => {
    const ios = iosAppIconContents() as { images: Array<{ appearances?: Array<{ value: string }>; size: string }> };
    expect(ios.images.map((i) => i.appearances?.[0].value ?? 'any')).toEqual(['any', 'dark', 'tinted']);
    expect((macosAppIconContents() as { images: unknown[] }).images).toHaveLength(10);
    const m = pwaManifest('Acme Consulting Group', 'Acme Consulting Group', '#162C43', '#FFFFFF') as { short_name: string; icons: Array<{ purpose: string }> };
    expect(m.short_name.length).toBeLessThanOrEqual(12);
    expect(m.icons.map((i) => i.purpose)).toEqual(expect.arrayContaining(['any', 'maskable', 'monochrome']));
  });

  it('validates sizes and formats per platform', async () => {
    const files: AssetFile[] = [
      { path: 'app-icons/ios/AppIcon.appiconset/AppIcon-1024.png', bytes: fakeRgbaPng(1024, 1024) },
      { path: 'web/apple-touch-icon.png', bytes: await encodeOpaquePng(180, 180, rgba(180, 180)) },
      { path: 'web/icons/icon-192.png', bytes: fakeRgbaPng(190, 192) },
      { path: 'web/favicon.ico', bytes: buildIco([fakeRgbaPng(16, 16), fakeRgbaPng(32, 32)]) },
    ];
    const lines = validateIcons(files, iconRules());
    const get = (p: string) => lines.find((l) => l.path === p)!;
    expect(get('app-icons/ios/AppIcon.appiconset/AppIcon-1024.png')).toMatchObject({ ok: false, message: expect.stringContaining('alpha') });
    expect(get('web/apple-touch-icon.png').ok).toBe(true);
    expect(get('web/icons/icon-192.png').message).toContain('190 × 192');
    expect(get('web/favicon.ico').message).toContain('48');
    expect(get('web/site.webmanifest').message).toBe('Missing.');
  });
});
