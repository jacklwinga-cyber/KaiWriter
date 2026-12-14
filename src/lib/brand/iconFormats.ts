/**
 * App and web icon formats: PNG without alpha, ICO, ICNS, Xcode asset catalogues, Android
 * adaptive icons, PWA manifests — and checks that every file has the size and format each
 * platform expects. Nothing here needs a browser, so it is tested directly.
 */

/* ---------- PNG ---------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function zlib(bytes: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate');
  const w = cs.writable.getWriter();
  void w.write(bytes.slice()).then(() => w.close());
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
const concat = (parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
export const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

/**
 * A PNG with no alpha channel (colour type 2) from RGBA pixels flattened onto a background.
 * App Store icons are rejected if the file has an alpha channel, even a fully opaque one.
 */
export async function encodeOpaquePng(width: number, height: number, rgba: Uint8ClampedArray | Uint8Array, bg: [number, number, number] = [255, 255, 255]): Promise<Uint8Array> {
  const raw = new Uint8Array(height * (width * 3 + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, o = y * (width * 3 + 1) + 1 + x * 3, a = rgba[i + 3] / 255;
      raw[o] = Math.round(rgba[i] * a + bg[0] * (1 - a)); raw[o + 1] = Math.round(rgba[i + 1] * a + bg[1] * (1 - a)); raw[o + 2] = Math.round(rgba[i + 2] * a + bg[2] * (1 - a));
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width); dv.setUint32(4, height); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return concat([PNG_SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', await zlib(raw)), chunk('IEND', new Uint8Array())]);
}

export interface PngInfo { width: number; height: number; colourType: number; hasAlphaChannel: boolean; bitDepth: number }
/** Reads a PNG's header. Returns null when the bytes are not a PNG. */
export function readPngInfo(bytes: Uint8Array): PngInfo | null {
  if (bytes.length < 33 || !PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') return null;
  const colourType = bytes[25];
  let trns = false;
  for (let o = 8; o + 8 <= bytes.length;) {
    const len = dv.getUint32(o), type = String.fromCharCode(...bytes.subarray(o + 4, o + 8));
    if (type === 'tRNS') trns = true;
    if (type === 'IDAT' || type === 'IEND') break;
    o += 12 + len;
  }
  return { width: dv.getUint32(16), height: dv.getUint32(20), bitDepth: bytes[24], colourType, hasAlphaChannel: colourType === 4 || colourType === 6 || trns };
}

/* ---------- ICO and ICNS ---------- */

/** A Windows/web .ico holding PNG images (supported by every current browser and Windows Vista+). */
export function buildIco(pngs: Uint8Array[]): Uint8Array {
  const header = new Uint8Array(6 + 16 * pngs.length);
  const dv = new DataView(header.buffer);
  dv.setUint16(0, 0, true); dv.setUint16(2, 1, true); dv.setUint16(4, pngs.length, true);
  let offset = header.length;
  pngs.forEach((p, i) => {
    const info = readPngInfo(p);
    if (!info) throw new Error('An icon image is not a PNG.');
    const o = 6 + i * 16;
    header[o] = info.width >= 256 ? 0 : info.width; header[o + 1] = info.height >= 256 ? 0 : info.height;
    dv.setUint16(o + 4, 1, true); dv.setUint16(o + 6, 32, true);
    dv.setUint32(o + 8, p.length, true); dv.setUint32(o + 12, offset, true);
    offset += p.length;
  });
  return concat([header, ...pngs]);
}
export function readIcoSizes(bytes: Uint8Array): number[] {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 6 || dv.getUint16(2, true) !== 1) return [];
  return Array.from({ length: dv.getUint16(4, true) }, (_, i) => bytes[6 + i * 16] || 256);
}

/** ICNS types holding PNG data, by pixel size (the @2x types share pixel sizes with larger @1x ones). */
export const ICNS_TYPES: Array<{ type: string; px: number; label: string }> = [
  { type: 'icp4', px: 16, label: '16' }, { type: 'ic11', px: 32, label: '16@2x' }, { type: 'icp5', px: 32, label: '32' }, { type: 'ic12', px: 64, label: '32@2x' },
  { type: 'ic07', px: 128, label: '128' }, { type: 'ic13', px: 256, label: '128@2x' }, { type: 'ic08', px: 256, label: '256' }, { type: 'ic14', px: 512, label: '256@2x' },
  { type: 'ic09', px: 512, label: '512' }, { type: 'ic10', px: 1024, label: '512@2x' },
];
/** A macOS .icns file from PNGs keyed by pixel size. */
export function buildIcns(bySize: Map<number, Uint8Array>): Uint8Array {
  const entries = ICNS_TYPES.filter((t) => bySize.has(t.px)).map((t) => {
    const data = bySize.get(t.px)!;
    const e = new Uint8Array(8 + data.length);
    for (let i = 0; i < 4; i++) e[i] = t.type.charCodeAt(i);
    new DataView(e.buffer).setUint32(4, e.length);
    e.set(data, 8);
    return e;
  });
  const head = new Uint8Array(8);
  for (let i = 0; i < 4; i++) head[i] = 'icns'.charCodeAt(i);
  new DataView(head.buffer).setUint32(4, 8 + entries.reduce((s, e) => s + e.length, 0));
  return concat([head, ...entries]);
}
export function readIcnsTypes(bytes: Uint8Array): string[] {
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'icns') return [];
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: string[] = [];
  for (let o = 8; o + 8 <= bytes.length;) { const len = dv.getUint32(o + 4); if (len < 8) break; out.push(String.fromCharCode(...bytes.subarray(o, o + 4))); o += len; }
  return out;
}

/* ---------- Asset catalogues and manifests ---------- */

/** Xcode 15+ single-size iOS app icon with dark and tinted appearances. */
export function iosAppIconContents(): object {
  const img = (filename: string, appearance?: 'dark' | 'tinted') => ({
    ...(appearance ? { appearances: [{ appearance: 'luminosity', value: appearance }] } : {}),
    filename, idiom: 'universal', platform: 'ios', size: '1024x1024',
  });
  return { images: [img('AppIcon-1024.png'), img('AppIcon-1024-dark.png', 'dark'), img('AppIcon-1024-tinted.png', 'tinted')], info: { author: 'xcode', version: 1 } };
}
export const MACOS_ICON_SIZES: Array<{ size: number; scale: 1 | 2 }> = [16, 32, 128, 256, 512].flatMap((size) => [{ size, scale: 1 as const }, { size, scale: 2 as const }]);
export const macosFile = (size: number, scale: number) => `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`;
export function macosAppIconContents(): object {
  return { images: MACOS_ICON_SIZES.map(({ size, scale }) => ({ filename: macosFile(size, scale), idiom: 'mac', scale: `${scale}x`, size: `${size}x${size}` })), info: { author: 'xcode', version: 1 } };
}

/** Android densities: legacy launcher size (48 dp) and adaptive layer size (108 dp) in pixels. */
export const ANDROID_DENSITIES: Array<{ name: string; legacy: number; adaptive: number }> = [
  { name: 'mdpi', legacy: 48, adaptive: 108 }, { name: 'hdpi', legacy: 72, adaptive: 162 }, { name: 'xhdpi', legacy: 96, adaptive: 216 },
  { name: 'xxhdpi', legacy: 144, adaptive: 324 }, { name: 'xxxhdpi', legacy: 192, adaptive: 432 },
];
export const ANDROID_ADAPTIVE_XML = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
`;
export const androidBackgroundXml = (hex: string) => `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${hex.toUpperCase()}</color>
</resources>
`;

export function pwaManifest(name: string, shortName: string, theme: string, background: string): object {
  return {
    name, short_name: shortName.slice(0, 12), theme_color: theme, background_color: background, display: 'standalone', start_url: '/',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/monochrome-512.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' },
    ],
  };
}
export const HEAD_SNIPPET = `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
`;

/* ---------- Validation ---------- */

export interface AssetFile { path: string; bytes: Uint8Array }
export interface AssetRule { path: string; platform: string; width?: number; height?: number; opaque?: boolean; alpha?: boolean; kind?: 'png' | 'ico' | 'icns' | 'svg' | 'json' | 'xml'; icoSizes?: number[]; icnsTypes?: string[] }
export interface ValidationLine { platform: string; path: string; ok: boolean; message: string }

/** The rules for every generated icon. */
export function iconRules(): AssetRule[] {
  const r: AssetRule[] = [
    { platform: 'iOS', path: 'app-icons/ios/AppIcon.appiconset/AppIcon-1024.png', width: 1024, height: 1024, opaque: true },
    { platform: 'iOS', path: 'app-icons/ios/AppIcon.appiconset/AppIcon-1024-dark.png', width: 1024, height: 1024 },
    { platform: 'iOS', path: 'app-icons/ios/AppIcon.appiconset/AppIcon-1024-tinted.png', width: 1024, height: 1024 },
    { platform: 'iOS', path: 'app-icons/ios/AppIcon.appiconset/Contents.json', kind: 'json' },
    ...MACOS_ICON_SIZES.map(({ size, scale }) => ({ platform: 'macOS', path: `app-icons/macos/AppIcon.appiconset/${macosFile(size, scale)}`, width: size * scale, height: size * scale, alpha: true })),
    { platform: 'macOS', path: 'app-icons/macos/AppIcon.appiconset/Contents.json', kind: 'json' },
    { platform: 'macOS', path: 'app-icons/macos/AppIcon.icns', kind: 'icns', icnsTypes: ICNS_TYPES.map((t) => t.type) },
    ...ANDROID_DENSITIES.flatMap((d) => [
      { platform: 'Android', path: `app-icons/android/res/mipmap-${d.name}/ic_launcher.png`, width: d.legacy, height: d.legacy },
      { platform: 'Android', path: `app-icons/android/res/mipmap-${d.name}/ic_launcher_round.png`, width: d.legacy, height: d.legacy },
      { platform: 'Android', path: `app-icons/android/res/mipmap-${d.name}/ic_launcher_foreground.png`, width: d.adaptive, height: d.adaptive, alpha: true },
      { platform: 'Android', path: `app-icons/android/res/mipmap-${d.name}/ic_launcher_monochrome.png`, width: d.adaptive, height: d.adaptive, alpha: true },
    ]),
    { platform: 'Android', path: 'app-icons/android/res/mipmap-anydpi-v26/ic_launcher.xml', kind: 'xml' },
    { platform: 'Android', path: 'app-icons/android/res/mipmap-anydpi-v26/ic_launcher_round.xml', kind: 'xml' },
    { platform: 'Android', path: 'app-icons/android/res/values/ic_launcher_background.xml', kind: 'xml' },
    { platform: 'Android', path: 'app-icons/android/play-store-512.png', width: 512, height: 512, alpha: true },
    { platform: 'Web', path: 'web/favicon.ico', kind: 'ico', icoSizes: [16, 32, 48] },
    { platform: 'Web', path: 'web/favicon.svg', kind: 'svg' },
    { platform: 'Web', path: 'web/apple-touch-icon.png', width: 180, height: 180, opaque: true },
    { platform: 'Web', path: 'web/icons/icon-192.png', width: 192, height: 192 },
    { platform: 'Web', path: 'web/icons/icon-512.png', width: 512, height: 512 },
    { platform: 'Web', path: 'web/icons/maskable-192.png', width: 192, height: 192, opaque: true },
    { platform: 'Web', path: 'web/icons/maskable-512.png', width: 512, height: 512, opaque: true },
    { platform: 'Web', path: 'web/icons/monochrome-512.png', width: 512, height: 512, alpha: true },
    { platform: 'Web', path: 'web/site.webmanifest', kind: 'json' },
  ];
  return r;
}

/** Checks the generated files against each platform's sizes and formats. */
export function validateIcons(files: AssetFile[], rules = iconRules()): ValidationLine[] {
  const byPath = new Map(files.map((f) => [f.path, f.bytes]));
  return rules.map((rule) => {
    const bytes = byPath.get(rule.path);
    const line = (ok: boolean, message: string): ValidationLine => ({ platform: rule.platform, path: rule.path, ok, message });
    if (!bytes) return line(false, 'Missing.');
    const kind = rule.kind ?? 'png';
    if (kind === 'json') { try { JSON.parse(new TextDecoder().decode(bytes)); return line(true, 'Valid JSON.'); } catch { return line(false, 'Not valid JSON.'); } }
    if (kind === 'xml') return /^<\?xml[\s\S]*<\/(adaptive-icon|resources)>\s*$/.test(new TextDecoder().decode(bytes)) ? line(true, 'Valid resource XML.') : line(false, 'Not a valid resource file.');
    if (kind === 'svg') return /^<svg[\s\S]*<\/svg>\s*$/.test(new TextDecoder().decode(bytes).trim()) ? line(true, 'SVG.') : line(false, 'Not an SVG file.');
    if (kind === 'ico') { const sizes = readIcoSizes(bytes); const missing = (rule.icoSizes ?? []).filter((s) => !sizes.includes(s)); return missing.length ? line(false, `Missing sizes ${missing.join(', ')}.`) : line(true, `ICO with ${sizes.join(', ')} px.`); }
    if (kind === 'icns') { const types = readIcnsTypes(bytes); const missing = (rule.icnsTypes ?? []).filter((t) => !types.includes(t)); return missing.length ? line(false, `Missing ${missing.join(', ')}.`) : line(true, `ICNS with ${types.length} sizes.`); }
    const info = readPngInfo(bytes);
    if (!info) return line(false, 'Not a PNG file.');
    if (info.bitDepth !== 8) return line(false, `Bit depth ${info.bitDepth}; expected 8.`);
    if ((rule.width && info.width !== rule.width) || (rule.height && info.height !== rule.height)) return line(false, `${info.width} × ${info.height} px; expected ${rule.width} × ${rule.height}.`);
    if (rule.opaque && info.hasAlphaChannel) return line(false, 'Has an alpha channel; this icon must be opaque.');
    if (rule.alpha && !info.hasAlphaChannel) return line(false, 'Needs transparency (an alpha channel).');
    return line(true, `${info.width} × ${info.height} PNG${info.hasAlphaChannel ? ' with transparency' : ', opaque'}.`);
  });
}
