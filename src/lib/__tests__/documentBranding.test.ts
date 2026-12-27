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
