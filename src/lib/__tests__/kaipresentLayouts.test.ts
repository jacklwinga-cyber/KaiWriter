import { describe, expect, it } from 'vitest';
import { newPresentation, moveSlides, metaOf, duplicateSlides, normalizePresentation, type Presentation } from '../present/model';
import { LAYOUTS, THEMES, addLayoutSlide, applyMaster, applyTheme, changeLayout, fillPicture, overflowingText, splitOverflow } from '../present/layouts';
import type { TextNode } from '../design/model';

const textOf = (p: Presentation, id: string, role: string) => {
  const a = p.deck.artboards.find((x) => x.id === id)!;
  const roles = metaOf(p, id).roles ?? {};
  return a.children.find((n) => roles[n.id] === role) as TextNode | undefined;
};
const typeIn = (p: Presentation, id: string, role: string, text: string): Presentation => {
  const n = textOf(p, id, role)!;
  return { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((a) => (a.id === id ? { ...a, children: a.children.map((c) => (c.id === n.id ? { ...c, text } : c)) } : a)) } };
};

describe('KaiPresent layouts', () => {
  it('every layout fits inside the slide and records its roles', () => {
    let p = newPresentation();
    for (const l of LAYOUTS) {
      const r = addLayoutSlide(p, l.id);
      p = r.presentation;
      const a = p.deck.artboards.find((x) => x.id === r.id)!;
      for (const n of a.children) {
        expect(n.x).toBeGreaterThanOrEqual(-0.01); expect(n.y).toBeGreaterThanOrEqual(-0.01);
        expect(n.x + n.w).toBeLessThanOrEqual(a.w + 0.01); expect(n.y + n.h).toBeLessThanOrEqual(a.h + 0.01);
      }
      expect(Object.keys(metaOf(p, r.id).roles ?? {}).length).toBe(a.children.length);
      expect(metaOf(p, r.id).layout).toBe(l.id);
    }
  });

  it('changing the layout keeps typed text and anything the user added', () => {
    let p = newPresentation();
    const r = addLayoutSlide(p, 'title-content'); p = r.presentation;
    p = typeIn(p, r.id, 'title', 'Kitchen refit');
    p = typeIn(p, r.id, 'body', 'Units\nWorktops');
    const extra = { ...textOf(p, r.id, 'title')!, id: 'mine', text: 'My own note' };
    p = { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((a) => (a.id === r.id ? { ...a, children: [...a.children, extra] } : a)) } };
    const q = changeLayout(p, r.id, 'two-column');
    expect(textOf(q, r.id, 'title')!.text).toBe('Kitchen refit');
    expect(textOf(q, r.id, 'body')!.text).toBe('Units\nWorktops');
    expect(textOf(q, r.id, 'body2')!.text).toMatch(/Click twice/);
    expect(q.deck.artboards.find((a) => a.id === r.id)!.children.some((n) => n.id === 'mine')).toBe(true);
    // To a layout with no body: the typed list is kept on the slide, not deleted.
    const s = changeLayout(p, r.id, 'quote');
    expect(s.deck.artboards.find((a) => a.id === r.id)!.children.some((n) => n.type === 'text' && n.text === 'Units\nWorktops')).toBe(true);
  });

  it('a picture goes into its placeholder and survives a layout change', () => {
    let p = newPresentation();
    const r = addLayoutSlide(p, 'image-text'); p = r.presentation;
    const ph = p.deck.artboards.find((a) => a.id === r.id)!.children.find((n) => metaOf(p, r.id).roles![n.id] === 'picture')!;
    p = fillPicture(p, r.id, ph.id, 'data:image/png;base64,AAAA', 400, 300, 'Photo');
    const img = p.deck.artboards.find((a) => a.id === r.id)!.children.find((n) => n.type === 'image')!;
    expect([img.x, img.y, img.w, img.h]).toEqual([ph.x, ph.y, ph.w, ph.h]);
    const q = changeLayout(p, r.id, 'full-image');
    const moved = q.deck.artboards.find((a) => a.id === r.id)!.children.find((n) => n.type === 'image')!;
    expect(moved.w).toBe(q.size.w);
  });

  it('a theme recolours layout objects but not the user’s own, and keeps text', () => {
    let p = newPresentation();
    const r = addLayoutSlide(p, 'title-content'); p = r.presentation;
    p = typeIn(p, r.id, 'title', 'Quarterly update');
    const mine = { ...textOf(p, r.id, 'title')!, id: 'mine', colour: '#FF0000' };
    p = { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((a) => (a.id === r.id ? { ...a, children: [...a.children, mine] } : a)) } };
    const dark = THEMES.find((t) => t.id === 'slate')!;
    const q = applyTheme(p, dark);
    const a = q.deck.artboards.find((x) => x.id === r.id)!;
    expect(a.background).toBe(dark.background);
    expect(textOf(q, r.id, 'title')!.colour).toBe(dark.heading);
    expect(textOf(q, r.id, 'title')!.text).toBe('Quarterly update');
    expect((a.children.find((n) => n.id === 'mine') as TextNode).colour).toBe('#FF0000');
    expect(q.theme?.id).toBe('slate');
  });

  it('master footer and numbers follow reordering, skip title slides and survive saving and copying', () => {
    let p = newPresentation();
    const t = addLayoutSlide(p, 'title'); p = t.presentation;
    const b = addLayoutSlide(p, 'title-content'); p = b.presentation;
    p = applyMaster({ ...p, master: { footer: 'Acme Ltd', showFooter: true, showNumber: true, showLogo: false, skipTitle: true } });
    const num = (q: Presentation, id: string) => (q.deck.artboards.find((a) => a.id === id)!.children.find((n) => n.id.endsWith('-kpm-number')) as TextNode | undefined)?.text;
    expect(num(p, t.id)).toBeUndefined();
    expect(num(p, b.id)).toBe('3');
    p = applyMaster(moveSlides(p, [b.id], 0));
    expect(num(p, b.id)).toBe('1');
    expect(applyMaster(p)).toBe(p); // nothing to do: same object back
    const saved = normalizePresentation(JSON.parse(JSON.stringify(p)))!;
    expect(saved.master?.footer).toBe('Acme Ltd');
    expect(metaOf(saved, b.id).roles?.[`${b.id}-kpm-number`]).toBe('number');
    const d = duplicateSlides(saved, [b.id]);
    const copy = applyMaster(d.presentation);
    const cid = d.ids[0];
    expect(copy.deck.artboards.find((a) => a.id === cid)!.children.filter((n) => n.id.includes('-kpm-')).every((n) => n.id.startsWith(cid))).toBe(true);
  });

  it('a list too long for the slide is reported and can be split onto a continued slide', () => {
    let p = newPresentation();
    const r = addLayoutSlide(p, 'title-content'); p = r.presentation;
    p = typeIn(p, r.id, 'title', 'Scope of works');
    const items = Array.from({ length: 30 }, (_, i) => `Item ${i + 1}`).join('\n');
    const lineH = (n: TextNode) => n.text.split('\n').length * n.fontSize * n.lineHeight;
    const fit = (n: TextNode): TextNode => ({ ...n, h: lineH(n) });
    p = { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((a) => (a.id === r.id ? { ...a, children: a.children.map((c) => (c.type === 'text' && metaOf(p, r.id).roles![c.id] === 'body' ? fit({ ...c, text: items }) : c)) } : a)) } };
    const a = p.deck.artboards.find((x) => x.id === r.id)!;
    const over = overflowingText(a);
    expect(over.length).toBe(1);
    const res = splitOverflow(p, r.id, over[0].id, fit)!;
    const first = textOf(res.presentation, r.id, 'body')!;
    const next = textOf(res.presentation, res.id, 'body')!;
    expect(`${first.text}\n${next.text}`).toBe(items);
    expect(textOf(res.presentation, res.id, 'title')!.text).toBe('Scope of works (continued)');
    expect(overflowingText(res.presentation.deck.artboards.find((x) => x.id === r.id)!)).toEqual([]);
    expect(res.presentation.deck.artboards.map((x) => x.id).indexOf(res.id)).toBe(res.presentation.deck.artboards.map((x) => x.id).indexOf(r.id) + 1);
  });
});

describe('KaiPresent picture storage', async () => {
  const { packAssets, unpackAssets } = await import('../present/assets');
  it('stores a picture used on many slides once and restores it exactly', () => {
    const photo = `data:image/jpeg;base64,${'A'.repeat(200_000)}`;
    let p = newPresentation();
    for (let i = 0; i < 10; i++) {
      const r = addLayoutSlide(p, 'image-text'); p = r.presentation;
      const ph = p.deck.artboards.find((a) => a.id === r.id)!.children.find((n) => metaOf(p, r.id).roles![n.id] === 'picture')!;
      p = fillPicture(p, r.id, ph.id, photo, 800, 600, 'Site photo');
    }
    const packed = packAssets(p);
    expect(JSON.stringify(packed).length).toBeLessThan(JSON.stringify(p).length / 5);
    expect(Object.keys(packed.assets ?? {})).toHaveLength(1);
    const back = normalizePresentation(unpackAssets(JSON.parse(JSON.stringify(packed))))!;
    expect(back.deck.artboards.flatMap((a) => a.children).filter((n) => n.type === 'image' && n.src === photo)).toHaveLength(10);
    expect(JSON.stringify(back.deck)).toBe(JSON.stringify(normalizePresentation(JSON.parse(JSON.stringify(p)))!.deck));
  });
});

describe('KaiPresent layout details', () => {
  it('three short columns are plain paragraphs; title-and-content is a bulleted list', () => {
    let p = newPresentation();
    const a = addLayoutSlide(p, 'three-column'); p = a.presentation;
    const b = addLayoutSlide(p, 'title-content'); p = b.presentation;
    expect(textOf(p, a.id, 'body')!.list).toBeUndefined();
    expect(textOf(p, b.id, 'body')!.list).toBe('bullet');
  });
});

describe('KaiPresent brand theme', async () => {
  const { newBrandProfile } = await import('../brand/brandProfile');
  const { themeFromBrand } = await import('../present/layouts');
  it('takes the brand’s colours by role and its heading and body fonts', () => {
    const b = newBrandProfile('Example Builders');
    b.typography.heading.family = 'Tinos';
    const th = themeFromBrand(b);
    expect(th.heading).toBe('#162C43');
    expect(th.accent).toBe('#B68C40');
    expect(th.background).toBe('#FFFFFF');
    expect(th.headingFont).toBe('Tinos');
    expect(th.name).toBe('Example Builders');
  });
});
