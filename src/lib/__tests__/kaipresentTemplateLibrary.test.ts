import { describe, expect, it } from 'vitest';
import { SLIDE_SIZES, newPresentation, type Presentation } from '../present/model';
import { LAYOUTS, THEMES, layoutSlots } from '../present/layouts';
import { PRESENTATION_TEMPLATES, SLIDE_LIBRARY, TEMPLATE_COLLECTIONS, addLibrarySlide, presentationFromTemplate, recommendTemplates, searchTemplates, templateCover } from '../present/templates';
import { AUDIENCES } from '../present/story';

const size = SLIDE_SIZES[0];
const LEGACY = ['renovation-proposal', 'progress-report', 'business-pitch', 'training-session', 'product-launch', 'portfolio'];
const isTable = (n: { type: string; data?: { kind?: string } }) => n.type === 'group' && n.data?.kind === 'table';

describe('Template library', () => {
  it('has a wide range of original templates in every collection, all valid', () => {
    expect(PRESENTATION_TEMPLATES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(PRESENTATION_TEMPLATES.map((t) => t.id)).size).toBe(PRESENTATION_TEMPLATES.length);
    for (const c of TEMPLATE_COLLECTIONS) expect(PRESENTATION_TEMPLATES.filter((t) => t.category === c).length, c).toBeGreaterThanOrEqual(6);
    const layouts = new Set(LAYOUTS.map((l) => l.id));
    const audiences = new Set(AUDIENCES.map((a) => a.id));
    const th = THEMES[0];
    for (const t of PRESENTATION_TEMPLATES) {
      expect(THEMES.some((x) => x.id === t.theme), t.id).toBe(true);
      expect(t.audiences.every((a) => audiences.has(a)), t.id).toBe(true);
      expect(t.slides[0][0], `${t.id} opens with a title`).toBe('title');
      for (const [layout, fill] of t.slides) {
        expect(layouts.has(layout), `${t.id}: ${layout}`).toBe(true);
        const roles = new Set(layoutSlots(layout, size.w, size.h, th).map((s) => s.role));
        for (const k of Object.keys(fill)) if (!['notes', 'name', 'table', 'tableNote'].includes(k)) expect(roles.has(k as never), `${t.id}: ${layout} has no ${k}`).toBe(true);
      }
    }
  });

  it('never states a money figure in the new templates; amounts to fill in are bracketed', () => {
    for (const t of PRESENTATION_TEMPLATES.filter((x) => !LEGACY.includes(x.id))) {
      const text = JSON.stringify(t.slides).replace(/\[[^\]]*\]/g, '');
      expect(text, t.id).not.toMatch(/£\s?\d/);
    }
  });

  it('every template makes an editable presentation with its slides, theme and tables', () => {
    for (const t of PRESENTATION_TEMPLATES) {
      const p = presentationFromTemplate(t.id, size)!;
      expect(p.deck.artboards.length, t.id).toBe(t.slides.length);
      expect(p.theme?.id).toBe(t.theme);
      const tables = p.deck.artboards.flatMap((a) => a.children.filter(isTable));
      expect(tables.length, t.id).toBe(t.slides.filter(([, f]) => f.table).length);
      expect(templateCover(t.id, size)?.children.length).toBeGreaterThan(0);
    }
    const g = presentationFromTemplate('gantt-chart', size)!;
    const table = g.deck.artboards[1].children.find(isTable) as unknown as { data: { rows: string[][]; accent: string } };
    expect(table.data.rows[0]).toEqual(['Task', 'Owner', 'Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6']);
    expect(table.data.accent).toBe(THEMES.find((x) => x.id === 'clean')!.accent);
  });

  it('a template can be made in another theme (a brand, say) without changing the template', () => {
    const slate = THEMES.find((x) => x.id === 'slate')!;
    const p = presentationFromTemplate('lesson', size, (n) => n, slate)!;
    expect(p.theme?.id).toBe('slate');
    expect(p.deck.artboards[0].background).toBe(slate.background);
    expect(PRESENTATION_TEMPLATES.find((t) => t.id === 'lesson')!.theme).toBe('forest');
  });

  it('finds templates from ordinary words, including other words for the same thing', () => {
    expect(searchTemplates(PRESENTATION_TEMPLATES, { query: 'gantt' })[0].id).toBe('gantt-chart');
    expect(searchTemplates(PRESENTATION_TEMPLATES, { query: 'programme of work' }).map((t) => t.id)).toContain('gantt-chart');
    expect(searchTemplates(PRESENTATION_TEMPLATES, { query: 'raci' })[0].id).toBe('responsibility-matrix');
    expect(searchTemplates(PRESENTATION_TEMPLATES, { query: 'who does what' })[0].id).toBe('responsibility-matrix');
    expect(recommendTemplates(PRESENTATION_TEMPLATES, 'a quote for a bathroom refit').map((t) => t.id)).toEqual(expect.arrayContaining(['client-quotation']));
    expect(recommendTemplates(PRESENTATION_TEMPLATES, 'toolbox talk for the site team').map((t) => t.id)).toEqual(expect.arrayContaining(['health-safety']));
    expect(searchTemplates(PRESENTATION_TEMPLATES, { query: 'xyzzy nonsense' })).toEqual([]);
  });

  it('filters by collection, audience, style and length, and to favourites', () => {
    const edu = searchTemplates(PRESENTATION_TEMPLATES, { collection: 'Education' });
    expect(edu.length).toBeGreaterThanOrEqual(6);
    expect(edu.every((t) => t.category === 'Education')).toBe(true);
    expect(searchTemplates(PRESENTATION_TEMPLATES, { audience: 'investors' }).every((t) => t.audiences.includes('investors'))).toBe(true);
    expect(searchTemplates(PRESENTATION_TEMPLATES, { style: 'Minimal' }).every((t) => t.style === 'Minimal')).toBe(true);
    expect(searchTemplates(PRESENTATION_TEMPLATES, { length: 'short' }).every((t) => t.slides.length <= 5)).toBe(true);
    expect(searchTemplates(PRESENTATION_TEMPLATES, { only: ['lesson', 'gantt-chart'] }).map((t) => t.id).sort()).toEqual(['gantt-chart', 'lesson']);
    expect(searchTemplates(PRESENTATION_TEMPLATES, { collection: 'Business', query: 'kitchen' })).toEqual([]);
  });
});

describe('Ready-made slides', () => {
  it('cover the common slide types', () => {
    const ids = SLIDE_LIBRARY.map((s) => s.id);
    for (const id of ['title', 'agenda', 'executive-summary', 'problem', 'solution', 'comparison', 'financial-summary', 'timeline', 'milestones', 'roadmap', 'team', 'kpi-dashboard', 'statistics', 'table', 'case-study', 'testimonial', 'conclusion', 'call-to-action']) expect(ids).toContain(id);
  });

  it('are added after the current slide in the presentation’s own theme, keeping everything else', () => {
    const slate = THEMES.find((x) => x.id === 'slate')!;
    let p: Presentation = { ...presentationFromTemplate('status-report', size)!, theme: slate };
    const before = p.deck.artboards.map((a) => a.id);
    const r = addLibrarySlide(p, 'kpi-dashboard', before[1])!;
    p = r.presentation;
    expect(p.deck.artboards.map((a) => a.id)).toEqual([before[0], before[1], r.id, ...before.slice(2)]);
    const a = p.deck.artboards[2];
    expect(a.background).toBe(slate.background);
    const table = a.children.find(isTable) as unknown as { data: { accent: string; fontFamily: string } };
    expect(table.data.accent).toBe(slate.accent);
    expect(table.data.fontFamily).toBe(slate.bodyFont);
    expect(addLibrarySlide(newPresentation('x', size), 'nope', null)).toBeNull();
  });
});

describe('Themes and template tables', () => {
  it('a new theme recolours tables still in the old theme, and leaves hand-coloured ones alone', async () => {
    const { applyTheme } = await import('../present/layouts');
    const slate = THEMES.find((x) => x.id === 'slate')!;
    const p = presentationFromTemplate('gantt-chart', size)!;
    const id = p.deck.artboards[1].id;
    const tableOf = (q: Presentation) => q.deck.artboards.find((a) => a.id === id)!.children.find(isTable) as unknown as { data: { accent: string; fontFamily: string; colour: string } };
    const after = applyTheme(p, slate);
    expect(tableOf(after).data.accent).toBe(slate.accent);
    expect(tableOf(after).data.colour).toBe('#1F2933'); // light cells: dark text stays readable on a dark theme
    // Coloured by hand: keeps its accent.
    const own = { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((a) => a.id !== id ? a : { ...a, children: a.children.map((n) => isTable(n) ? { ...n, data: { ...(n as unknown as { data: object }).data, accent: '#123456' } } : n) }) } } as Presentation;
    expect(tableOf(applyTheme(own, slate)).data.accent).toBe('#123456');
  });
});
