/**
 * Brand Studio ▸ "Share with KaiHub apps": a brand profile as a KaiBrand Kit file
 * (packages/kaibrand-kit), which KaiInvoice and other KaiHub apps can open to use the same
 * company details, colours, fonts and logo. The file is made on this device and only goes where
 * the person sends it.
 */
import { KAIBRAND_FORMAT, KAIBRAND_VERSION, MAX_LOGO_BYTES, dataUrlBytes, parseBrandKit, type BrandKit, type ColourRole as KitRole, type KitLogo } from '../../../packages/kaibrand-kit/src/index';
import { variantPalette, resolveLogo, logoToCanvas, cropCanvas, hasLogo } from './logoArt';
import type { BrandProfile, LogoVariant } from './brandProfile';

const ROLE: Record<string, KitRole> = { primary: 'primary', secondary: 'secondary', accent: 'accent', background: 'background', text: 'text', neutral: 'other' };

/** The profile's details as a kit (logos added separately, since drawing them needs a browser). */
export function kitFromProfile(p: BrandProfile, logos: { logo: KitLogo | null; logoOnDark: KitLogo | null }): BrandKit {
  const c = p.company;
  const font = (f: { family: string; weight: number }) => (f.family ? { family: f.family, weight: f.weight } : null);
  return {
    format: KAIBRAND_FORMAT, version: KAIBRAND_VERSION, name: p.name, createdAt: Date.now(), createdBy: 'KaiWriter Brand Studio',
    company: {
      name: c.legalName || c.tradingName || p.name, tradingName: c.tradingName, tagline: c.tagline, address: c.address,
      phone: c.phone, email: c.email, website: c.website, vatNumber: c.vat, companyNumber: c.registration,
    },
    colours: p.colours.map((k) => ({ name: k.name, hex: k.hex, role: ROLE[k.role] ?? 'other' })),
    fonts: { heading: font(p.typography.heading), body: font(p.typography.body) },
    ...logos,
  };
}

/** The primary logo (horizontal, else stacked or symbol) as a cropped PNG small enough for any app. */
async function logoPng(p: BrandProfile, variant: LogoVariant): Promise<KitLogo | null> {
  if (!hasLogo(p, 'primary')) return null;
  const palette = variantPalette(p);
  const src = resolveLogo(p.logos.primary, 'horizontal', variant, palette) ?? resolveLogo(p.logos.primary, 'stacked', variant, palette) ?? resolveLogo(p.logos.primary, 'symbol', variant, palette);
  if (!src) return null;
  for (const width of [1200, 900, 600, 400]) {
    const c = cropCanvas(await logoToCanvas(src, width, palette), 8);
    const dataUrl = c.toDataURL('image/png');
    if (dataUrlBytes(dataUrl) <= MAX_LOGO_BYTES) return { dataUrl, width: c.width, height: c.height };
  }
  return null;
}

/** The finished file text, checked with the same reader other apps use, plus notes for the person. */
export async function buildKaiBrandFile(p: BrandProfile): Promise<{ text: string; notes: string[] }> {
  const [logo, logoOnDark] = await Promise.all([logoPng(p, 'colour'), logoPng(p, 'light')]);
  const kit = kitFromProfile(p, { logo, logoOnDark });
  const { kit: checked, warnings } = parseBrandKit(JSON.parse(JSON.stringify(kit)));
  const notes = [...warnings];
  if (!logo) notes.push('This profile has no primary logo, so the file has none.');
  return { text: JSON.stringify(checked, null, 2), notes };
}
