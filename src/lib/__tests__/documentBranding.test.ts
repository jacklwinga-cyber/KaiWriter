import { describe, expect, it } from 'vitest';
import { newBrandProfile } from '../brand/brandProfile';
import { documentBrandingFromProfile, fitLogo, imageSize } from '../brand/documentBranding';

const png = (w: number, h: number) => { const b = new Uint8Array(33); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); const v = new DataView(b.buffer); v.setUint32(16, w); v.setUint32(20, h); return b; };
const jpeg = (w: number, h: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 0, 0, 0]);

describe('a brand profile as document branding', () => {
  it('takes the trading name, a one-line contact line and the primary colour', () => {
    const p = newBrandProfile('Harbour');
    p.company = { ...p.company, tradingName: 'Harbour Joinery Ltd', address: '4 Quay Street\nBristol BS1 4DB', phone: '0117 496 0123', email: 'hello@example.com', website: '' };
    p.colours = [{ ...p.colours[0], hex: '#AA2200', role: 'secondary' }, { ...p.colours[1], hex: '#162C43', role: 'primary' }];
    expect(documentBrandingFromProfile(p, 'data:image/png;base64,AA==')).toEqual({
      companyName: 'Harbour Joinery Ltd', headerText: '4 Quay Street, Bristol BS1 4DB · 0117 496 0123 · hello@example.com', primaryColor: '#162c43', logoDataUrl: 'data:image/png;base64,AA==',
    });
  });
  it('invents nothing: empty details stay empty and the profile name is the fallback name', () => {
    const p = newBrandProfile('Just a name');
    p.company = { ...p.company, tradingName: '', legalName: '', address: '', phone: '', email: '', website: '' };
    p.colours = [];
    expect(documentBrandingFromProfile(p)).toEqual({ companyName: 'Just a name', headerText: undefined, primaryColor: undefined, logoDataUrl: undefined });
  });
});

describe('logo size in a Word header', () => {
  it('reads PNG and JPEG sizes', () => {
    expect(imageSize(png(1714, 384))).toEqual({ width: 1714, height: 384 });
    expect(imageSize(jpeg(640, 480))).toEqual({ width: 640, height: 480 });
    expect(imageSize(new Uint8Array([1, 2, 3]))).toBeNull();
  });
  it('fits the box without stretching: wide logos stay wide, square ones square', () => {
    expect(fitLogo({ width: 1714, height: 384 })).toEqual({ width: 160, height: 36 });
    expect(fitLogo({ width: 500, height: 500 })).toEqual({ width: 40, height: 40 });
    expect(fitLogo(null)).toEqual({ width: 80, height: 40 });
  });
});

describe('the starter logo of a new profile', () => {
  it('is never taken for the business’s own logo', async () => {
    const { isStarterLogo } = await import('../brand/documentLogo');
    const { newBrandProfile } = await import('../brand/brandProfile');
    const { normalizeLogo } = await import('../logoStudio');
    const p = newBrandProfile('Brand 1');
    expect(isStarterLogo(p.logos.primary)).toBe(true);
    expect(isStarterLogo({ ...p.logos.primary, design: normalizeLogo({ name: 'Harbour Joinery', tagline: 'Fitted kitchens since 1998' }) })).toBe(false);
    expect(isStarterLogo({ ...p.logos.primary, sources: { horizontal: { kind: 'png', data: 'data:image/png;base64,AA', width: 10, height: 4, name: 'logo.png' } } })).toBe(false);
  });
});

describe('branding in a Word header (Phase 13 defects)', () => {
  const doc = { root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Quote for works', format: 0 }] }] } };
  const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
  const header = async (branding: import('../branding').DocumentBranding) => {
    const { lexicalToDocxBlob } = await import('../exportDocx');
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Quote', branding));
    const name = Object.keys(zip.files).find((f) => /^word\/header\d+\.xml$/.test(f) && zip.files[f])!;
    const xml = await zip.file(name)!.async('string');
    return { xml, media: Object.keys(zip.files).filter((f) => f.startsWith('word/media/') && !zip.files[f].dir), zip };
  };
  const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0, 0x3b]);

  it('names the picture type from the logo itself: PNG, JPEG and GIF; never WebP or SVG', async () => {
    const { logoPictureType } = await import('../exportDocx');
    expect(logoPictureType('data:image/png;base64,AA==')).toBe('png');
    expect(logoPictureType('data:image/jpeg;base64,AA==')).toBe('jpg');
    expect(logoPictureType('data:image/gif;base64,AA==')).toBe('gif');
    expect(logoPictureType('data:image/webp;base64,AA==')).toBeNull();
    expect(logoPictureType('data:image/svg+xml;base64,AA==')).toBeNull();
  });

  it('a GIF logo goes in as a GIF, not a JPEG with GIF bytes inside', async () => {
    const { media, zip } = await header({ companyName: 'Harbour Joinery', logoDataUrl: `data:image/gif;base64,${b64(gif)}` });
    expect(media).toHaveLength(1);
    expect(media[0]).toMatch(/\.gif$/);
    const bytes = await zip.file(media[0])!.async('uint8array');
    expect(Array.from(bytes.slice(0, 3))).toEqual([0x47, 0x49, 0x46]);
  });

  it('a logo Word cannot show (WebP outside a browser) is left out and the name still prints', async () => {
    const { xml, media } = await header({ companyName: 'Harbour Joinery', logoDataUrl: 'data:image/webp;base64,UklGRg==', logoIncludesName: true });
    expect(media).toHaveLength(0);
    expect(xml).toContain('Harbour Joinery');
  });

  it('the company name is printed once: not beside a logo that already spells it', async () => {
    const logo = `data:image/png;base64,${b64(png(600, 150))}`;
    const twice = await header({ companyName: 'Harbour Joinery', logoDataUrl: logo });
    expect(twice.xml.match(/Harbour Joinery/g)?.length).toBe(1);
    const once = await header({ companyName: 'Harbour Joinery', logoDataUrl: logo, logoIncludesName: true });
    expect(once.media).toHaveLength(1);
    // The name stays as the picture's description for screen readers, not as printed text.
    expect(once.xml).not.toMatch(/<w:t[^>]*>[^<]*Harbour Joinery/);
    expect(once.xml).toContain('descr="Harbour Joinery"');
  });

  it('a profile logo marks whether it spells the name, and the PDF header follows it', async () => {
    const p = newBrandProfile('Harbour');
    p.company = { ...p.company, tradingName: 'Harbour Joinery' };
    expect(documentBrandingFromProfile(p, 'data:image/png;base64,AA==', true).logoIncludesName).toBe(true);
    expect(documentBrandingFromProfile(p, undefined, true).logoIncludesName).toBeUndefined();
    const { brandHeaderHtml } = await import('../documentPdf');
    const html = brandHeaderHtml({ companyName: 'Harbour Joinery', logoDataUrl: 'data:image/png;base64,AA==', logoIncludesName: true });
    expect(html.match(/Harbour Joinery/g)?.length).toBe(1);
    expect(html).toContain('alt="Harbour Joinery"');
    expect(brandHeaderHtml({ companyName: 'Harbour Joinery', logoIncludesName: true })).toContain('>Harbour Joinery</div>');
  });
});
