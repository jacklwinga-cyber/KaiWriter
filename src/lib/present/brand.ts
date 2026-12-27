/**
 * A company's brand on a presentation, in one step: its colours and fonts as the theme, its name
 * in the footer, its logo in the corner (the version that suits the background), and a contact
 * slide. The brand comes from a Brand Studio profile or a KaiBrand Kit file (.kaibrand.json)
 * opened from another KaiHub app. Everything it changes can be undone with Ctrl+Z, and text the
 * person wrote in the footer is kept.
 */
import type { BrandKit } from '../../../packages/kaibrand-kit/src/index';
import { newId, type BrandProfile } from '../brand/brandProfile';
import type { TextNode } from '../design/model';
import { DEFAULT_MASTER, applyMaster, applyTheme, layoutSlide, themeFromBrand } from './layouts';
import { insertSlides, type Presentation, type Theme } from './model';

export interface BrandLogo { src: string; w: number; h: number }
export interface BrandLook {
  name: string;
  theme: Theme;
  logo: BrandLogo | null;
  logoOnDark: BrandLogo | null;
  /** Company name for the footer and contact slide. */
  company: string;
  tagline: string;
  contact: { phone: string; email: string; website: string; address: string };
}
const isText = (n: { type: string }): n is TextNode => n.type === 'text';
export type LogoChoice = 'auto' | 'colour' | 'dark' | 'none';
export const LOGO_CHOICES: Array<{ id: LogoChoice; label: string }> = [
  { id: 'auto', label: 'The logo that suits the background' },
  { id: 'colour', label: 'The colour logo' },
  { id: 'dark', label: 'The logo for dark backgrounds' },
  { id: 'none', label: 'No logo' },
];

/** True for a background dark enough to need the light (white) logo. */
export function isDark(hex: string): boolean {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.3;
}

export function brandLookFromProfile(b: BrandProfile, logos: { logo: BrandLogo | null; logoOnDark: BrandLogo | null }): BrandLook {
  const c = b.company;
  return {
    name: b.name, theme: themeFromBrand(b), ...logos,
    company: c.tradingName || c.legalName || b.name, tagline: c.tagline,
    contact: { phone: c.phone, email: c.email, website: c.website, address: c.address },
  };
}

/** A theme from a KaiBrand Kit's colours (by role) and fonts. */
export function themeFromKit(k: BrandKit): Theme {
  const c = (role: string, d: string) => k.colours.find((x) => x.role === role)?.hex ?? d;
  return {
    id: 'kit', name: (k.name || 'Brand').slice(0, 60), background: c('background', '#FFFFFF'), text: c('text', '#1F2933'), heading: c('primary', k.colours[0]?.hex ?? '#102A43'),
    accent: c('secondary', c('accent', '#2F6FED')), muted: c('other', '#7B8794'), headingFont: k.fonts.heading?.family || 'Inter', bodyFont: k.fonts.body?.family || 'Inter',
  };
}

export function brandLookFromKit(k: BrandKit): BrandLook {
  const logo = (l: BrandKit['logo']): BrandLogo | null => (l ? { src: l.dataUrl, w: l.width || 400, h: l.height || 200 } : null);
  return {
    name: k.name, theme: themeFromKit(k), logo: logo(k.logo), logoOnDark: logo(k.logoOnDark),
    company: k.company.tradingName || k.company.name || k.name, tagline: k.company.tagline,
    contact: { phone: k.company.phone, email: k.company.email, website: k.company.website, address: k.company.address },
  };
}

/** The logo to use on a background, or null when the brand has none (or "No logo" was chosen). */
export function pickLogo(look: BrandLook, choice: LogoChoice, background: string): BrandLogo | null {
  if (choice === 'none') return null;
  if (choice === 'colour') return look.logo ?? look.logoOnDark;
  if (choice === 'dark') return look.logoOnDark ?? look.logo;
  return (isDark(background) ? look.logoOnDark : look.logo) ?? look.logo ?? look.logoOnDark;
}

/**
 * The brand applied to the whole presentation, or to some slides (ids): their theme becomes the
 * brand's. The footer and logo are on every slide, so they are set whatever the scope: the
 * company name goes in the footer only when the footer is empty, so a footer someone wrote stays.
 */
export function applyBrandLook(p: Presentation, look: BrandLook, options: { ids?: string[]; logo?: LogoChoice } = {}): Presentation {
  const themed = applyTheme(p, look.theme, options.ids);
  const master = themed.master ?? DEFAULT_MASTER;
  const logo = pickLogo(look, options.logo ?? 'auto', look.theme.background);
  const footer = master.footer.trim() ? master.footer : look.company;
  return applyMaster({
    ...themed,
    master: {
      ...master, footer, showFooter: master.showFooter || Boolean(footer.trim()),
      ...(logo ? { logo: logo.src, logoW: logo.w, logoH: logo.h, showLogo: true } : options.logo === 'none' ? { showLogo: false } : {}),
    },
  });
}

/** A closing slide with the company's contact details and tagline, after the last slide. */
export function addContactSlide(p: Presentation, look: BrandLook): { presentation: Presentation; id: string } | null {
  const { phone, email, website, address } = look.contact;
  const lines = [phone && `Phone: ${phone}`, email && `E-mail: ${email}`, website && `Web: ${website.replace(/^https?:\/\//, '')}`, address && address.replace(/\n+/g, ', ')].filter(Boolean) as string[];
  if (!lines.length) return null;
  const s = layoutSlide(p, 'conclusion', 'Contact');
  const roles = s.meta.roles ?? {};
  const children = s.artboard.children.map((n) => {
    if (!isText(n)) return n;
    if (roles[n.id] === 'title') return { ...n, text: look.company ? `Contact ${look.company}` : 'Contact us' };
    if (roles[n.id] === 'body') return { ...n, text: lines.join('\n') };
    if (roles[n.id] === 'caption') return { ...n, text: look.tagline || ' ' };
    return n;
  });
  const artboard = { ...s.artboard, id: newId(), name: 'Contact', children };
  const last = p.deck.artboards[p.deck.artboards.length - 1]?.id ?? null;
  return { presentation: applyMaster(insertSlides(p, [{ artboard, meta: s.meta }], last)), id: artboard.id };
}
