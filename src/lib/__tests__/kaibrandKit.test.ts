import { describe, expect, it } from 'vitest';
import { KAIBRAND_FORMAT, MAX_LOGO_BYTES, parseBrandKit, primaryColour, splitAddress } from '../../../packages/kaibrand-kit/src/index';
import { kitFromProfile } from '../brand/kaibrandExport';
import { newBrandProfile } from '../brand/brandProfile';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('KaiBrand Kit', () => {
  it('turns a brand profile into a kit and reads it back unchanged', () => {
    const p = newBrandProfile('Prowire');
    p.company = { ...p.company, legalName: 'Prowire Ltd', tradingName: 'Prowire', tagline: 'Wired right', address: '12 High Street\nLeeds\nLS1 4AB', phone: '0113 496 0000', email: 'hello@prowire.example', website: 'prowire.example', vat: 'GB123456789', registration: '01234567' };
    const kit = kitFromProfile(p, { logo: { dataUrl: PNG, width: 1, height: 1 }, logoOnDark: null });
    const { kit: back, warnings } = parseBrandKit(JSON.stringify(kit));
    expect(warnings).toEqual([]);
    expect(back.format).toBe(KAIBRAND_FORMAT);
    expect(back.company).toMatchObject({ name: 'Prowire Ltd', tradingName: 'Prowire', email: 'hello@prowire.example', website: 'https://prowire.example', vatNumber: 'GB123456789', companyNumber: '01234567' });
    expect(back.colours.length).toBe(p.colours.length);
    expect(primaryColour(back)).toBe(p.colours.find((c) => c.role === 'primary')!.hex.toUpperCase());
    expect(back.fonts.heading?.family).toBe(p.typography.heading.family);
    expect(back.logo?.dataUrl).toBe(PNG);
  });

  it('refuses files that are not kits or are from a newer version', () => {
    expect(() => parseBrandKit('not json')).toThrow(/not a KaiBrand Kit/);
    expect(() => parseBrandKit({ format: 'something-else', version: 1 })).toThrow(/not a KaiBrand Kit/);
    expect(() => parseBrandKit({ format: KAIBRAND_FORMAT, version: 99 })).toThrow(/newer app/);
    expect(() => parseBrandKit('x'.repeat(2_000_000))).toThrow(/too large/);
  });

  it('cleans what it reads: no markup, no scripts, no SVG logos, no oversized logos', () => {
    const big = `data:image/png;base64,${'A'.repeat(Math.ceil((MAX_LOGO_BYTES + 10) / 3) * 4)}`;
    const { kit, warnings } = parseBrandKit({
      format: KAIBRAND_FORMAT, version: 1, name: '<b>Evil</b>\u0000Co', extra: 'ignored',
      company: { name: 'Acme <script>alert(1)</script>', email: 'not-an-email', website: 'javascript:alert(1)', phone: '+44 (0)113 <x> 496', address: 'Line 1\r\nLine 2\u0007' },
      colours: [{ name: 'Red', hex: '#ff0000', role: 'primary' }, { name: 'Bad', hex: 'red' }, { hex: '#00ff00', role: 'weird' }],
      fonts: { heading: { family: 'Inter"; x', weight: 750 } },
      logo: { dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' },
      logoOnDark: { dataUrl: big },
    });
    expect(kit.name).toBe('bEvil/b Co');
    expect(kit.company.name).not.toMatch(/[<>]/);
    expect(kit.company.email).toBe('');
    expect(kit.company.website).toBe('');
    expect(kit.company.phone).toBe('+44 (0)113  496');
    expect(kit.company.address).toBe('Line 1\nLine 2');
    expect(kit.colours).toEqual([{ name: 'Red', hex: '#FF0000', role: 'primary' }, { name: '#00FF00', hex: '#00FF00', role: 'other' }]);
    expect(kit.fonts.heading).toEqual({ family: 'Inter x', weight: 800 });
    expect(kit.logo).toBeNull();
    expect(kit.logoOnDark).toBeNull();
    expect(warnings.join(' ')).toMatch(/e-mail/);
    expect(warnings.join(' ')).toMatch(/website/);
    expect(warnings.join(' ')).toMatch(/not a PNG/);
    expect(warnings.join(' ')).toMatch(/larger than 800 KB/);
  });

  it('splits addresses into street, town and postcode', () => {
    expect(splitAddress('12 High Street\nLeeds\nLS1 4AB')).toEqual({ street: '12 High Street', city: 'Leeds', postcode: 'LS1 4AB' });
    expect(splitAddress('Unit 3, Mill Lane, Manchester M1 2ab, UK')).toEqual({ street: 'Unit 3, Mill Lane', city: 'Manchester', postcode: 'M1 2AB' });
    expect(splitAddress('Flat 2, 5 Park Road, London, SW1A1AA')).toEqual({ street: 'Flat 2, 5 Park Road', city: 'London', postcode: 'SW1A 1AA' });
    expect(splitAddress('1 Rue de Rivoli')).toEqual({ street: '1 Rue de Rivoli', city: '', postcode: '' });
  });
});
