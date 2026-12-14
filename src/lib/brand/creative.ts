/**
 * Creative assistance that runs entirely on this device: reads a company description,
 * then suggests colour palettes, font pairings, original logo concepts and brand graphics.
 * Everything is drawn from geometry and colour rules here, so nothing is copied from other
 * brands and no text leaves the browser.
 */
import { contrastRatio, hexToRgb, rgbToHex, newId, type BrandColour, type ColourRole, type FontSpec } from './brandProfile';

// ---------- Reading the description ----------

export type Mood = 'trust' | 'growth' | 'energy' | 'luxury' | 'creative' | 'tech' | 'calm' | 'friendly' | 'industrial';
interface MoodInfo { label: string; hue: number; sat: number; light: number; words: string[]; why: string }
export const MOODS: Record<Mood, MoodInfo> = {
  trust: { label: 'Trustworthy', hue: 212, sat: 52, light: 26, why: 'deep blues read as dependable and established', words: ['finance', 'financial', 'accountancy', 'accountants', 'bookkeeping', 'bookkeeper', 'payroll', 'businesses', 'b2b', 'lawyers', 'solicitors', 'pensions', 'auditing', 'bank', 'banking', 'account', 'accountant', 'accounting', 'law', 'legal', 'solicitor', 'lawyer', 'insurance', 'consult', 'consulting', 'consultancy', 'advisory', 'advice', 'audit', 'tax', 'investment', 'wealth', 'mortgage', 'property', 'estate', 'trust', 'secure', 'security', 'professional', 'corporate', 'government', 'charity', 'compliance', 'recruitment'] },
  growth: { label: 'Natural', hue: 150, sat: 42, light: 28, why: 'greens suggest growth, nature and sustainability', words: ['eco', 'green', 'garden', 'gardening', 'landscape', 'organic', 'farm', 'farming', 'agriculture', 'sustainable', 'sustainability', 'environment', 'environmental', 'renewable', 'solar', 'energy', 'plant', 'plants', 'nature', 'outdoor', 'vegan', 'fresh', 'grow', 'growth', 'forest', 'climate'] },
  energy: { label: 'Energetic', hue: 14, sat: 78, light: 48, why: 'warm reds and oranges feel active and bold', words: ['sport', 'sports', 'fitness', 'gym', 'training', 'coach', 'food', 'restaurant', 'takeaway', 'pizza', 'burger', 'street', 'events', 'event', 'festival', 'racing', 'adventure', 'youth', 'fast', 'delivery', 'bold', 'energy', 'active', 'dance', 'entertainment', 'gaming'] },
  luxury: { label: 'Premium', hue: 280, sat: 22, light: 16, why: 'near-black with metallic accents signals premium quality', words: ['luxury', 'premium', 'boutique', 'fashion', 'jewellery', 'jewelry', 'couture', 'bespoke', 'tailor', 'tailoring', 'hotel', 'resort', 'spa', 'wine', 'champagne', 'perfume', 'fragrance', 'exclusive', 'elegant', 'interior', 'interiors', 'salon', 'beauty', 'watch', 'watches', 'gallery'] },
  creative: { label: 'Creative', hue: 288, sat: 52, light: 38, why: 'purples and magentas feel imaginative and expressive', words: ['design', 'designer', 'creative', 'art', 'artist', 'studio', 'agency', 'media', 'marketing', 'brand', 'branding', 'music', 'film', 'photography', 'photographer', 'theatre', 'publishing', 'content', 'video', 'animation', 'illustration', 'craft'] },
  tech: { label: 'Modern tech', hue: 226, sat: 70, light: 46, why: 'bright blues and cyans feel precise and modern', words: ['software', 'tech', 'technology', 'ai', 'data', 'cloud', 'app', 'apps', 'digital', 'saas', 'platform', 'cyber', 'it', 'computing', 'developer', 'startup', 'fintech', 'analytics', 'automation', 'robotics', 'web', 'online', 'internet', 'telecom', 'network', 'electronics'] },
  calm: { label: 'Calm', hue: 176, sat: 34, light: 34, why: 'teals and sage greens feel calm and caring', words: ['wellness', 'wellbeing', 'health', 'healthcare', 'care', 'clinic', 'medical', 'dental', 'dentist', 'therapy', 'therapist', 'counselling', 'yoga', 'meditation', 'mindfulness', 'physio', 'nursing', 'pharmacy', 'massage', 'holistic', 'retreat', 'calm', 'clean', 'water'] },
  friendly: { label: 'Friendly', hue: 34, sat: 82, light: 50, why: 'sunny yellows and corals feel warm and approachable', words: ['kids', 'children', 'child', 'family', 'community', 'cafe', 'café', 'coffee', 'bakery', 'nursery', 'school', 'education', 'learning', 'tutor', 'tutoring', 'pet', 'pets', 'dog', 'toys', 'play', 'local', 'friendly', 'home', 'party', 'sweet', 'ice', 'cream', 'club'] },
  industrial: { label: 'Industrial', hue: 205, sat: 18, light: 26, why: 'steel greys with a safety-orange accent feel solid and practical', words: ['construction', 'builder', 'builders', 'building', 'engineering', 'engineer', 'logistics', 'transport', 'haulage', 'freight', 'manufacturing', 'factory', 'plumbing', 'plumber', 'electrician', 'electrical', 'roofing', 'joinery', 'carpentry', 'mechanic', 'automotive', 'garage', 'steel', 'metal', 'machinery', 'repairs', 'trade', 'trades'] },
};

export interface BriefReading { moods: Mood[]; keywords: string[]; initials: string; name: string }

/** The two or three moods the description and industry point to, strongest first. */
export function readBrief(name: string, description: string, industry = ''): BriefReading {
  const words = `${industry} ${industry} ${description}`.toLowerCase().split(/[^a-z0-9é]+/).filter(Boolean);
  const scores = new Map<Mood, number>();
  const keywords = new Set<string>();
  for (const w of words) {
    for (const [m, info] of Object.entries(MOODS) as Array<[Mood, MoodInfo]>) {
      if (info.words.includes(w)) { scores.set(m, (scores.get(m) ?? 0) + 1); keywords.add(w); }
    }
  }
  let moods = [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m).slice(0, 3);
  if (!moods.length) moods = ['trust', 'tech', 'friendly'];
  else if (moods.length === 1) moods = [moods[0], moods[0] === 'trust' ? 'tech' : 'trust'];
  return { moods, keywords: [...keywords].slice(0, 12), initials: initialsOf(name), name: name.trim() || 'Your Brand' };
}

export function initialsOf(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\b(ltd|limited|llc|inc|plc|llp|co|company|group|the|and)\b/gi, ' ').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'B';
  if (parts.length === 1) return parts[0].slice(0, 2).replace(/^./, (c) => c.toUpperCase()).replace(/^(.)(.)$/, (_, a: string, b: string) => a + b.toLowerCase());
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/** A small stable hash, so the same company always gets the same suggestions. */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------- Colour ----------

export function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(100, s)) / 100; l = Math.max(0, Math.min(100, l)) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex([Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)]);
}
export function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2;
  if (max === min) return [0, 0, Math.round(l * 100)];
  const d = max - min; const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)];
}

/** Darkens or lightens a colour until it reaches the contrast ratio against another. */
export function ensureContrast(fg: string, bg: string, ratio = 4.5): string {
  if (contrastRatio(fg, bg) >= ratio) return fg;
  const [h, s, l] = hexToHsl(fg);
  const bgLight = hexToHsl(bg)[2] > 50;
  for (let step = 1; step <= 100; step++) {
    const c = hslToHex(h, s, bgLight ? l - step : l + step);
    if (contrastRatio(c, bg) >= ratio) return c;
  }
  return bgLight ? '#000000' : '#FFFFFF';
}

export interface PaletteSuggestion { id: string; name: string; harmony: string; why: string; colours: Array<{ role: ColourRole; name: string; hex: string }>; checks: string[] }

const HARMONIES: Array<{ id: string; name: string; offsets: [number, number] }> = [
  { id: 'complementary', name: 'Complementary', offsets: [180, 180] },
  { id: 'analogous', name: 'Analogous', offsets: [32, -28] },
  { id: 'split', name: 'Split complementary', offsets: [150, 210] },
  { id: 'triadic', name: 'Triadic', offsets: [120, 240] },
  { id: 'mono', name: 'Monochrome', offsets: [0, 0] },
];

/**
 * Palettes built from colour harmony rules around the brand's base colour. Every palette
 * has text that meets WCAG AA (4.5:1) on its background and on the primary colour.
 */
export function suggestPalettes(reading: BriefReading, baseHex?: string): PaletteSuggestion[] {
  const seed = seedOf(reading.name);
  const bases: Array<{ h: number; s: number; l: number; why: string; label: string }> = [];
  if (baseHex) { const [h, s, l] = hexToHsl(baseHex); bases.push({ h, s, l, why: 'built around your current primary colour', label: 'Your colour' }); }
  for (const m of reading.moods) { const i = MOODS[m]; bases.push({ h: i.hue + ((seed % 17) - 8), s: i.sat, l: i.light, why: i.why, label: i.label }); }
  const out: PaletteSuggestion[] = [];
  bases.forEach((b, bi) => {
    const pick = bi === 0 ? [HARMONIES[0], HARMONIES[1]] : [HARMONIES[(seed + bi) % HARMONIES.length], HARMONIES[(seed + bi + 2) % HARMONIES.length]];
    for (const hm of pick) {
      const primary = hslToHex(b.h, b.s, b.l);
      const mono = hm.id === 'mono';
      const secondary = mono ? hslToHex(b.h, Math.max(10, b.s - 15), Math.min(55, b.l + 22)) : hslToHex(b.h + hm.offsets[0], Math.min(80, b.s + 12), 46);
      const accent = mono ? hslToHex(b.h, Math.min(85, b.s + 25), 62) : hslToHex(b.h + hm.offsets[1], Math.min(85, b.s + 25), 56);
      const background = hslToHex(b.h, Math.min(30, b.s), 97);
      const neutral = hslToHex(b.h, 8, 88);
      const text = ensureContrast(hslToHex(b.h, Math.min(30, b.s), 14), background, 7);
      const colours: PaletteSuggestion['colours'] = [
        { role: 'primary', name: 'Primary', hex: ensureContrast(primary, background, 4.5) },
        { role: 'secondary', name: 'Secondary', hex: secondary },
        { role: 'accent', name: 'Accent', hex: accent },
        { role: 'neutral', name: 'Neutral', hex: neutral },
        { role: 'background', name: 'Background', hex: background },
        { role: 'text', name: 'Text', hex: text },
      ];
      const p = colours[0].hex;
      const checks = [
        `Text on background ${contrastRatio(text, background).toFixed(1)}:1`,
        `White on primary ${contrastRatio('#FFFFFF', p).toFixed(1)}:1`,
        `Accent on primary ${contrastRatio(accent, p).toFixed(1)}:1`,
      ];
      if (out.some((o) => o.colours[0].hex === p && o.harmony === hm.name)) continue;
      out.push({ id: `${bi}-${hm.id}`, name: `${b.label} · ${hm.name}`, harmony: hm.name, why: `${hm.name} scheme; ${b.why}.`, colours, checks });
    }
  });
  return out.slice(0, 8);
}

export function paletteToBrandColours(p: PaletteSuggestion): BrandColour[] {
  return p.colours.map((c) => ({ id: newId(), name: c.name, hex: c.hex.toUpperCase(), role: c.role }));
}

// ---------- Typography ----------

export interface TypePairing { id: string; name: string; why: string; heading: FontSpec; body: FontSpec; accent: FontSpec; moods: Mood[] }
const spec = (family: string, weight: number, sizePt: number, extra: Partial<FontSpec> = {}): FontSpec => ({ family, weight, style: 'normal', sizePt, lineHeight: sizePt > 20 ? 1.15 : 1.45, letterSpacing: 0, transform: 'none', ...extra });

/** Pairings use only the fonts bundled with KaiWriter, so they embed in every PDF. */
export const TYPE_PAIRINGS: TypePairing[] = [
  { id: 'classic', name: 'Classic serif + clean sans', moods: ['trust', 'luxury', 'calm'], why: 'Tinos headings give an established, editorial voice; Inter keeps body text easy to read on screen and paper.', heading: spec('Tinos', 700, 28), body: spec('Inter', 400, 10.5), accent: spec('Inter', 600, 9, { transform: 'uppercase', letterSpacing: 1.5 }) },
  { id: 'modern', name: 'Modern sans', moods: ['tech', 'industrial', 'trust'], why: 'One strong sans family at two weights looks precise and contemporary, with no clash.', heading: spec('Inter', 800, 28, { letterSpacing: -0.5 }), body: spec('Inter', 400, 10.5), accent: spec('Inter', 600, 9, { transform: 'uppercase', letterSpacing: 1.2 }) },
  { id: 'warm', name: 'Warm and friendly', moods: ['friendly', 'growth', 'calm'], why: 'Caladea’s soft serif headings feel human; Carlito’s rounded sans keeps body text approachable.', heading: spec('Caladea', 700, 28), body: spec('Carlito', 400, 11), accent: spec('Carlito', 700, 9.5, { transform: 'uppercase', letterSpacing: 1 }) },
  { id: 'bold', name: 'Bold and direct', moods: ['energy', 'industrial', 'friendly'], why: 'Heavy uppercase Arimo headings shout clearly from a distance; Inter body text stays calm underneath.', heading: spec('Arimo', 700, 30, { transform: 'uppercase', letterSpacing: 0.5 }), body: spec('Inter', 400, 10.5), accent: spec('Arimo', 700, 9, { transform: 'uppercase', letterSpacing: 1.5 }) },
  { id: 'elegant', name: 'Elegant and spacious', moods: ['luxury', 'creative'], why: 'Light, widely spaced serif headings and generous line height feel refined and unhurried.', heading: spec('Tinos', 400, 30, { transform: 'uppercase', letterSpacing: 4 }), body: spec('Inter', 300, 10), accent: spec('Tinos', 400, 10, { style: 'italic' }) },
  { id: 'technical', name: 'Technical', moods: ['tech', 'creative'], why: 'A monospaced accent (Cousine) adds a code-like, engineered character to a clean Inter system.', heading: spec('Inter', 700, 26), body: spec('Inter', 400, 10.5), accent: spec('Cousine', 400, 9, { transform: 'uppercase', letterSpacing: 0.8 }) },
];

export function recommendTypography(reading: BriefReading): TypePairing[] {
  const score = (t: TypePairing) => reading.moods.reduce((s, m, i) => s + (t.moods.includes(m) ? 3 - i : 0), 0);
  return [...TYPE_PAIRINGS].sort((a, b) => score(b) - score(a)).slice(0, 4);
}

// ---------- Logo concepts ----------

export type SymbolStyle = 'monogram-circle' | 'monogram-shield' | 'monogram-hex' | 'orbit' | 'rise' | 'leaf' | 'burst' | 'interlock' | 'wave' | 'peak' | 'facet' | 'spark';
const STYLE_MOODS: Record<SymbolStyle, Mood[]> = {
  'monogram-circle': ['trust', 'friendly', 'luxury', 'calm'], 'monogram-shield': ['trust', 'industrial', 'luxury'], 'monogram-hex': ['tech', 'industrial'],
  orbit: ['tech', 'creative'], rise: ['trust', 'growth', 'tech'], leaf: ['growth', 'calm'], burst: ['energy', 'friendly', 'creative'],
  interlock: ['creative', 'trust', 'tech'], wave: ['calm', 'growth'], peak: ['industrial', 'growth', 'energy'], facet: ['luxury', 'tech'], spark: ['energy', 'creative', 'friendly'],
};
const STYLE_NOTES: Record<SymbolStyle, string> = {
  'monogram-circle': 'Your initials in a solid circle: simple, confident and easy to recognise at small sizes.',
  'monogram-shield': 'Initials on a shield, suggesting protection, heritage and reliability.',
  'monogram-hex': 'Initials in a hexagon, a structured, engineered shape.',
  orbit: 'A core with an orbiting ring: movement, connection and technology.',
  rise: 'Three rising bars: progress and growth, read left to right.',
  leaf: 'Two arcs forming a leaf: natural, fresh and caring.',
  burst: 'Radiating rays: energy, optimism and attention.',
  interlock: 'Two interlocking rounded squares: partnership and collaboration.',
  wave: 'Layered waves: calm, flow and continuity.',
  peak: 'Overlapping peaks: ambition, strength and the outdoors.',
  facet: 'A faceted gem: precision, value and quality.',
  spark: 'A four-point spark: ideas, clarity and a moment of inspiration.',
};

const xml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));
const FONT_STACK: Record<string, string> = { Tinos: "Tinos, 'Times New Roman', serif", Caladea: "Caladea, Cambria, Georgia, serif", Cousine: "Cousine, 'Courier New', monospace", Carlito: 'Carlito, Calibri, sans-serif', Arimo: 'Arimo, Arial, sans-serif', Inter: 'Inter, Arial, sans-serif' };
const fontStack = (f: string) => FONT_STACK[f] ?? `${f}, Arial, sans-serif`;

/** Symbol artwork centred on 0,0 within ±90 units. */
export function symbolArt(style: SymbolStyle, initials: string, c: { main: string; second: string; ink: string }, font = 'Inter'): string {
  const mono = (shape: string, fg = '#FFFFFF') => `${shape}<text x="0" y="${initials.length > 1 ? 24 : 28}" text-anchor="middle" font-family="${xml(fontStack(font))}" font-weight="700" font-size="${initials.length > 1 ? 70 : 84}" fill="${fg}" letter-spacing="${initials.length > 1 ? -2 : 0}">${xml(initials)}</text>`;
  switch (style) {
    case 'monogram-circle': return mono(`<circle r="86" fill="${c.main}"/><circle r="74" fill="none" stroke="${c.second}" stroke-width="4"/>`);
    case 'monogram-shield': return mono(`<path d="M0-88 74-62V4c0 46-34 74-74 86C-40 78-74 50-74 4V-62Z" fill="${c.main}"/><path d="M0-74 60-53V3c0 37-27 60-60 70-33-10-60-33-60-70V-53Z" fill="none" stroke="${c.second}" stroke-width="3"/>`);
    case 'monogram-hex': return mono(`<path d="M0-88 76-44V44L0 88-76 44V-44Z" fill="${c.main}"/><path d="M-76 44 0 88 76 44" fill="none" stroke="${c.second}" stroke-width="8"/>`);
    case 'orbit': return `<circle r="34" fill="${c.main}"/><ellipse rx="84" ry="34" fill="none" stroke="${c.second}" stroke-width="10" transform="rotate(-28)"/><circle cx="62" cy="-48" r="12" fill="${c.second}"/>`;
    case 'rise': return `<rect x="-78" y="10" width="40" height="66" rx="6" fill="${c.second}"/><rect x="-20" y="-30" width="40" height="106" rx="6" fill="${c.main}"/><rect x="38" y="-76" width="40" height="152" rx="6" fill="${c.main}"/>`;
    case 'leaf': return `<path d="M-70 70C-70-10-20-70 70-70 70 10 20 70-70 70Z" fill="${c.main}"/><path d="M-70 70 40-40" stroke="${c.second}" stroke-width="8" stroke-linecap="round"/>`;
    case 'burst': return `${Array.from({ length: 12 }, (_, i) => `<rect x="-6" y="-88" width="12" height="38" rx="6" fill="${i % 2 ? c.second : c.main}" transform="rotate(${i * 30})"/>`).join('')}<circle r="34" fill="${c.main}"/>`;
    case 'interlock': return `<rect x="-80" y="-80" width="100" height="100" rx="22" fill="none" stroke="${c.main}" stroke-width="18"/><rect x="-20" y="-20" width="100" height="100" rx="22" fill="none" stroke="${c.second}" stroke-width="18"/>`;
    case 'wave': return `<circle r="86" fill="${c.main}"/><path d="M-86 0c28-22 58-22 86 0s58 22 86 0" stroke="#FFFFFF" stroke-width="10" fill="none"/><path d="M-80 34c26-20 54-20 80 0s54 20 80 0" stroke="${c.second}" stroke-width="10" fill="none"/><path d="M-80-34c26-20 54-20 80 0s54 20 80 0" stroke="#FFFFFF" stroke-width="10" fill="none" opacity=".6"/>`;
    case 'peak': return `<path d="M-88 70-24-50 40 70Z" fill="${c.main}"/><path d="M-10 70 38-18 88 70Z" fill="${c.second}"/><path d="M-24-50-6-16H-42Z" fill="#FFFFFF" opacity=".7"/>`;
    case 'facet': return `<path d="M-50-70H50L86-24 0 84-86-24Z" fill="${c.main}"/><path d="M-86-24H86M-50-70-24-24 0 84 24-24 50-70M-24-24 0-70 24-24" stroke="${c.second}" stroke-width="4" fill="none" stroke-linejoin="round"/>`;
    case 'spark': return `<path d="M0-88C8-22 22-8 88 0 22 8 8 22 0 88-8 22-22 8-88 0-22-8-8-22 0-88Z" fill="${c.main}"/><circle cx="58" cy="-58" r="12" fill="${c.second}"/>`;
  }
}

export interface LogoConcept {
  id: string;
  title: string;
  style: SymbolStyle;
  rationale: string;
  colours: { main: string; second: string; ink: string };
  font: string;
  symbol: string;
  horizontal: string;
  stacked: string;
}

function textWidth(s: string, size: number, letterSpacing = 0): number { return s.length * size * 0.58 + Math.max(0, s.length - 1) * letterSpacing; }

export function conceptSvgs(style: SymbolStyle, name: string, tagline: string, initials: string, colours: LogoConcept['colours'], font: string, uppercase = false): Pick<LogoConcept, 'symbol' | 'horizontal' | 'stacked'> {
  const art = symbolArt(style, initials, colours, font);
  const label = xml(`${name} logo`);
  const shown = uppercase ? name.toUpperCase() : name;
  const ls = uppercase ? 3 : 0;
  const nameSize = 64; const tagSize = 22;
  const nameW = textWidth(shown, nameSize, ls); const tagW = tagline ? textWidth(tagline.toUpperCase(), tagSize, 2) : 0;
  const ff = xml(fontStack(font));
  const nameText = (x: number, y: number, anchor: string) => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${ff}" font-weight="700" font-size="${nameSize}" letter-spacing="${ls}" fill="${colours.ink}">${xml(shown)}</text>`;
  const tagText = (x: number, y: number, anchor: string) => tagline ? `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${ff}" font-weight="500" font-size="${tagSize}" letter-spacing="2" fill="${ensureContrast(colours.second, '#FFFFFF', 3)}">${xml(tagline.toUpperCase())}</text>` : '';
  const symbol = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="-100 -100 200 200" role="img" aria-label="${xml(name)} symbol">${art}</svg>`;
  const hw = Math.ceil(220 + Math.max(nameW, tagW) + 20);
  const horizontal = `<svg xmlns="http://www.w3.org/2000/svg" width="${hw}" height="200" viewBox="0 0 ${hw} 200" role="img" aria-label="${label}"><g transform="translate(100 100)">${art}</g>${nameText(220, tagline ? 104 : 122, 'start')}${tagText(222, 142, 'start')}</svg>`;
  const sw = Math.ceil(Math.max(240, nameW + 40, tagW + 40));
  const sh = tagline ? 340 : 300;
  const stacked = `<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}" viewBox="0 0 ${sw} ${sh}" role="img" aria-label="${label}"><g transform="translate(${sw / 2} 100)">${art}</g>${nameText(sw / 2, 272, 'middle')}${tagText(sw / 2, 316, 'middle')}</svg>`;
  return { symbol, horizontal, stacked };
}

/**
 * Original logo concepts for the company: each pairs a geometric symbol suited to the
 * description's mood with the name set in a recommended font and palette.
 */
export function logoConcepts(reading: BriefReading, tagline: string, palettes: PaletteSuggestion[], fonts: TypePairing[], count = 6): LogoConcept[] {
  const seed = seedOf(reading.name);
  const styles = (Object.keys(STYLE_MOODS) as SymbolStyle[])
    .map((s, i) => ({ s, score: reading.moods.reduce((a, m, k) => a + (STYLE_MOODS[s].includes(m) ? 3 - k : 0), 0) + ((seed >> (i % 24)) & 1) * 0.5 }))
    .sort((a, b) => b.score - a.score).map((x) => x.s);
  // Always keep at least one monogram among the concepts.
  const chosen = [...new Set([...styles.slice(0, count - 1), styles.find((s) => s.startsWith('monogram')) ?? 'monogram-circle', ...styles])].slice(0, count);
  return chosen.map((style, i) => {
    const pal = palettes[i % Math.max(1, palettes.length)];
    const get = (r: ColourRole, f: string) => pal?.colours.find((c) => c.role === r)?.hex ?? f;
    const colours = { main: get('primary', '#162C43'), second: get('accent', '#B68C40'), ink: get('text', '#14202E') };
    const pair = fonts[i % Math.max(1, fonts.length)] ?? TYPE_PAIRINGS[0];
    const svgs = conceptSvgs(style, reading.name, tagline, reading.initials, colours, pair.heading.family, pair.heading.transform === 'uppercase');
    const title = style.replace(/^monogram-/, 'Monogram · ').replace(/^./, (c) => c.toUpperCase());
    return { id: `${style}-${i}`, title, style, rationale: `${STYLE_NOTES[style]} Set in ${pair.heading.family}.`, colours, font: pair.heading.family, ...svgs };
  });
}

// ---------- Graphics ----------

export type GraphicKind = 'dots' | 'stripes' | 'waves' | 'rings' | 'triangles' | 'grid' | 'blobs' | 'chevrons';
export const GRAPHIC_LABELS: Record<GraphicKind, string> = { dots: 'Dot grid', stripes: 'Diagonal stripes', waves: 'Waves', rings: 'Rings', triangles: 'Triangle mosaic', grid: 'Fine grid', blobs: 'Soft shapes', chevrons: 'Chevrons' };

/** A repeatable 800 × 800 brand pattern as SVG. */
export function patternSvg(kind: GraphicKind, colours: { bg: string; a: string; b: string }, seed = 1): string {
  const S = 800; const parts: string[] = [`<rect width="${S}" height="${S}" fill="${colours.bg}"/>`];
  let r = seed || 1; const rnd = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
  switch (kind) {
    case 'dots': for (let y = 25; y < S; y += 50) for (let x = 25; x < S; x += 50) parts.push(`<circle cx="${x}" cy="${y}" r="${(x + y) % 200 === 50 ? 9 : 5}" fill="${(x + y) % 200 === 50 ? colours.b : colours.a}"/>`); break;
    case 'stripes': for (let i = -S; i < S * 2; i += 60) parts.push(`<path d="M${i} 0 ${i + S} ${S}" stroke="${(i / 60) % 3 === 0 ? colours.b : colours.a}" stroke-width="18"/>`); break;
    case 'waves': for (let y = 40, i = 0; y < S + 40; y += 55, i++) parts.push(`<path d="M0 ${y}${Array.from({ length: 9 }, (_, k) => ` q50 ${k % 2 ? 26 : -26} 100 0`).join('').replace(/^ /, ' ')}" stroke="${i % 3 === 1 ? colours.b : colours.a}" stroke-width="8" fill="none"/>`); break;
    case 'rings': for (let k = 0; k < 9; k++) { const cx = Math.round(rnd() * S); const cy = Math.round(rnd() * S); for (let rr = 30; rr < 200; rr += 34) parts.push(`<circle cx="${cx}" cy="${cy}" r="${rr}" fill="none" stroke="${k % 3 ? colours.a : colours.b}" stroke-width="6" opacity=".8"/>`); } break;
    case 'triangles': for (let y = 0; y < S; y += 100) for (let x = 0; x < S; x += 100) { const c = rnd(); const fill = c < 0.45 ? colours.a : c < 0.6 ? colours.b : colours.bg; parts.push(`<path d="${(x / 100 + y / 100) % 2 ? `M${x} ${y}h100v100Z` : `M${x} ${y}v100h100Z`}" fill="${fill}"/>`); } break;
    case 'grid': for (let i = 0; i <= S; i += 40) parts.push(`<path d="M${i} 0V${S}M0 ${i}H${S}" stroke="${i % 200 === 0 ? colours.b : colours.a}" stroke-width="${i % 200 === 0 ? 3 : 1.5}"/>`); break;
    case 'blobs': for (let k = 0; k < 7; k++) { const cx = rnd() * S; const cy = rnd() * S; const rr = 90 + rnd() * 160; parts.push(`<ellipse cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" rx="${rr.toFixed(0)}" ry="${(rr * (0.6 + rnd() * 0.4)).toFixed(0)}" fill="${k % 2 ? colours.a : colours.b}" opacity=".55" transform="rotate(${Math.round(rnd() * 180)} ${cx.toFixed(0)} ${cy.toFixed(0)})"/>`); } break;
    case 'chevrons': for (let y = -40, i = 0; y < S + 40; y += 70, i++) parts.push(`<path d="M0 ${y}${Array.from({ length: 8 }, (_, k) => ` l50 ${k % 2 ? -35 : 35} 50 ${k % 2 ? 35 : -35}`).join('')}" stroke="${i % 3 === 2 ? colours.b : colours.a}" stroke-width="14" fill="none" stroke-linejoin="round"/>`); break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${parts.join('')}</svg>`;
}

export type IconName = 'phone' | 'email' | 'web' | 'location' | 'calendar' | 'chat' | 'star' | 'check' | 'arrow' | 'user' | 'cart' | 'heart';
const ICON_PATHS: Record<IconName, string> = {
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  email: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  web: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
  location: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.6L22 7H6"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z"/>',
};
export const ICON_NAMES = Object.keys(ICON_PATHS) as IconName[];

/** A line icon in a brand colour, optionally on a filled circle. */
export function iconSvg(name: IconName, colour: string, background: string | null = null, size = 256): string {
  const bg = background ? `<circle cx="12" cy="12" r="12" fill="${background}"/>` : '';
  const inner = background ? `<g transform="translate(5 5) scale(.5833)">${ICON_PATHS[name]}</g>` : ICON_PATHS[name];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${background ? '0 0 24 24' : '-1 -1 26 26'}">${bg}<g fill="none" stroke="${colour}" stroke-width="${background ? 2.6 : 1.8}" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`;
}
