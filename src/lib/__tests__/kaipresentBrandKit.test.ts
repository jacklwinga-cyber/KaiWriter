import { describe, expect, it } from 'vitest';
import { addContactSlide, applyBrandLook, brandLookFromKit, isDark, pickLogo, type BrandLook } from '../present/brand';
import { parseBrandKit } from '../../../packages/kaibrand-kit/src/index';
import { addLayoutSlide } from '../present/layouts';
import { newPresentation, normalizePresentation, SLIDE_SIZES } from '../present/model';
import { asTemplate, fromTemplate } from '../present/store';
import { artboardAsGroup, studioArtboards } from '../present/studioAssets';
import { makeShape, makeText, nodeBounds, type Artboard, type Design } from '../design/model';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const kitFile = {
  format: 'kaihub-brand-kit', version: 1, name: 'JL Interiors',
  company: { name: 'JL Interiors Ltd', tagline: 'Homes done properly', phone: '07700 900123', email: 'hello@example.co.uk', website: 'example.co.uk', address: '1 High St\nLeeds' },
  colours: [{ name: 'Navy', hex: '#14213D', role: 'primary' }, { name: 'Gold', hex: '#C9A227', role: 'secondary' }, { name: 'Paper', hex: '#FFFFFF', role: 'background' }],
  fonts: { heading: { family: 'Tinos', weight: 700 }, body: { family: 'Arimo', weight: 400 } },
  logo: { dataUrl: PNG, width: 400, height: 100 }, logoOnDark: { dataUrl: 'data:image/png;base64,AAAA', width: 400, height: 100 },
};
const deck = () => {
  let p = newPresentation('Deck', SLIDE_SIZES[0]);
  p = { ...p, deck: { ...p.deck, artboards: [] }, slides: {} };
  p = addLayoutSlide(p, 'title').presentation;
  return addLayoutSlide(p, 'title-content').presentation;
};

describe('Brand kit on a presentation', () => {
  const look: BrandLook = brandLookFromKit(parseBrandKit(kitFile).kit);
  it('reads a KaiBrand Kit into a theme, logos, company and contact', () => {
    expect(look.theme).toMatchObject({ heading: '#14213D', accent: '#C9A227', background: '#FFFFFF', headingFont: 'Tinos', bodyFont: 'Arimo' });
    expect(look.company).toBe('JL Interiors Ltd');
    expect(look.contact.website).toBe('https://example.co.uk');
  });
  it('picks the logo for the background', () => {
    expect(isDark('#14213D')).toBe(true); expect(isDark('#FFFFFF')).toBe(false);
    expect(pickLogo(look, 'auto', '#FFFFFF')?.src).toBe(PNG);
    expect(pickLogo(look, 'auto', '#000000')?.src).toBe('data:image/png;base64,AAAA');
    expect(pickLogo(look, 'none', '#FFFFFF')).toBeNull();
  });
  it('applies colours, fonts, footer and logo in one step, keeping a footer someone wrote', () => {
    const p = applyBrandLook(deck(), look);
    expect(p.theme?.heading).toBe('#14213D');
    expect(p.master).toMatchObject({ footer: 'JL Interiors Ltd', showFooter: true, logo: PNG, showLogo: true });
    expect(p.deck.artboards[1].children.some((n) => n.id.endsWith('-kpm-logo'))).toBe(true);
    const own = applyBrandLook({ ...deck(), master: { footer: 'Kitchen proposal', showFooter: true, showNumber: true, showLogo: false, skipTitle: true } }, look);
    expect(own.master?.footer).toBe('Kitchen proposal');
    const one = applyBrandLook(deck(), look, { ids: [deck().deck.artboards[0].id] });
    expect(one.master?.logo).toBe(PNG);
  });
  it('adds a contact slide from the company details', () => {
    const r = addContactSlide(deck(), look)!;
    const slide = r.presentation.deck.artboards.at(-1)!;
    const text = slide.children.filter((n) => n.type === 'text').map((n) => (n as { text: string }).text).join('\n');
    expect(text).toContain('Contact JL Interiors Ltd');
    expect(text).toContain('Phone: 07700 900123');
    expect(text).toContain('Web: example.co.uk');
    expect(text).toContain('1 High St, Leeds');
    expect(text).toContain('Homes done properly');
    expect(addContactSlide(deck(), { ...look, contact: { phone: '', email: '', website: '', address: '' } })).toBeNull();
  });
});

describe('Company templates', () => {
  it('saves a copy as a template and makes new presentations from it without changing it', () => {
    const p = applyBrandLook(deck(), brandLookFromKit(parseBrandKit(kitFile).kit));
    const t = normalizePresentation(JSON.parse(JSON.stringify(asTemplate(p, 'JL proposal', 'Company templates'))))!;
    expect(t.template?.category).toBe('Company templates');
    expect(t.id).not.toBe(p.id);
    expect(t.deck.artboards[0].id).not.toBe(p.deck.artboards[0].id);
    const made = fromTemplate(t);
    expect(made.template).toBeUndefined();
    expect(made.name).toBe('JL proposal');
    expect(made.id).not.toBe(t.id);
    expect(made.master?.footer).toBe('JL Interiors Ltd');
  });
});

describe('KaiStudio designs on slides', () => {
  const art: Artboard = { id: 'a1', name: 'Badge', x: 0, y: 0, w: 400, h: 200, background: '#FFEEDD', unit: 'px', bleed: 0, safe: 0,
    children: [makeShape('ellipse', { x: 50, y: 50, w: 100, h: 100 }, '#FF0000'), makeText('Hi', { x: 200, y: 80, w: 100, h: 40 }, { fontSize: 20 })] };
  it('lists artboards that have something on them', () => {
    const d = { artboards: [art, { ...art, id: 'a2', children: [] }], name: 'Logo work' } as unknown as Design;
    expect(studioArtboards([d]).map((x) => x.artboard.id)).toEqual(['a1']);
  });
  it('copies an artboard as one editable group fitted to the box, leaving the original alone', () => {
    const g = artboardAsGroup(art, 'Badge', { x: 100, y: 100, w: 200, h: 200 })!;
    const b = nodeBounds(g);
    expect(b.w).toBeCloseTo(200); expect(b.h).toBeCloseTo(100);
    expect(b.x).toBeCloseTo(100); expect(b.y).toBeCloseTo(150);
    expect(g.children.map((c) => c.type)).toEqual(['rect', 'ellipse', 'text']);
    expect(g.children[2]).toMatchObject({ fontSize: 10 });
    expect(g.children.every((c) => c.id !== art.children[0].id && c.id !== art.children[1].id)).toBe(true);
    expect(art.children[0]).toMatchObject({ x: 50, w: 100 });
  });
});
