/**
 * Brand profiles: everything a company's identity needs in one place — logos and their
 * variations, colours, typography, company and contact details, social links, imagery,
 * guidelines and reusable templates. Profiles are stored on this device only.
 */
import { normalizeLogo, type LogoDesign } from '../logoStudio';

export type LogoLayout = 'horizontal' | 'stacked' | 'symbol';
export type LogoVariant = 'colour' | 'light' | 'dark' | 'mono' | 'white' | 'black';
export type LogoRole = 'primary' | 'secondary';
export const LOGO_LAYOUTS: Array<{ id: LogoLayout; label: string }> = [
  { id: 'horizontal', label: 'Horizontal' },
  { id: 'stacked', label: 'Stacked' },
  { id: 'symbol', label: 'Symbol only' },
];
export const LOGO_VARIANTS: Array<{ id: LogoVariant; label: string; note: string }> = [
  { id: 'colour', label: 'Full colour', note: 'Your logo as designed.' },
  { id: 'light', label: 'Light', note: 'For dark backgrounds: dark parts become white.' },
  { id: 'dark', label: 'Dark', note: 'For light backgrounds: very light parts become your dark brand colour.' },
  { id: 'mono', label: 'Monochrome', note: 'One brand colour throughout.' },
  { id: 'white', label: 'White', note: 'All white, for photos and dark backgrounds.' },
  { id: 'black', label: 'Black', note: 'All black, for single-colour printing.' },
];

/** A logo file: SVG text, or a PNG data URL (a PDF upload keeps its original file too). */
export interface LogoSource {
  kind: 'svg' | 'png' | 'pdf';
  /** SVG markup for kind svg; a PNG data URL otherwise (a PDF's first page, drawn). */
  data: string;
  /** The original PDF file as a data URL, for kind pdf. */
  pdf?: string;
  width: number;
  height: number;
  name: string;
}
export interface LogoSet {
  /** Logo Designer settings this set is drawn from when a layout has no uploaded file. */
  design: LogoDesign | null;
  sources: Partial<Record<LogoLayout, LogoSource>>;
  /** A file the user supplied for one variation instead of the generated one. */
  overrides: Partial<Record<string, LogoSource>>;
}
export type ColourRole = 'primary' | 'secondary' | 'accent' | 'neutral' | 'background' | 'text';
export interface BrandColour {
  id: string;
  name: string;
  hex: string;
  role: ColourRole;
  /** Exact CMYK for print, 0–100 each; worked out from the HEX value when not set. */
  cmyk?: [number, number, number, number];
  /** A spot colour reference such as a Pantone name, for information only. */
  spot?: string;
}
export interface FontSpec {
  family: string;
  weight: number;
  style: 'normal' | 'italic';
  sizePt: number;
  lineHeight: number;
  letterSpacing: number;
  transform: 'none' | 'uppercase';
}
export interface Contact { id: string; name: string; role: string; email: string; phone: string }
export interface SocialLink { id: string; platform: string; handle: string; url: string }
export interface BrandImage { id: string; name: string; data: string; width: number; height: number; tags: string; kind: 'photo' | 'graphic' | 'pattern' | 'icon' }
export interface BrandTemplate { id: string; name: string; kind: 'design' | 'document'; designId?: string; document?: string; updatedAt: number }
export interface BrandGuidelines {
  mission: string;
  values: string;
  voice: string;
  logoUsage: string;
  clearSpace: string;
  minimumSizeMm: number;
  dos: string;
  donts: string;
  imageryStyle: string;
}
export interface CompanyInfo {
  legalName: string;
  tradingName: string;
  tagline: string;
  description: string;
  industry: string;
  registration: string;
  vat: string;
  address: string;
  phone: string;
  email: string;
  website: string;
}
export interface BrandProfile {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  logos: Record<LogoRole, LogoSet>;
  colours: BrandColour[];
  typography: { heading: FontSpec; body: FontSpec; accent: FontSpec };
  company: CompanyInfo;
  contacts: Contact[];
  social: SocialLink[];
  imagery: BrandImage[];
  guidelines: BrandGuidelines;
  templates: BrandTemplate[];
  /** Set when this copy came from a team file: when that file was saved, by whom, and when it was opened here. */
  teamFile?: { publishedAt: number; importedAt: number; publisher: string };
}

export const SOCIAL_PLATFORMS = ['Website', 'LinkedIn', 'Instagram', 'Facebook', 'X', 'YouTube', 'TikTok', 'Threads', 'Pinterest', 'WhatsApp', 'Other'];
export const BRAND_FONTS = ['Inter', 'Arimo', 'Tinos', 'Cousine', 'Carlito', 'Caladea', 'Arial', 'Georgia', 'Helvetica', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Garamond', 'Futura', 'Gill Sans', 'Avenir Next'];
/** Families bundled with KaiWriter, so they look the same everywhere and can go into PDFs. */
export const BUNDLED_FONTS = ['Inter', 'Arimo', 'Tinos', 'Cousine', 'Carlito', 'Caladea'];
export const LIMITS = { profiles: 50, colours: 24, contacts: 30, social: 20, imagery: 40, templates: 60, imageBytes: 4_000_000, logoBytes: 4_000_000, text: 4000 };

export const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
const font = (family: string, weight: number, sizePt: number, lineHeight: number, extra: Partial<FontSpec> = {}): FontSpec =>
  ({ family, weight, style: 'normal', sizePt, lineHeight, letterSpacing: 0, transform: 'none', ...extra });

export function emptyLogoSet(design: LogoDesign | null = null): LogoSet {
  return { design, sources: {}, overrides: {} };
}

export function newBrandProfile(name = 'New brand'): BrandProfile {
  const now = Date.now();
  const design = normalizeLogo({ name: name.slice(0, 45) });
  return {
    id: newId(), name, createdAt: now, updatedAt: now,
    logos: { primary: emptyLogoSet(design), secondary: emptyLogoSet(null) },
    colours: [
      { id: newId(), name: 'Brand navy', hex: '#162C43', role: 'primary' },
      { id: newId(), name: 'Brand gold', hex: '#B68C40', role: 'secondary' },
      { id: newId(), name: 'Ink', hex: '#111111', role: 'text' },
      { id: newId(), name: 'Paper', hex: '#FFFFFF', role: 'background' },
    ],
    typography: {
      heading: font('Inter', 700, 28, 1.15),
      body: font('Inter', 400, 11, 1.45),
      accent: font('Inter', 600, 9, 1.3, { letterSpacing: 1.5, transform: 'uppercase' }),
    },
    company: { legalName: '', tradingName: name, tagline: '', description: '', industry: '', registration: '', vat: '', address: '', phone: '', email: '', website: '' },
    contacts: [], social: [], imagery: [], templates: [],
    guidelines: {
      mission: '', values: '', voice: '',
      logoUsage: 'Use the full-colour logo on white or light backgrounds and the light version on dark backgrounds. Never stretch, recolour, rotate or add effects to the logo.',
      clearSpace: 'Keep clear space around the logo equal to the height of its symbol.',
      minimumSizeMm: 20, dos: '', donts: '', imageryStyle: '',
    },
  };
}

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const arr = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);
export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const DATA_PDF = /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/;

export function normalizeFont(v: unknown, fallback: FontSpec): FontSpec {
  const f = (v && typeof v === 'object' ? v : {}) as Partial<FontSpec>;
  return {
    family: str(f.family, 80).replace(/[^\w .'-]/g, '').trim() || fallback.family,
    weight: Math.round(num(f.weight, 100, 900, fallback.weight) / 100) * 100,
    style: f.style === 'italic' ? 'italic' : 'normal',
    sizePt: num(f.sizePt, 4, 200, fallback.sizePt),
    lineHeight: num(f.lineHeight, 0.8, 3, fallback.lineHeight),
    letterSpacing: num(f.letterSpacing, -5, 30, fallback.letterSpacing),
    transform: f.transform === 'uppercase' ? 'uppercase' : 'none',
  };
}

export function normalizeLogoSource(v: unknown): LogoSource | null {
  if (!v || typeof v !== 'object') return null;
  const s = v as Partial<LogoSource>;
  const kind = s.kind === 'svg' || s.kind === 'png' || s.kind === 'pdf' ? s.kind : null;
  if (!kind || typeof s.data !== 'string' || s.data.length > LIMITS.logoBytes * 1.4) return null;
  if (kind === 'svg' ? !/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(s.data) : !DATA_IMAGE.test(s.data)) return null;
  const pdf = kind === 'pdf' && typeof s.pdf === 'string' && DATA_PDF.test(s.pdf) && s.pdf.length < LIMITS.logoBytes * 1.4 ? s.pdf : undefined;
  return { kind, data: s.data, ...(pdf ? { pdf } : {}), width: num(s.width, 1, 20000, 1000), height: num(s.height, 1, 20000, 600), name: str(s.name, 120) || 'Logo' };
}

function normalizeLogoSet(v: unknown, design: LogoDesign | null): LogoSet {
  const s = (v && typeof v === 'object' ? v : {}) as Partial<LogoSet>;
  const sources: LogoSet['sources'] = {};
  for (const { id } of LOGO_LAYOUTS) {
    const src = normalizeLogoSource((s.sources as Record<string, unknown> | undefined)?.[id]);
    if (src) sources[id] = src;
  }
  const overrides: LogoSet['overrides'] = {};
  for (const [key, val] of Object.entries((s.overrides ?? {}) as Record<string, unknown>).slice(0, 36)) {
    const [layout, variant] = key.split(':');
    if (!LOGO_LAYOUTS.some((l) => l.id === layout) || !LOGO_VARIANTS.some((x) => x.id === variant)) continue;
    const src = normalizeLogoSource(val);
    if (src) overrides[key] = src;
  }
  return { design: s.design && typeof s.design === 'object' ? normalizeLogo(s.design) : design, sources, overrides };
}

/** Makes any stored or restored value a safe, complete profile. */
export function normalizeBrandProfile(v: unknown): BrandProfile {
  const p = (v && typeof v === 'object' ? v : {}) as Partial<BrandProfile>;
  const base = newBrandProfile(str(p.name, 80) || 'Brand');
  const colourRoles: ColourRole[] = ['primary', 'secondary', 'accent', 'neutral', 'background', 'text'];
  const company = (p.company && typeof p.company === 'object' ? p.company : {}) as Partial<CompanyInfo>;
  const g = (p.guidelines && typeof p.guidelines === 'object' ? p.guidelines : {}) as Partial<BrandGuidelines>;
  const t = (p.typography && typeof p.typography === 'object' ? p.typography : {}) as Partial<BrandProfile['typography']>;
  const logos = (p.logos && typeof p.logos === 'object' ? p.logos : {}) as Partial<BrandProfile['logos']>;
  const id = typeof p.id === 'string' && /^[\w-]{1,64}$/.test(p.id) ? p.id : base.id;
  return {
    id,
    name: base.name,
    createdAt: num(p.createdAt, 0, 1e14, base.createdAt),
    updatedAt: num(p.updatedAt, 0, 1e14, base.updatedAt),
    logos: { primary: normalizeLogoSet(logos.primary, null), secondary: normalizeLogoSet(logos.secondary, null) },
    colours: arr(p.colours, LIMITS.colours).filter((c) => c && isHex(c.hex)).map((c) => ({
      id: str(c.id, 64) || newId(),
      name: str(c.name, 60) || c.hex.toUpperCase(),
      hex: c.hex.toUpperCase(),
      role: colourRoles.includes(c.role) ? c.role : 'accent',
      ...(Array.isArray(c.cmyk) && c.cmyk.length === 4 && c.cmyk.every((n: unknown) => Number.isFinite(Number(n)))
        ? { cmyk: c.cmyk.map((n: unknown) => num(n, 0, 100, 0)) as BrandColour['cmyk'] } : {}),
      ...(str(c.spot, 60) ? { spot: str(c.spot, 60) } : {}),
    })),
    typography: {
      heading: normalizeFont(t.heading, base.typography.heading),
      body: normalizeFont(t.body, base.typography.body),
      accent: normalizeFont(t.accent, base.typography.accent),
    },
    company: Object.fromEntries(Object.keys(base.company).map((k) => [k, str((company as Record<string, unknown>)[k], k === 'description' || k === 'address' ? 1000 : 200)])) as unknown as CompanyInfo,
    contacts: arr(p.contacts, LIMITS.contacts).filter(Boolean).map((c) => ({ id: str(c.id, 64) || newId(), name: str(c.name, 100), role: str(c.role, 100), email: str(c.email, 160), phone: str(c.phone, 60) })),
    social: arr(p.social, LIMITS.social).filter(Boolean).map((s) => ({ id: str(s.id, 64) || newId(), platform: str(s.platform, 40) || 'Other', handle: str(s.handle, 100), url: safeUrl(s.url) })),
    imagery: arr(p.imagery, LIMITS.imagery).filter((i) => i && typeof i.data === 'string' && DATA_IMAGE.test(i.data) && i.data.length < LIMITS.imageBytes * 1.4).map((i) => ({
      id: str(i.id, 64) || newId(), name: str(i.name, 120) || 'Image', data: i.data, width: num(i.width, 1, 20000, 100), height: num(i.height, 1, 20000, 100), tags: str(i.tags, 200),
      kind: (['photo', 'graphic', 'pattern', 'icon'] as const).includes(i.kind) ? i.kind : 'photo',
    })),
    guidelines: {
      mission: str(g.mission, LIMITS.text), values: str(g.values, LIMITS.text), voice: str(g.voice, LIMITS.text),
      logoUsage: typeof g.logoUsage === 'string' ? str(g.logoUsage, LIMITS.text) : base.guidelines.logoUsage,
      clearSpace: typeof g.clearSpace === 'string' ? str(g.clearSpace, LIMITS.text) : base.guidelines.clearSpace,
      minimumSizeMm: num(g.minimumSizeMm, 3, 500, 20), dos: str(g.dos, LIMITS.text), donts: str(g.donts, LIMITS.text), imageryStyle: str(g.imageryStyle, LIMITS.text),
    },
    templates: arr(p.templates, LIMITS.templates).filter((t2) => t2 && (t2.kind === 'design' || t2.kind === 'document')).map((t2) => ({
      id: str(t2.id, 64) || newId(), name: str(t2.name, 120) || 'Template', kind: t2.kind,
      ...(typeof t2.designId === 'string' ? { designId: str(t2.designId, 64) } : {}),
      ...(typeof t2.document === 'string' && t2.document.length < 2_000_000 ? { document: t2.document } : {}),
      updatedAt: num(t2.updatedAt, 0, 1e14, Date.now()),
    })),
    ...(p.teamFile && typeof p.teamFile === 'object' ? { teamFile: { publishedAt: num(p.teamFile.publishedAt, 0, 1e14, 0), importedAt: num(p.teamFile.importedAt, 0, 1e14, 0), publisher: str(p.teamFile.publisher, 100) } } : {}),
  };
}

/** Only http(s) and mailto links; anything else is dropped. */
export function safeUrl(v: unknown): string {
  const s = str(v, 400).trim();
  if (!s) return '';
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:' ? u.href : '';
  } catch { return ''; }
}

/** The colour used for a role, falling back sensibly. */
export function brandColour(p: BrandProfile, role: ColourRole, fallback = '#162C43'): string {
  return p.colours.find((c) => c.role === role)?.hex ?? (role === 'secondary' ? p.colours.find((c) => c.role === 'accent')?.hex : undefined) ?? p.colours[0]?.hex ?? fallback;
}

/** CMYK (0–100) for a colour: the exact value the brand set, or a plain conversion. */
export function colourCmyk(c: Pick<BrandColour, 'hex' | 'cmyk'>): [number, number, number, number] {
  if (c.cmyk) return c.cmyk;
  return rgbToCmyk(hexToRgb(c.hex));
}
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
/** A device-independent RGB → CMYK conversion (no colour profile); good for a starting point. */
export function rgbToCmyk([r, g, b]: [number, number, number]): [number, number, number, number] {
  const rr = r / 255, gg = g / 255, bb = b / 255;
  const k = 1 - Math.max(rr, gg, bb);
  if (k >= 0.999) return [0, 0, 0, 100];
  const c = (1 - rr - k) / (1 - k), m = (1 - gg - k) / (1 - k), y = (1 - bb - k) / (1 - k);
  return [c, m, y, k].map((n) => Math.round(n * 100)) as [number, number, number, number];
}
export function cmykToRgb([c, m, y, k]: [number, number, number, number]): [number, number, number] {
  return [c, m, y].map((n) => Math.round(255 * (1 - n / 100) * (1 - k / 100))) as [number, number, number];
}
/** WCAG relative luminance, 0–1. */
export function luminance([r, g, b]: [number, number, number]): number {
  const f = (n: number) => { const s = n / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
/** WCAG contrast ratio between two colours, 1–21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(hexToRgb(a)), lb = luminance(hexToRgb(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
