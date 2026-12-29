/** The profile's main logo as a PNG small enough for a document header (browser only). */
import type { BrandProfile } from './brandProfile';
import { canvasPng, cropCanvas, logoToCanvas, resolveLogo, variantPalette } from './logoArt';
import { MAX_DOCUMENT_LOGO_BYTES } from './documentBranding';
import { normalizeLogo } from '../logoStudio';
import type { LogoSet } from './brandProfile';

/**
 * True when the profile's logo is only the starter every new profile gets (its first name and the
 * sample tagline). That is not the business's logo, so it is never put on a document.
 */
export function isStarterLogo(set: LogoSet): boolean {
  if (Object.keys(set.sources).length || Object.keys(set.overrides).length || !set.design) return false;
  return JSON.stringify(normalizeLogo(set.design)) === JSON.stringify(normalizeLogo({ name: set.design.name }));
}

export async function profileLogoPng(p: BrandProfile): Promise<string | null> {
  return (await profileDocumentLogo(p))?.url ?? null;
}

/**
 * The same logo, and whether it spells out the name: the horizontal logo is the symbol with the
 * name beside it; the symbol on its own does not.
 */
export async function profileDocumentLogo(p: BrandProfile): Promise<{ url: string; includesName: boolean } | null> {
  const palette = variantPalette(p);
  const set = p.logos.primary;
  if (isStarterLogo(set)) return null;
  const wide = resolveLogo(set, 'horizontal', 'colour', palette);
  const src = wide ?? resolveLogo(set, 'symbol', 'colour', palette);
  if (!src) return null;
  for (const width of [900, 600, 400, 260]) {
    const url = canvasPng(cropCanvas(await logoToCanvas(src, width, palette)));
    // Base64 is about 4/3 of the file size.
    if (url.length * 0.75 <= MAX_DOCUMENT_LOGO_BYTES) return { url, includesName: Boolean(wide) };
  }
  return null;
}
