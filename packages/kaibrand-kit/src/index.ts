/**
 * KaiBrand Kit: the one file format KaiHub apps use to share a company's brand.
 *
 * KaiWriter's Brand Studio writes it (Brand profile ▸ Share with KaiHub apps); KaiInvoice,
 * KaiNotes and others read it. A file is plain JSON, made on the person's device and opened by
 * them in another app, so nothing is uploaded to a shared server. Readers must check every file
 * with `parseBrandKit` before using it: the file comes from outside the app.
 *
 * No dependencies, no network, no DOM.
 */

export const KAIBRAND_FORMAT = 'kaihub-brand-kit';
export const KAIBRAND_VERSION = 1;
export const KAIBRAND_EXTENSION = '.kaibrand.json';
/** Largest logo accepted, in bytes once decoded (KaiInvoice stores logos up to 800 KB). */
export const MAX_LOGO_BYTES = 800_000;
/** Largest whole file accepted, in characters. */
export const MAX_FILE_CHARS = 1_400_000;

export type ColourRole = 'primary' | 'secondary' | 'accent' | 'text' | 'background' | 'other';
export interface KitColour { name: string; hex: string; role: ColourRole }
export interface KitFont { family: string; weight: number }
export interface KitLogo {
  /** A PNG, JPEG or WebP image as a base64 data URL (SVG is not accepted: it can carry scripts). */
  dataUrl: string;
  width: number;
  height: number;
}
export interface KitCompany {
  name: string;
  tradingName: string;
  tagline: string;
  /** The full postal address, one line per part. */
  address: string;
  phone: string;
  email: string;
  website: string;
  vatNumber: string;
  companyNumber: string;
}
export interface BrandKit {
  format: typeof KAIBRAND_FORMAT;
  version: number;
  /** The brand profile's name, e.g. "Prowire". */
  name: string;
  /** When the file was made (milliseconds since 1970) and by which app. */
  createdAt: number;
  createdBy: string;
  company: KitCompany;
  colours: KitColour[];
  fonts: { heading: KitFont | null; body: KitFont | null };
  logo: KitLogo | null;
  /** Logo for dark backgrounds, if the brand has one. */
  logoOnDark: KitLogo | null;
}

const ROLES: ColourRole[] = ['primary', 'secondary', 'accent', 'text', 'background', 'other'];
const LIMIT = { name: 80, line: 160, address: 400, colours: 24 };

/** Plain text only: no control characters (new lines kept where allowed), trimmed, limited. */
export function cleanText(v: unknown, max: number, multiline = false): string {
  if (typeof v !== 'string') return '';
  const s = multiline ? v.replace(/\r\n?/g, '\n').replace(/\p{Cc}/gu, (ch) => (ch === '\n' ? ch : '')) : v.replace(/\p{Cc}/gu, ' ');
  return s.replace(/[<>]/g, '').trim().slice(0, max);
}
const cleanEmail = (v: unknown) => { const s = cleanText(v, 254); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : ''; };
const cleanUrl = (v: unknown) => {
  const s = cleanText(v, 300);
  if (!s) return '';
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(withScheme) ? withScheme : '';
};
const cleanHex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toUpperCase() : null);
const cleanFamily = (v: unknown) => cleanText(v, LIMIT.name).replace(/["';{}\\]/g, '');

/** Bytes in a base64 data URL's payload. */
export function dataUrlBytes(dataUrl: string): number {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

function cleanLogo(v: unknown, warn: (m: string) => void, label: string): KitLogo | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const url = typeof o.dataUrl === 'string' ? o.dataUrl : '';
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(url)) {
    if (url) warn(`The ${label} is not a PNG, JPEG or WebP image, so it was left out.`);
    return null;
  }
  if (dataUrlBytes(url) > MAX_LOGO_BYTES) { warn(`The ${label} is larger than ${Math.round(MAX_LOGO_BYTES / 1000)} KB, so it was left out.`); return null; }
  const dim = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(1, Math.min(10000, Math.round(n))) : 0);
  return { dataUrl: url, width: dim(o.width), height: dim(o.height) };
}

/**
 * Checks a KaiBrand Kit file (text or parsed JSON) and returns a clean copy. Anything unknown is
 * dropped; text is plain and limited in length. Throws with a plain message when the file is not
 * a KaiBrand Kit at all, or is from a newer version this reader cannot understand.
 */
export function parseBrandKit(input: unknown): { kit: BrandKit; warnings: string[] } {
  let v = input;
  if (typeof v === 'string') {
    if (v.length > MAX_FILE_CHARS) throw new Error('This file is too large to be a KaiBrand Kit.');
    try { v = JSON.parse(v); } catch { throw new Error('This file is not a KaiBrand Kit (it is not readable JSON).'); }
  }
  if (!v || typeof v !== 'object' || (v as Record<string, unknown>).format !== KAIBRAND_FORMAT) throw new Error('This file is not a KaiBrand Kit.');
  const o = v as Record<string, unknown>;
  const version = Number(o.version);
  if (!Number.isInteger(version) || version < 1) throw new Error('This KaiBrand Kit has no valid version.');
  if (version > KAIBRAND_VERSION) throw new Error('This KaiBrand Kit was made by a newer app. Update this app to open it.');
  const warnings: string[] = [];
  const c = (o.company && typeof o.company === 'object' ? o.company : {}) as Record<string, unknown>;
  const company: KitCompany = {
    name: cleanText(c.name, LIMIT.line), tradingName: cleanText(c.tradingName, LIMIT.line), tagline: cleanText(c.tagline, LIMIT.line),
    address: cleanText(c.address, LIMIT.address, true), phone: cleanText(c.phone, 40).replace(/[^\d+()\-.\s]/g, ''), email: cleanEmail(c.email),
    website: cleanUrl(c.website), vatNumber: cleanText(c.vatNumber, 30), companyNumber: cleanText(c.companyNumber, 30),
  };
  if (typeof c.email === 'string' && c.email.trim() && !company.email) warnings.push('The e-mail address was not valid, so it was left out.');
  if (typeof c.website === 'string' && c.website.trim() && !company.website) warnings.push('The website address was not valid, so it was left out.');
  const colours: KitColour[] = [];
  for (const raw of Array.isArray(o.colours) ? o.colours.slice(0, LIMIT.colours) : []) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const hex = cleanHex(r.hex);
    if (!hex) continue;
    colours.push({ name: cleanText(r.name, LIMIT.name) || hex, hex, role: ROLES.includes(r.role as ColourRole) ? r.role as ColourRole : 'other' });
  }
  const font = (f: unknown): KitFont | null => {
    if (!f || typeof f !== 'object') return null;
    const r = f as Record<string, unknown>;
    const family = cleanFamily(r.family);
    if (!family) return null;
    const w = Number(r.weight);
    return { family, weight: Number.isFinite(w) ? Math.max(100, Math.min(900, Math.round(w / 100) * 100)) : 400 };
  };
  const fonts = (o.fonts && typeof o.fonts === 'object' ? o.fonts : {}) as Record<string, unknown>;
  const kit: BrandKit = {
    format: KAIBRAND_FORMAT, version,
    name: cleanText(o.name, LIMIT.name) || company.name || 'Brand',
    createdAt: typeof o.createdAt === 'number' && Number.isFinite(o.createdAt) ? o.createdAt : 0,
    createdBy: cleanText(o.createdBy, LIMIT.name),
    company, colours,
    fonts: { heading: font(fonts.heading), body: font(fonts.body) },
    logo: cleanLogo(o.logo, (m) => warnings.push(m), 'logo'),
    logoOnDark: cleanLogo(o.logoOnDark, (m) => warnings.push(m), 'logo for dark backgrounds'),
  };
  return { kit, warnings };
}

/** The brand's main colour (the one marked primary, else the first). */
export const primaryColour = (kit: BrandKit): string | null => (kit.colours.find((c) => c.role === 'primary') ?? kit.colours[0])?.hex ?? null;

const UK_POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i;
/**
 * Splits a written address into street lines, town and postcode, as invoice forms ask for them.
 * Works for UK addresses ("12 High St, Leeds LS1 4AB" or one part per line); anything it cannot
 * place stays in the street lines, so nothing is lost.
 */
export function splitAddress(address: string): { street: string; city: string; postcode: string } {
  let parts = address.split(/\n|,/).map((p) => p.trim()).filter(Boolean);
  let postcode = '';
  for (let i = parts.length - 1; i >= 0 && !postcode; i--) {
    const m = UK_POSTCODE.exec(parts[i]);
    if (!m) continue;
    postcode = m[1].toUpperCase().replace(/\s*(\d[A-Z]{2})$/, ' $1');
    const rest = parts[i].replace(m[0], '').trim();
    parts = [...parts.slice(0, i), ...(rest ? [rest] : []), ...parts.slice(i + 1)];
  }
  // Country names at the end are not a town.
  if (parts.length > 1 && /^(uk|united kingdom|england|scotland|wales|northern ireland|gb|great britain)$/i.test(parts[parts.length - 1])) parts = parts.slice(0, -1);
  const city = parts.length > 1 ? parts[parts.length - 1] : '';
  const street = (city ? parts.slice(0, -1) : parts).join(', ');
  return { street, city, postcode };
}
