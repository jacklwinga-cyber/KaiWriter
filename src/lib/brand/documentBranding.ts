/**
 * A Brand Studio profile as a document's branding: company name, contact line, brand colour and
 * logo, so letters, quotations and reports use the same brand as presentations and designs.
 */
import type { DocumentBranding } from '../branding';
import type { BrandProfile } from './brandProfile';

/** The largest logo a document keeps (the branding window and saved files share this limit). */
export const MAX_DOCUMENT_LOGO_BYTES = 512_000;

/** Name, contact line and colour from the profile. Nothing is made up: empty fields are left out. */
export function documentBrandingFromProfile(p: BrandProfile, logoDataUrl?: string, logoIncludesName = false): DocumentBranding {
  const c = p.company;
  const name = c.tradingName.trim() || c.legalName.trim() || p.name.trim();
  const address = c.address.split(/\s*\n\s*/).map((s) => s.trim()).filter(Boolean).join(', ');
  const line = [address, c.phone, c.email, c.website].map((s) => s.trim()).filter(Boolean).join(' · ');
  const colour = (p.colours.find((x) => x.role === 'primary') ?? p.colours[0])?.hex;
  return {
    companyName: name || undefined,
    headerText: line || undefined,
    primaryColor: colour && /^#[0-9a-f]{6}$/i.test(colour) ? colour.toLowerCase() : undefined,
    logoDataUrl: logoDataUrl || undefined,
    ...(logoDataUrl && logoIncludesName ? { logoIncludesName: true } : {}),
  };
}

/** Width and height of a PNG or JPEG from its bytes, or null when they cannot be read. */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: v.getUint32(16), height: v.getUint32(20) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const marker = bytes[i + 1];
      const len = (bytes[i + 2] << 8) | bytes[i + 3];
      // Start-of-frame markers hold the size (C0–CF, except C4 DHT, C8 and CC DAC).
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
      }
      i += 2 + len;
    }
  }
  return null;
}

/** The logo's size in a document header: as large as fits in the box, never stretched. */
export function fitLogo(size: { width: number; height: number } | null, box = { width: 160, height: 40 }): { width: number; height: number } {
  if (!size || size.width <= 0 || size.height <= 0) return { width: box.height * 2, height: box.height };
  const k = Math.min(box.width / size.width, box.height / size.height);
  return { width: Math.max(1, Math.round(size.width * k)), height: Math.max(1, Math.round(size.height * k)) };
}
