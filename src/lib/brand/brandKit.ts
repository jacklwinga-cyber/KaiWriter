/**
 * Ready-made, fully editable designs built from a brand profile: matching stationery
 * (business cards, letterhead, compliments slip, envelope, e-mail signature) and
 * marketing pieces (flyer, posters, social posts, banners). Each piece is an artboard
 * of ordinary canvas objects, so everything can be moved, restyled or deleted.
 */
import { ARTBOARD_PRESETS, makeImage, makeShape, makeText, newArtboard, nextArtboardX, newDesign, type Artboard, type Design, type DesignNode, type TextNode } from '../design/model';
import { brandColour, contrastRatio, type BrandProfile } from './brandProfile';
import { ensureContrast } from './creative';

export interface KitImage { url: string; w: number; h: number }
export interface KitAssets {
  /** The logo in full colour, for light backgrounds. */
  logo: KitImage | null;
  /** The logo for dark backgrounds (light or white version). */
  logoLight: KitImage | null;
  /** The symbol on its own for dark backgrounds, if there is one. */
  symbolLight: KitImage | null;
  /** A brand pattern or graphic, used as a decorative panel. */
  graphic: KitImage | null;
}
export type KitKind = 'stationery' | 'marketing';
export type KitPiece = 'card-front' | 'card-back' | 'letterhead' | 'compliments' | 'envelope' | 'signature' | 'flyer' | 'poster' | 'instagram' | 'story' | 'linkedin' | 'banner' | 'email';
export const KIT_PIECES: Record<KitKind, Array<{ id: KitPiece; label: string }>> = {
  stationery: [
    { id: 'card-front', label: 'Business card (front)' }, { id: 'card-back', label: 'Business card (back)' }, { id: 'letterhead', label: 'Letterhead (A4)' },
    { id: 'compliments', label: 'Compliments slip (DL)' }, { id: 'envelope', label: 'DL envelope' }, { id: 'signature', label: 'E-mail signature' },
  ],
  marketing: [
    { id: 'flyer', label: 'Flyer (A5)' }, { id: 'poster', label: 'Poster (A3)' }, { id: 'instagram', label: 'Instagram post' }, { id: 'story', label: 'Story' },
    { id: 'linkedin', label: 'LinkedIn post' }, { id: 'banner', label: 'Web banner (300 × 250)' }, { id: 'email', label: 'E-mail header' },
  ],
};
const PRESET: Record<KitPiece, string> = {
  'card-front': 'card', 'card-back': 'card', letterhead: 'a4', compliments: 'dl', envelope: 'env-dl', signature: 'email',
  flyer: 'a5', poster: 'a3', instagram: 'ig', story: 'story', linkedin: 'li', banner: 'mrec', email: 'email',
};

interface Ctx {
  p: BrandProfile; a: KitAssets;
  primary: string; accent: string; secondary: string; secondaryText: string; accentOnPrimary: string; bg: string; ink: string; onPrimary: string;
  head: string; body: string; headWeight: number; headUpper: boolean;
  name: string; tagline: string; person: { name: string; role: string; email: string; phone: string } | null;
  phone: string; email: string; web: string; address: string; description: string;
  copy: Partial<import('./marketingCopy').KitCopy>;
}

/** A heading size that shrinks for longer wording, so it stays inside its box. */
const fitSize = (text: string, base: number, comfortable: number) => base * Math.min(1, Math.sqrt(comfortable / Math.max(1, text.length)));

function ctxOf(p: BrandProfile, a: KitAssets, copy: Partial<import('./marketingCopy').KitCopy> = {}): Ctx {
  const primary = brandColour(p, 'primary', '#162C43');
  const bg = brandColour(p, 'background', '#FFFFFF');
  const c = p.company;
  const person = p.contacts[0] ? { name: p.contacts[0].name, role: p.contacts[0].role, email: p.contacts[0].email || c.email, phone: p.contacts[0].phone || c.phone } : null;
  const accent = brandColour(p, 'accent', brandColour(p, 'secondary', '#B68C40'));
  const secondary = brandColour(p, 'secondary', brandColour(p, 'accent', '#B68C40'));
  return {
    p, a, primary, bg, accent, secondary,
    secondaryText: ensureContrast(secondary, bg, 4.5),
    accentOnPrimary: ensureContrast(accent, primary, 4.5),
    ink: brandColour(p, 'text', '#14202E'),
    onPrimary: contrastRatio('#FFFFFF', primary) >= 4.5 ? '#FFFFFF' : '#111111',
    head: p.typography.heading.family, body: p.typography.body.family, headWeight: p.typography.heading.weight, headUpper: p.typography.heading.transform === 'uppercase',
    name: c.tradingName || c.legalName || p.name, tagline: c.tagline, person,
    phone: c.phone, email: c.email, web: c.website.replace(/^https?:\/\//, '').replace(/\/$/, ''), address: c.address.replace(/\s*\n\s*/g, ', '),
    description: c.description,
    copy,
  };
}

type Style = Partial<TextNode>;
const txt = (x: Ctx, text: string, box: { x: number; y: number; w: number; h: number }, s: Style = {}): TextNode =>
  makeText(text, box, { fontFamily: x.body, colour: x.ink, fontSize: 10, ...s });
const heading = (x: Ctx, text: string, box: { x: number; y: number; w: number; h: number }, size: number, s: Style = {}): TextNode =>
  txt(x, text, box, { fontFamily: x.head, fontWeight: Math.max(600, x.headWeight), fontSize: size, lineHeight: 1.1, transform: x.headUpper ? 'uppercase' : 'none', ...s });

/** A logo placed inside a box, keeping its shape; falls back to the company name as text. */
function logoNode(x: Ctx, img: KitImage | null, box: { x: number; y: number; w: number; h: number }, align: 'left' | 'center' | 'right' = 'left', dark = false): DesignNode {
  if (!img) return heading(x, x.name, box, Math.min(box.h * 0.6, 28), { align, colour: dark ? '#FFFFFF' : x.primary });
  const k = Math.min(box.w / img.w, box.h / img.h);
  const w = img.w * k; const h = img.h * k;
  const left = align === 'left' ? box.x : align === 'right' ? box.x + box.w - w : box.x + (box.w - w) / 2;
  return makeImage(img.url, { x: left, y: box.y + (box.h - h) / 2, w, h }, img.w, img.h, `${x.name} logo`);
}
const rect = (box: { x: number; y: number; w: number; h: number }, fill: string, name: string) => ({ ...makeShape('rect', box, fill), name });
const lines = (...v: Array<string | false | null | undefined>) => v.filter((s): s is string => !!s && !!s.trim()).join('\n');
function graphicPanel(x: Ctx, box: { x: number; y: number; w: number; h: number }, opacity = 1): DesignNode | null {
  if (!x.a.graphic) return null;
  const n = makeImage(x.a.graphic.url, box, x.a.graphic.w, x.a.graphic.h, 'Brand graphic');
  return { ...n, fit: 'cover', opacity };
}

function build(piece: KitPiece, x: Ctx, ab: Artboard): DesignNode[] {
  const W = ab.w; const H = ab.h; const b = ab.bleed; const m = Math.max(ab.safe, Math.min(W, H) * 0.08);
  const full = { x: -b, y: -b, w: W + 2 * b, h: H + 2 * b };
  const contact = lines(x.phone && `T  ${x.phone}`, x.email && `E  ${x.email}`, x.web && `W  ${x.web}`);
  const out: Array<DesignNode | null> = [];
  switch (piece) {
    case 'card-front':
      out.push(logoNode(x, x.a.logo, { x: m, y: m, w: W * 0.5, h: H * 0.28 }));
      out.push(heading(x, x.person?.name || x.name, { x: m, y: H * 0.5, w: W - 2 * m, h: 13 }, 10.5, { colour: x.primary }));
      out.push(txt(x, x.person?.role || x.tagline, { x: m, y: H * 0.5 + 13, w: W - 2 * m, h: 10 }, { fontSize: 7, colour: x.secondaryText }));
      out.push(txt(x, lines(x.person?.phone || x.phone, x.person?.email || x.email, x.web), { x: m, y: H - m - 30, w: W - 2 * m, h: 30 }, { fontSize: 6.5, lineHeight: 1.4 }));
      out.push(rect({ x: W - 6, y: -b, w: 6 + b, h: H + 2 * b }, x.accent, 'Accent edge'));
      break;
    case 'card-back':
      out.push(rect(full, x.primary, 'Background'));
      out.push(graphicPanel(x, full, 0.18));
      out.push(logoNode(x, x.a.logoLight ?? x.a.symbolLight, { x: W * 0.2, y: H * 0.25, w: W * 0.6, h: H * 0.38 }, 'center', true));
      out.push(txt(x, x.tagline || x.web, { x: m, y: H * 0.72, w: W - 2 * m, h: 10 }, { fontSize: 6.5, align: 'center', colour: x.onPrimary, letterSpacing: 1, transform: 'uppercase' }));
      break;
    case 'letterhead':
      out.push(logoNode(x, x.a.logo, { x: m, y: m, w: W * 0.34, h: 48 }));
      out.push(txt(x, lines(x.address, contact), { x: W * 0.55, y: m, w: W * 0.45 - m, h: 54 }, { fontSize: 7.5, align: 'right', lineHeight: 1.45, colour: x.secondaryText }));
      out.push({ ...makeShape('line', { x: m, y: m + 66, w: W - 2 * m, h: 0 }, null, x.accent), strokeWidth: 1.2, name: 'Rule' });
      out.push(txt(x, 'Date\n\nRecipient name\nAddress line 1\nAddress line 2\n\nDear …,\n\nStart typing your letter here.', { x: m, y: m + 100, w: W - 2 * m, h: 220 }, { fontSize: 10.5, lineHeight: 1.5 }));
      out.push(rect({ x: -b, y: H - 32, w: W + 2 * b, h: 32 + b }, x.primary, 'Footer band'));
      out.push(txt(x, lines([x.p.company.legalName, x.p.company.registration && `Registered no. ${x.p.company.registration}`, x.p.company.vat && `VAT ${x.p.company.vat}`].filter(Boolean).join('  ·  ')), { x: m, y: H - 26, w: W - 2 * m, h: 10 }, { fontSize: 6.5, colour: x.onPrimary, align: 'center' }));
      break;
    case 'compliments':
      out.push(logoNode(x, x.a.logo, { x: m, y: m, w: W * 0.36, h: 40 }));
      out.push(heading(x, 'With compliments', { x: m, y: H * 0.45, w: W * 0.6, h: 24 }, 18, { colour: x.primary, italic: !x.headUpper }));
      out.push(txt(x, lines(x.address, contact), { x: W * 0.55, y: m, w: W * 0.45 - m, h: 54 }, { fontSize: 7, align: 'right', lineHeight: 1.45, colour: x.secondaryText }));
      out.push(rect({ x: -b, y: H - 8, w: W + 2 * b, h: 8 + b }, x.accent, 'Accent band'));
      break;
    case 'envelope':
      out.push(logoNode(x, x.a.logo, { x: 20, y: 18, w: 110, h: 30 }));
      out.push(txt(x, x.address ? `Return address: ${x.address}` : '', { x: 20, y: 50, w: 200, h: 20 }, { fontSize: 6.5, colour: x.secondaryText }));
      out.push(txt(x, 'Recipient name\nAddress line 1\nAddress line 2\nTown\nPOSTCODE', { x: W * 0.45, y: H * 0.45, w: W * 0.5, h: 70 }, { fontSize: 10, lineHeight: 1.35 }));
      break;
    case 'signature':
      out.push(rect({ x: 0, y: 0, w: 6, h: H }, x.accent, 'Accent bar'));
      out.push(logoNode(x, x.a.logo, { x: 22, y: H * 0.25, w: W * 0.3, h: H * 0.5 }));
      out.push(heading(x, x.person?.name || x.name, { x: W * 0.4, y: H * 0.18, w: W * 0.58, h: 22 }, 16, { colour: x.primary }));
      out.push(txt(x, x.person?.role || x.tagline, { x: W * 0.4, y: H * 0.18 + 22, w: W * 0.58, h: 14 }, { fontSize: 10, colour: x.secondaryText }));
      out.push(txt(x, lines(x.person?.phone || x.phone, x.person?.email || x.email, x.web), { x: W * 0.4, y: H * 0.52, w: W * 0.58, h: 44 }, { fontSize: 9.5, lineHeight: 1.45 }));
      break;
    case 'flyer': case 'poster': {
      const big = piece === 'poster' ? 1.42 : 1;
      out.push(rect({ x: -b, y: -b, w: W + 2 * b, h: H * 0.55 + b }, x.primary, 'Hero panel'));
      out.push(graphicPanel(x, { x: -b, y: -b, w: W + 2 * b, h: H * 0.55 + b }, 0.22));
      out.push(logoNode(x, x.a.logoLight, { x: m, y: m, w: W * 0.4, h: 34 * big }, 'left', true));
      out.push(heading(x, x.copy.headline || 'Your headline goes here', { x: m, y: H * 0.24, w: W - 2 * m, h: 80 * big }, fitSize(x.copy.headline || '', 30 * big, 34), { colour: x.onPrimary }));
      out.push(txt(x, x.copy.subline || x.tagline || 'A short supporting line', { x: m, y: H * 0.24 + 84 * big, w: W - 2 * m, h: 20 * big }, { fontSize: 12 * big, colour: x.accentOnPrimary, fontWeight: 600 }));
      out.push(txt(x, x.copy.body || x.description || 'Describe the offer, event or service in two or three short sentences. Keep it clear and specific.', { x: m, y: H * 0.6, w: W - 2 * m, h: 70 * big }, { fontSize: 11 * big, lineHeight: 1.45 }));
      const cta = x.copy.cta || 'Find out more';
      const bw = Math.min(W - 2 * m, Math.max(120, cta.length * 6 + 32) * big);
      out.push({ ...rect({ x: m, y: H * 0.6 + 82 * big, w: bw, h: 30 * big }, x.accent, 'Button'), radius: 15 * big });
      out.push(txt(x, cta, { x: m, y: H * 0.6 + 90 * big, w: bw, h: 16 * big }, { fontSize: 10 * big, align: 'center', fontWeight: 700, colour: contrastRatio('#FFFFFF', x.accent) >= 3 ? '#FFFFFF' : '#111111' }));
      out.push(txt(x, contact.replace(/\n/g, '    '), { x: m, y: H - m - 14 * big, w: W - 2 * m, h: 14 * big }, { fontSize: 8.5 * big, colour: x.secondaryText }));
      break;
    }
    case 'instagram': case 'story': case 'linkedin': {
      const tall = piece === 'story';
      out.push(rect(full, x.primary, 'Background'));
      out.push(graphicPanel(x, piece === 'linkedin' ? { x: W * 0.6, y: 0, w: W * 0.4, h: H } : { x: 0, y: H * (tall ? 0.62 : 0.66), w: W, h: H * (tall ? 0.38 : 0.34) }, 0.9));
      out.push(logoNode(x, x.a.logoLight, { x: m, y: m, w: W * 0.35, h: Math.min(W, H) * 0.09 }, 'left', true));
      const tw = piece === 'linkedin' ? W * 0.52 : W - 2 * m;
      out.push(heading(x, x.copy.social || 'Your message in a few bold words', { x: m, y: H * (tall ? 0.28 : 0.26), w: tw, h: H * 0.26 }, Math.round(fitSize(x.copy.social || '', Math.min(W, H) * 0.075, piece === 'linkedin' ? 22 : 32)), { colour: x.onPrimary }));
      out.push(txt(x, x.web || x.tagline, { x: m, y: H * (tall ? 0.52 : 0.55), w: tw, h: Math.min(W, H) * 0.05 }, { fontSize: Math.round(Math.min(W, H) * 0.032), colour: x.accentOnPrimary, fontWeight: 600 }));
      break;
    }
    case 'banner':
      out.push(rect(full, x.primary, 'Background'));
      out.push(logoNode(x, x.a.logoLight, { x: 16, y: 16, w: 120, h: 28 }, 'left', true));
      out.push(heading(x, x.copy.banner || 'Short, clear offer', { x: 16, y: 64, w: W - 32, h: 60 }, fitSize(x.copy.banner || '', 22, 30), { colour: x.onPrimary }));
      { const cta = x.copy.cta || 'Learn more'; const bw = Math.min(W - 32, Math.max(110, cta.length * 6.6 + 28));
      out.push({ ...rect({ x: 16, y: H - 56, w: bw, h: 30 }, x.accent, 'Button'), radius: 15 });
      out.push(txt(x, cta, { x: 16, y: H - 48, w: bw, h: 16 }, { fontSize: 11, align: 'center', fontWeight: 700, colour: contrastRatio('#FFFFFF', x.accent) >= 3 ? '#FFFFFF' : '#111111' })); }
      break;
    case 'email':
      out.push(rect(full, x.primary, 'Background'));
      out.push(graphicPanel(x, { x: W * 0.62, y: 0, w: W * 0.38, h: H }, 0.9));
      out.push(logoNode(x, x.a.logoLight, { x: 24, y: 24, w: W * 0.35, h: 34 }, 'left', true));
      out.push(heading(x, x.copy.newsletter || 'Newsletter title', { x: 24, y: H * 0.5, w: W * 0.55, h: 30 }, fitSize(x.copy.newsletter || '', 20, 20), { colour: x.onPrimary }));
      break;
  }
  return out.filter((n): n is DesignNode => !!n && !(n.type === 'text' && !n.text.trim()));
}

/** A new design holding the chosen pieces as side-by-side artboards. */
export function buildBrandKit(p: BrandProfile, kind: KitKind, assets: KitAssets, pieces: KitPiece[] = KIT_PIECES[kind].map((k) => k.id), copy: Partial<import('./marketingCopy').KitCopy> = {}): Design {
  const x = ctxOf(p, assets, copy);
  const d = newDesign(`${x.name} ${kind === 'stationery' ? 'stationery' : 'marketing kit'}`, p.id);
  d.artboards = [];
  for (const piece of pieces) {
    const preset = ARTBOARD_PRESETS.find((pr) => pr.id === PRESET[piece])!;
    const label = KIT_PIECES[kind].find((k) => k.id === piece)?.label ?? preset.label;
    const ab = newArtboard(preset, label, nextArtboardX(d));
    ab.background = ['card-back', 'instagram', 'story', 'linkedin', 'banner', 'email'].includes(piece) ? x.primary : x.bg;
    ab.children = build(piece, x, ab);
    d.artboards.push(ab);
  }
  return d;
}
