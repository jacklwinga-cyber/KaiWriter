import { describe, expect, it } from 'vitest';
import { contrastRatio, newBrandProfile } from '../brand/brandProfile';
import { ensureContrast, hexToHsl, hslToHex, initialsOf, logoConcepts, patternSvg, readBrief, recommendTypography, suggestPalettes, iconSvg, ICON_NAMES } from '../brand/creative';
import { buildBrandKit, KIT_PIECES } from '../brand/brandKit';
import { analyseBalance } from '../design/balance';
import { makeShape, makeText, newArtboard, ARTBOARD_PRESETS } from '../design/model';
import { sanitizeSvg } from '../brand/logoArt';

describe('creative assistance', () => {
  it('reads the mood of a description', () => {
    expect(readBrief('Oak & Ledger Ltd', 'An independent accountancy firm helping small businesses with tax and bookkeeping.', 'Accounting').moods[0]).toBe('trust');
    expect(readBrief('Fern', 'Organic garden design and sustainable landscaping').moods[0]).toBe('growth');
    expect(readBrief('Byte', 'Cloud software and data analytics platform', 'Tech').moods).toContain('tech');
    expect(readBrief('X', '').moods).toHaveLength(3);
    expect(initialsOf('Oak & Ledger Ltd')).toBe('OL');
    expect(initialsOf('Fern')).toBe('Fe');
  });

  it('builds accessible palettes', () => {
    expect(hslToHex(...hexToHsl('#336699'))).toBe('#336699');
    expect(contrastRatio(ensureContrast('#BBBBBB', '#FFFFFF'), '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    const ps = suggestPalettes(readBrief('Oak', 'accountancy firm'), '#1D4E89');
    expect(ps.length).toBeGreaterThanOrEqual(4);
    for (const p of ps) {
      const get = (r: string) => p.colours.find((c) => c.role === r)!.hex;
      expect(contrastRatio(get('text'), get('background'))).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(get('primary'), get('background'))).toBeGreaterThanOrEqual(4.5);
      expect(p.colours.every((c) => /^#[0-9A-F]{6}$/i.test(c.hex))).toBe(true);
    }
  });

  it('recommends bundled fonts and draws valid, safe logo concepts', () => {
    const r = readBrief('Oak & Ledger', 'accountancy');
    const fonts = recommendTypography(r);
    expect(fonts[0].moods).toContain('trust');
    const cs = logoConcepts(r, 'Numbers made simple', suggestPalettes(r), fonts);
    expect(cs).toHaveLength(6);
    expect(cs.some((c) => c.style.startsWith('monogram'))).toBe(true);
    for (const c of cs) for (const svg of [c.symbol, c.horizontal, c.stacked]) {
      expect(new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror')).toBeNull();
      expect(sanitizeSvg(svg).length).toBeGreaterThan(100);
    }
    expect(cs[0].horizontal).toContain('Oak &amp; Ledger');
    for (const k of ['dots', 'waves', 'triangles', 'blobs'] as const) expect(new DOMParser().parseFromString(patternSvg(k, { bg: '#fff', a: '#123456', b: '#abcdef' }), 'image/svg+xml').querySelector('parsererror')).toBeNull();
    expect(ICON_NAMES.every((n) => iconSvg(n, '#fff', '#123456').includes('<path') || iconSvg(n, '#fff', '#123456').includes('<rect'))).toBe(true);
  });

  it('lays out stationery and a marketing kit from a brand', () => {
    const p = newBrandProfile('Oak & Ledger');
    p.company = { ...p.company, tradingName: 'Oak & Ledger', tagline: 'Numbers made simple', phone: '020 7946 0000', email: 'hello@oakledger.example', website: 'https://oakledger.example', address: '1 High Street\nLondon' };
    const logo = { url: 'data:image/svg+xml,x', w: 600, h: 200 };
    const st = buildBrandKit(p, 'stationery', { logo, logoLight: logo, symbolLight: null, graphic: null });
    expect(st.artboards.map((a) => a.name)).toEqual(KIT_PIECES.stationery.map((k) => k.label));
    const xs = st.artboards.map((a) => a.x);
    expect(new Set(xs).size).toBe(xs.length);
    const letter = st.artboards.find((a) => a.name.startsWith('Letterhead'))!;
    expect(letter.children.some((n) => n.type === 'image')).toBe(true);
    expect(JSON.stringify(letter.children)).toContain('oakledger.example');
    const mk = buildBrandKit(p, 'marketing', { logo: null, logoLight: null, symbolLight: null, graphic: null });
    expect(mk.artboards).toHaveLength(KIT_PIECES.marketing.length);
    // No logo: the name is set as text instead.
    expect(JSON.stringify(mk.artboards[0].children)).toContain('Oak & Ledger');
  });

  it('analyses balance and text contrast', () => {
    const a = newArtboard(ARTBOARD_PRESETS.find((x) => x.id === 'a4')!);
    a.children = [makeShape('rect', { x: 20, y: 20, w: 200, h: 300 }, '#111111')];
    const r = analyseBalance(a);
    expect(r.centroid.x).toBeLessThan(0.3);
    expect(r.verdict).toMatch(/Heavy to the left and top/);
    const panel = makeShape('rect', { x: 0, y: 400, w: a.w, h: 200 }, '#FFDD55');
    const light = makeText('Pale on yellow', { x: 50, y: 450, w: 300, h: 30 }, { colour: '#FFFFFF', fontSize: 12 });
    const ok = makeText('Dark on yellow', { x: 50, y: 500, w: 300, h: 30 }, { colour: '#111111', fontSize: 12 });
    a.children = [panel, light, ok];
    const r2 = analyseBalance(a);
    expect(r2.texts.find((t) => t.nodeId === light.id)!.ratio).toBeLessThan(2);
    expect(r2.texts.find((t) => t.nodeId === ok.id)!.ratio).toBeGreaterThan(10);
    expect(r2.issues.some((i) => i.nodeId === light.id && i.level === 'problem')).toBe(true);
  });
});

it('keeps generated stationery text readable', () => {
  const p = newBrandProfile('Oak & Ledger');
  p.colours = [{ id: '1', name: 'P', hex: '#1D3557', role: 'primary' }, { id: '2', name: 'S', hex: '#8FB8DE', role: 'secondary' }, { id: '3', name: 'A', hex: '#F1C40F', role: 'accent' }, { id: '4', name: 'B', hex: '#FFFFFF', role: 'background' }];
  p.company = { ...p.company, tradingName: 'Oak & Ledger', tagline: 'Numbers made simple' };
  for (const kind of ['stationery', 'marketing'] as const) {
    const d = buildBrandKit(p, kind, { logo: null, logoLight: null, symbolLight: null, graphic: null });
    for (const a of d.artboards) {
      const r = analyseBalance(a);
      expect(r.issues.filter((i) => i.level === 'problem'), `${a.name}: ${JSON.stringify(r.issues)}`).toHaveLength(0);
    }
  }
});
