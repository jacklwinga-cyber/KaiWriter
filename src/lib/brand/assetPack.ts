/**
 * The brand asset pack: every logo layout and variation (SVG, PNG and PDF), social profile
 * images, favicons, iOS/macOS/Android/PWA app icons, a brand guidelines PDF and the editable
 * source — as one ZIP, with a validation report for the app icons.
 */
import JSZip from 'jszip';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { LOGO_LAYOUTS, LOGO_VARIANTS, brandColour, colourCmyk, hexToRgb, luminance, type BrandProfile, type LogoLayout, type LogoRole, type LogoSource, type LogoVariant } from './brandProfile';
import { canvasBlob, cropCanvas, cropSvg, fromBase64, hasLogo, logoToCanvas, resolveLogo, variantPalette } from './logoArt';
import {
  ANDROID_ADAPTIVE_XML, ANDROID_DENSITIES, HEAD_SNIPPET, ICNS_TYPES, MACOS_ICON_SIZES, androidBackgroundXml, buildIcns, buildIco, encodeOpaquePng,
  iosAppIconContents, macosAppIconContents, macosFile, pwaManifest, validateIcons, type AssetFile, type ValidationLine,
} from './iconFormats';
import { loadFontStack } from '../design/fonts';

export interface PackOptions {
  logos: boolean; social: boolean; web: boolean; appIcons: boolean; guidelines: boolean; source: boolean;
  /** Turn text in SVG logos into shapes, so they look the same everywhere. */
  outlineText?: boolean;
  /** Background colour of app icons and profile images. */
  iconBackground: string;
  /** Logo layout used on icons. */
  iconLayout: LogoLayout;
  /** Space around the logo on icons, 0–0.4 of the size. */
  iconPadding: number;
}
export interface PackResult { blob: Blob; files: number; report: ValidationLine[]; notes: string[] }

/** A copy of the profile whose SVG logos have their text turned into shapes. */
async function outlineProfileLogos(p: BrandProfile, onProgress: (s: string) => void): Promise<BrandProfile> {
  const { outlineSvgText } = await import('../design/svgOutline');
  const done = new Map<string, string>();
  const fix = async (src: LogoSource | undefined): Promise<LogoSource | undefined> => {
    if (!src || src.kind !== 'svg' || !/<text[\s>]/.test(src.data)) return src;
    if (!done.has(src.data)) { onProgress('Turning logo text into shapes…'); done.set(src.data, (await outlineSvgText(src.data)).svg); }
    return { ...src, data: done.get(src.data)! };
  };
  const set = async (s: BrandProfile['logos']['primary']) => ({
    ...s,
    sources: Object.fromEntries(await Promise.all(Object.entries(s.sources).map(async ([k, v]) => [k, await fix(v)]))),
    overrides: Object.fromEntries(await Promise.all(Object.entries(s.overrides).map(async ([k, v]) => [k, await fix(v)]))),
  });
  return { ...p, logos: { primary: await set(p.logos.primary), secondary: await set(p.logos.secondary) } };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brand';
async function pngBytes(c: HTMLCanvasElement): Promise<Uint8Array> { return new Uint8Array(await (await canvasBlob(c)).arrayBuffer()); }
async function opaquePng(c: HTMLCanvasElement, bg: string): Promise<Uint8Array> {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  return encodeOpaquePng(c.width, c.height, d.data, hexToRgb(bg));
}
function newCanvas(w: number, h = w) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return { c, ctx: c.getContext('2d', { willReadFrequently: true })! }; }

/** Draws a logo centred in a square: background (or none), shape, and padding. */
function iconCanvas(size: number, art: HTMLCanvasElement | null, o: { bg: string | null; pad: number; shape?: 'square' | 'circle' | 'rounded' | 'macos'; safe?: number }): HTMLCanvasElement {
  const { c, ctx } = newCanvas(size);
  let inset = 0, radius = 0;
  if (o.shape === 'macos') { inset = size * (100 / 1024); radius = size * (185 / 1024); }
  if (o.shape === 'rounded') radius = size * 0.2;
  const box = size - inset * 2;
  if (o.bg) {
    ctx.fillStyle = o.bg;
    ctx.beginPath();
    if (o.shape === 'circle') ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    else if (radius) ctx.roundRect(inset, inset, box, box, radius);
    else ctx.rect(0, 0, size, size);
    ctx.fill();
  }
  if (art) {
    const area = box * (o.safe ?? 1) * (1 - 2 * o.pad);
    const k = Math.min(area / art.width, area / art.height);
    const w = art.width * k, h = art.height * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(art, (size - w) / 2, (size - h) / 2, w, h);
  }
  return c;
}

/** Builds the asset pack ZIP. onProgress reports what is being made. */
export async function buildAssetPack(input: BrandProfile, o: PackOptions, onProgress: (s: string) => void = () => undefined): Promise<PackResult> {
  const p = o.outlineText === false ? input : await outlineProfileLogos(input, onProgress);
  const zip = new JSZip();
  const root = slug(p.name);
  const files: AssetFile[] = [];
  const notes: string[] = [];
  const palette = variantPalette(p);
  const add = (path: string, data: Uint8Array | string) => { const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data; files.push({ path, bytes }); zip.file(`${root}/${path}`, bytes); };
  const logoArt = async (role: LogoRole, layout: LogoLayout, variant: LogoVariant, width = 1600): Promise<HTMLCanvasElement | null> => {
    const src = resolveLogo(p.logos[role], layout, variant, palette);
    if (!src) return null;
    return cropCanvas(await logoToCanvas(src, width, palette));
  };
  const darkBg = luminance(hexToRgb(o.iconBackground)) < 0.4;
  const iconVariant: LogoVariant = darkBg ? 'light' : 'colour';
  if (!hasLogo(p, 'primary')) throw new Error('Add a primary logo first (Logos tab).');

  if (o.logos) {
    for (const role of ['primary', 'secondary'] as const) {
      if (!hasLogo(p, role)) continue;
      for (const layout of LOGO_LAYOUTS) {
        onProgress(`Logos: ${role} ${layout.label.toLowerCase()}…`);
        for (const v of LOGO_VARIANTS) {
          const src = resolveLogo(p.logos[role], layout.id, v.id, palette);
          if (!src) continue;
          const base = `logos/${role}/${layout.id}/${root}-${role}-${layout.id}-${v.id}`;
          if (src.kind === 'svg' && !src.needsPixelVariant) add(`${base}.svg`, await cropSvg(src.data));
          const art = cropCanvas(await logoToCanvas(src, 2400, palette));
          const png = await pngBytes(art);
          add(`${base}.png`, png);
          if (src.kind === 'pdf' && src.pdf && v.id === 'colour') add(`${base}.pdf`, fromBase64(src.pdf.slice(src.pdf.indexOf(',') + 1)));
          else add(`${base}.pdf`, await imagePdf(png, art.width, art.height));
        }
      }
    }
    notes.push('Logos: SVG files are vector and tightly cropped; PNGs are 2400 px wide with a transparent background; PDFs keep an uploaded PDF logo as it was, otherwise they hold the 2400 px image (not vector).');
  }

  const iconArt = (await logoArt('primary', o.iconLayout, iconVariant)) ?? (await logoArt('primary', 'horizontal', iconVariant));
  const monoArt = (await logoArt('primary', o.iconLayout, 'white')) ?? (await logoArt('primary', 'horizontal', 'white'));
  const darkArt = (await logoArt('primary', o.iconLayout, 'light')) ?? iconArt;

  if (o.social) {
    onProgress('Social profile images…');
    for (const size of [400, 800, 1080]) add(`social/profile-${size}.png`, await opaquePng(iconCanvas(size, iconArt, { bg: o.iconBackground, pad: o.iconPadding, safe: 0.72 }), o.iconBackground));
    add('social/profile-transparent-800.png', await pngBytes(iconCanvas(800, iconArt, { bg: null, pad: o.iconPadding })));
    const wide = await logoArt('primary', 'horizontal', iconVariant);
    if (wide) {
      for (const [name, w, h] of [['linkedin-cover', 1584, 396], ['x-header', 1500, 500], ['facebook-cover', 851, 315], ['youtube-banner', 2560, 1440]] as const) {
        const { c, ctx } = newCanvas(w, h);
        ctx.fillStyle = o.iconBackground; ctx.fillRect(0, 0, w, h);
        const area = name === 'youtube-banner' ? { w: 1235 * 0.6, h: 338 * 0.6 } : { w: w * 0.45, h: h * 0.45 };
        const k = Math.min(area.w / wide.width, area.h / wide.height);
        ctx.drawImage(wide, (w - wide.width * k) / 2, (h - wide.height * k) / 2, wide.width * k, wide.height * k);
        add(`social/${name}-${w}x${h}.png`, await opaquePng(c, o.iconBackground));
      }
    }
    notes.push('Social: profile images keep the logo inside the circle that LinkedIn, X, Instagram and others crop to; covers keep it in the centre safe area.');
  }

  if (o.web) {
    onProgress('Favicons and web icons…');
    const fav = (s: number) => pngBytes(iconCanvas(s, iconArt, { bg: o.iconBackground, pad: Math.min(o.iconPadding, 0.1), shape: 'rounded' }));
    add('web/favicon.ico', buildIco([await fav(16), await fav(32), await fav(48)]));
    add('web/favicon.svg', await faviconSvg(p, o, palette));
    add('web/apple-touch-icon.png', await opaquePng(iconCanvas(180, iconArt, { bg: o.iconBackground, pad: o.iconPadding }), o.iconBackground));
    for (const s of [192, 512]) {
      add(`web/icons/icon-${s}.png`, await pngBytes(iconCanvas(s, iconArt, { bg: o.iconBackground, pad: o.iconPadding, shape: 'rounded' })));
      add(`web/icons/maskable-${s}.png`, await opaquePng(iconCanvas(s, iconArt, { bg: o.iconBackground, pad: 0.05, safe: 0.8 }), o.iconBackground));
    }
    add('web/icons/monochrome-512.png', await pngBytes(iconCanvas(512, monoArt, { bg: null, pad: 0.05, safe: 0.8 })));
    const name = p.company.tradingName || p.name;
    add('web/site.webmanifest', JSON.stringify(pwaManifest(name, name, brandColour(p, 'primary'), o.iconBackground), null, 2));
    add('web/head-snippet.html', HEAD_SNIPPET);
    notes.push('Web: copy the web folder to your site root and paste head-snippet.html into <head>. favicon.svg switches to the light logo in dark mode.');
  }

  if (o.appIcons) {
    onProgress('iOS and macOS icons…');
    const ios = 'app-icons/ios/AppIcon.appiconset';
    add(`${ios}/AppIcon-1024.png`, await opaquePng(iconCanvas(1024, iconArt, { bg: o.iconBackground, pad: o.iconPadding }), o.iconBackground));
    add(`${ios}/AppIcon-1024-dark.png`, await pngBytes(iconCanvas(1024, darkArt, { bg: null, pad: o.iconPadding })));
    add(`${ios}/AppIcon-1024-tinted.png`, await pngBytes(iconCanvas(1024, monoArt, { bg: null, pad: o.iconPadding })));
    add(`${ios}/Contents.json`, JSON.stringify(iosAppIconContents(), null, 2));
    const mac = 'app-icons/macos/AppIcon.appiconset';
    const macBySize = new Map<number, Uint8Array>();
    for (const { size, scale } of MACOS_ICON_SIZES) {
      const px = size * scale;
      let bytes = macBySize.get(px);
      if (!bytes) { bytes = await pngBytes(iconCanvas(px, iconArt, { bg: o.iconBackground, pad: o.iconPadding, shape: 'macos' })); macBySize.set(px, bytes); }
      add(`${mac}/${macosFile(size, scale)}`, bytes);
    }
    for (const t of ICNS_TYPES) if (!macBySize.has(t.px)) macBySize.set(t.px, await pngBytes(iconCanvas(t.px, iconArt, { bg: o.iconBackground, pad: o.iconPadding, shape: 'macos' })));
    add(`${mac}/Contents.json`, JSON.stringify(macosAppIconContents(), null, 2));
    add('app-icons/macos/AppIcon.icns', buildIcns(macBySize));
    onProgress('Android icons…');
    const res = 'app-icons/android/res';
    for (const d of ANDROID_DENSITIES) {
      add(`${res}/mipmap-${d.name}/ic_launcher.png`, await pngBytes(iconCanvas(d.legacy, iconArt, { bg: o.iconBackground, pad: o.iconPadding, shape: 'rounded' })));
      add(`${res}/mipmap-${d.name}/ic_launcher_round.png`, await pngBytes(iconCanvas(d.legacy, iconArt, { bg: o.iconBackground, pad: o.iconPadding, shape: 'circle', safe: 0.8 })));
      // Adaptive layers are 108 dp; the logo stays inside the 66 dp safe zone.
      add(`${res}/mipmap-${d.name}/ic_launcher_foreground.png`, await pngBytes(iconCanvas(d.adaptive, iconArt, { bg: null, pad: 0.02, safe: 66 / 108 })));
      add(`${res}/mipmap-${d.name}/ic_launcher_monochrome.png`, await pngBytes(iconCanvas(d.adaptive, monoArt, { bg: null, pad: 0.02, safe: 66 / 108 })));
    }
    add(`${res}/mipmap-anydpi-v26/ic_launcher.xml`, ANDROID_ADAPTIVE_XML);
    add(`${res}/mipmap-anydpi-v26/ic_launcher_round.xml`, ANDROID_ADAPTIVE_XML);
    add(`${res}/values/ic_launcher_background.xml`, androidBackgroundXml(o.iconBackground));
    add('app-icons/android/play-store-512.png', await pngBytes(iconCanvas(512, iconArt, { bg: o.iconBackground, pad: o.iconPadding })));
    notes.push('iOS: drag AppIcon.appiconset into Assets.xcassets (Xcode 15 or later; dark and tinted versions included). macOS: AppIcon.appiconset for Xcode, or AppIcon.icns. Android: copy the res folders into app/src/main/res (adaptive icon with a themed monochrome layer, Android 8+; plain icons for older versions).');
  }

  if (o.guidelines) {
    onProgress('Brand guidelines PDF…');
    add(`guidelines/${root}-brand-guidelines.pdf`, await guidelinesPdf(p, palette, logoArt));
  }
  if (o.source) {
    add(`source/${root}.kwbrand`, JSON.stringify({ format: 'kaiwriter-brand', version: 1, profile: p }, null, 1));
    notes.push('Source: open the .kwbrand file in KaiWriter Brand Studio ▸ Brand profiles ▸ Import to edit this brand again.');
  }

  const report = o.appIcons || o.web ? validateIcons(files, (await import('./iconFormats')).iconRules().filter((r) => (o.appIcons || !r.path.startsWith('app-icons/')) && (o.web || !r.path.startsWith('web/')))) : [];
  const failed = report.filter((r) => !r.ok);
  const reportText = report.length ? [`Icon checks: ${report.length - failed.length} of ${report.length} passed.`, '', ...report.map((r) => `${r.ok ? 'PASS' : 'FAIL'}  ${r.platform.padEnd(8)} ${r.path}  — ${r.message}`)].join('\n') : 'No icons were generated.';
  add('validation-report.txt', reportText + '\n');
  add('README.txt', [`${p.name} — brand asset pack`, `Made with KaiWriter Brand Studio on ${new Date().toLocaleDateString('en-GB')}.`, '', ...notes.map((n) => `• ${n}`), '', 'validation-report.txt lists the size and format checks for every app and web icon.'].join('\n') + '\n');
  onProgress('Compressing…');
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return { blob, files: files.length, report, notes };
}

async function imagePdf(png: Uint8Array, w: number, h: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const img = await doc.embedPng(png);
  const widthPt = Math.min(500, (w / 300) * 72) || 200;
  const page = doc.addPage([widthPt, (widthPt * h) / w]);
  page.drawImage(img, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
  return doc.save();
}

async function faviconSvg(p: BrandProfile, o: PackOptions, palette: ReturnType<typeof variantPalette>): Promise<string> {
  const part = async (variant: LogoVariant) => {
    const src = resolveLogo(p.logos.primary, o.iconLayout, variant, palette) ?? resolveLogo(p.logos.primary, 'horizontal', variant, palette);
    if (!src) return '';
    if (src.kind === 'svg' && !src.needsPixelVariant) return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(await cropSvg(src.data))))}`;
    const c = cropCanvas(await logoToCanvas(src, 256, palette));
    return c.toDataURL('image/png');
  };
  const light = await part('colour'), dark = await part('light');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><style>.d{display:none}@media (prefers-color-scheme:dark){.l{display:none}.d{display:inline}}</style><image class="l" href="${light}" x="2" y="2" width="60" height="60" preserveAspectRatio="xMidYMid meet"/><image class="d" href="${dark || light}" x="2" y="2" width="60" height="60" preserveAspectRatio="xMidYMid meet"/></svg>\n`;
}

/* ---------- Guidelines PDF ---------- */

type LogoArtFn = (role: LogoRole, layout: LogoLayout, variant: LogoVariant, width?: number) => Promise<HTMLCanvasElement | null>;
async function guidelinesPdf(p: BrandProfile, _palette: unknown, logoArt: LogoArtFn): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`${p.name} brand guidelines`);
  doc.setCreator('KaiWriter Brand Studio');
  const regular = await doc.embedFont((await loadFontStack('Arial', 400, false)).bytes[0], { subset: true });
  const bold = await doc.embedFont((await loadFontStack('Arial', 700, false)).bytes[0], { subset: true });
  const W = 595.28, H = 841.89, M = 56;
  const ink = rgb(0.09, 0.13, 0.2), soft = rgb(0.36, 0.42, 0.48);
  const primary = brandColour(p, 'primary');
  const col = (hex: string) => { const [r, g, b] = hexToRgb(hex); return rgb(r / 255, g / 255, b / 255); };
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const newPage = (title: string) => {
    page = doc.addPage([W, H]); y = H - M;
    page.drawRectangle({ x: 0, y: H - 8, width: W, height: 8, color: col(primary) });
    page.drawText(title, { x: M, y: y - 20, size: 22, font: bold, color: ink }); y -= 50;
  };
  const para = (text: string, size = 10.5, f: PDFFont = regular, colour = ink) => {
    for (const raw of text.split('\n')) {
      const words = raw.split(/\s+/); let line = '';
      const flush = () => { if (y < M + 20) newPage('(continued)'); page.drawText(line, { x: M, y, size, font: f, color: colour }); y -= size * 1.45; line = ''; };
      for (const w of words) { const t = line ? `${line} ${w}` : w; if (f.widthOfTextAtSize(t, size) > W - 2 * M && line) { flush(); line = w; } else line = t; }
      if (line || !raw) flush();
    }
    y -= 4;
  };
  const heading = (t: string) => { if (y < M + 80) newPage(t); else { y -= 6; page.drawText(t, { x: M, y, size: 13, font: bold, color: ink }); y -= 22; } };
  const drawArt = async (art: HTMLCanvasElement | null, x: number, top: number, maxW: number, maxH: number, bg?: string) => {
    if (bg) page.drawRectangle({ x, y: top - maxH, width: maxW, height: maxH, color: col(bg) });
    if (!art) return;
    const img = await doc.embedPng(await pngBytes(art));
    const k = Math.min((maxW * 0.8) / art.width, (maxH * 0.7) / art.height);
    page.drawImage(img, { x: x + (maxW - art.width * k) / 2, y: top - maxH + (maxH - art.height * k) / 2, width: art.width * k, height: art.height * k });
  };

  // Cover
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: col(primary) });
  const coverLight = luminance(hexToRgb(primary)) < 0.4;
  await drawArt(await logoArt('primary', 'stacked', coverLight ? 'light' : 'colour', 1600), M, H - 200, W - 2 * M, 300);
  page.drawText(p.name, { x: M, y: 200, size: 32, font: bold, color: coverLight ? rgb(1, 1, 1) : ink });
  page.drawText('Brand guidelines', { x: M, y: 165, size: 16, font: regular, color: coverLight ? rgb(1, 1, 1) : ink });
  if (p.company.tagline) page.drawText(p.company.tagline.slice(0, 90), { x: M, y: 140, size: 11, font: regular, color: coverLight ? rgb(0.9, 0.9, 0.9) : soft });
  page.drawText(new Date().toLocaleDateString('en-GB'), { x: M, y: 60, size: 9, font: regular, color: coverLight ? rgb(0.85, 0.85, 0.85) : soft });

  // About
  const g = p.guidelines;
  if (p.company.description || g.mission || g.values || g.voice) {
    newPage('Who we are');
    if (p.company.description) { heading('About'); para(p.company.description); }
    if (g.mission) { heading('Mission'); para(g.mission); }
    if (g.values) { heading('Values'); para(g.values); }
    if (g.voice) { heading('Tone of voice'); para(g.voice); }
  }

  // Logos
  newPage('Logo');
  const cellW = (W - 2 * M - 20) / 3, cellH = 110;
  for (const layout of LOGO_LAYOUTS) {
    if (y < M + cellH + 40) newPage('Logo (continued)');
    page.drawText(layout.label, { x: M, y, size: 11, font: bold, color: ink }); y -= 14;
    const variants: Array<[LogoVariant, string]> = [['colour', '#FFFFFF'], ['light', primary], ['black', '#FFFFFF']];
    for (let i = 0; i < variants.length; i++) {
      const [v, bg] = variants[i];
      await drawArt(await logoArt('primary', layout.id, v, 900), M + i * (cellW + 10), y, cellW, cellH, bg);
      if (bg === '#FFFFFF') page.drawRectangle({ x: M + i * (cellW + 10), y: y - cellH, width: cellW, height: cellH, borderColor: rgb(0.85, 0.87, 0.9), borderWidth: 0.5 });
      page.drawText(LOGO_VARIANTS.find((x) => x.id === v)!.label, { x: M + i * (cellW + 10), y: y - cellH - 12, size: 8, font: regular, color: soft });
    }
    y -= cellH + 30;
  }
  heading('Using the logo');
  para(g.logoUsage || 'Use the full-colour logo on white or light backgrounds, the light version on dark or brand-colour backgrounds, and the one-colour versions where only one ink is available.');
  para(`Clear space: ${g.clearSpace || 'keep space around the logo at least the height of the symbol.'}`);
  para(`Minimum size: ${g.minimumSizeMm || 20} mm wide in print.`);
  if (g.dos) { heading('Do'); para(g.dos); }
  if (g.donts) { heading('Don’t'); para(g.donts); }

  // Colours
  newPage('Colour');
  const sw = (W - 2 * M - 20) / 3;
  for (let i = 0; i < p.colours.length; i++) {
    const c = p.colours[i];
    if (i % 3 === 0 && i) y -= 150;
    if (y < M + 140) newPage('Colour (continued)');
    const x = M + (i % 3) * (sw + 10);
    page.drawRectangle({ x, y: y - 80, width: sw, height: 80, color: col(c.hex), borderColor: rgb(0.85, 0.87, 0.9), borderWidth: 0.5 });
    const [r, gg, b] = hexToRgb(c.hex), [cc, m, yy, k] = colourCmyk(c);
    const lines = [c.name, `HEX ${c.hex}`, `RGB ${r} ${gg} ${b}`, `CMYK ${cc} ${m} ${yy} ${k}`, ...(c.spot ? [c.spot] : [])];
    lines.forEach((t, j) => page.drawText(t.slice(0, 40), { x, y: y - 96 - j * 12, size: j ? 8.5 : 10, font: j ? regular : bold, color: j ? soft : ink }));
  }
  y -= 170;

  // Typography
  heading('Typography');
  for (const [label, f] of [['Headings', p.typography.heading], ['Body text', p.typography.body], ['Accent', p.typography.accent]] as const) {
    const stack = await loadFontStack(f.family, f.weight, f.style === 'italic');
    const font = stack.bytes[0] ? await doc.embedFont(stack.bytes[0], { subset: true }) : regular;
    if (y < M + 70) newPage('Typography (continued)');
    page.drawText(`${label}: ${f.family} ${f.weight}${f.style === 'italic' ? ' italic' : ''}, ${f.sizePt} pt, line height ${f.lineHeight}`, { x: M, y, size: 9, font: regular, color: soft }); y -= 22;
    const sample = f.transform === 'uppercase' ? 'THE QUICK BROWN FOX' : 'The quick brown fox jumps over the lazy dog';
    page.drawText(sample, { x: M, y, size: Math.min(28, f.sizePt * 1.4), font, color: ink }); y -= Math.min(28, f.sizePt * 1.4) + 18;
    if (stack.substitute) { para(`Shown in ${stack.substitute}; install ${f.family} for the real font.`, 8, regular, soft); }
  }

  // Imagery and contact
  if (g.imageryStyle) { heading('Imagery'); para(g.imageryStyle); }
  const contact = [p.company.legalName, p.company.address, p.company.phone, p.company.email, p.company.website, ...p.social.map((s) => `${s.platform}: ${s.url || s.handle}`)].filter(Boolean);
  if (contact.length) { heading('Contact'); para(contact.join('\n')); }
  return doc.save();
}

