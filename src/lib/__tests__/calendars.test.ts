import { describe, expect, it } from 'vitest';
import { bankHolidays, buildCalendar, buildPlanner, easterSunday, isoWeek, monthWeeks, startOfWeek, weekdayNames, PLANNER_KINDS, themeFromBrand } from '../design/calendars';
import { walk, type Design, type DesignNode } from '../design/model';
import { normalizeDesign } from '../design/designStore';
import { artboardSvg, type Measure } from '../design/render';
import { exportDesignPdf } from '../design/pdfExport';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setFontByteReader, setLocalFontReader } from '../design/fonts';

setFontByteReader(async (url) => {
  const clean = url.split('?')[0].replace(/^\/@fs/, '');
  const path = clean.startsWith('/node_modules/') ? resolve(clean.slice(1)) : clean.startsWith('/') && clean.includes('node_modules') ? clean : resolve(clean.replace(/^\//, ''));
  return new Uint8Array(await readFile(path));
});
setLocalFontReader(async () => null);

const measure: Measure = (text, font) => text.length * (parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '16') * 0.5);

const all = (d: Design) => { const out: DesignNode[] = []; for (const a of d.artboards) walk(a.children, (n) => out.push(n)); return out; };
const texts = (d: Design) => all(d).flatMap((n) => (n.type === 'text' ? [n.text] : []));

describe('calendar dates', () => {
  it('finds Easter and UK bank holidays with substitute days', () => {
    expect(easterSunday(2025)).toBe('2025-04-20');
    expect(easterSunday(2027)).toBe('2027-03-28');
    const ew27 = bankHolidays(2027, 'england-wales');
    expect([...ew27.keys()].sort()).toEqual(['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28']);
    const ew22 = bankHolidays(2022, 'england-wales');
    expect(ew22.get('2022-12-26')).toBe('Boxing Day');
    expect(ew22.get('2022-12-27')).toBe('Christmas Day (substitute day)');
    const sc22 = bankHolidays(2022, 'scotland');
    expect(sc22.has('2022-01-03') && sc22.has('2022-01-04') && sc22.has('2022-08-01') && sc22.has('2022-11-30')).toBe(true);
    expect([...sc22.values()]).not.toContain('Easter Monday');
    expect(bankHolidays(2027, 'northern-ireland').get('2027-03-17')).toBe('St Patrick’s Day');
    expect(bankHolidays(2027, 'none').size).toBe(0);
  });

  it('lays out weeks from Monday or Sunday and numbers ISO weeks', () => {
    expect(monthWeeks(2027, 1, 1)).toHaveLength(4); // February 2027 starts on a Monday
    expect(monthWeeks(2027, 1, 0)[0].slice(0, 2)).toEqual([0, 1]);
    expect(weekdayNames(1)[0]).toBe('Mon');
    expect(weekdayNames(0, 'long')[0]).toBe('Sunday');
    expect(isoWeek('2027-01-01')).toBe(53);
    expect(isoWeek('2027-01-04')).toBe(1);
    expect(startOfWeek('2027-01-07', 1)).toBe('2027-01-04');
  });
});

describe('calendar and planner designs', () => {
  it('builds a 12-page calendar of editable objects that survives save and reopen', () => {
    const d = buildCalendar({ year: 2027, layout: 'months', holidays: 'england-wales' });
    expect(d.artboards.map((a) => a.name)).toEqual(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m) => `${m} 2027`));
    const xs = d.artboards.map((a) => a.x);
    expect(new Set(xs).size).toBe(12);
    expect(texts(d)).toContain('Christmas Day (substitute day)');
    expect(texts(d).filter((t) => t === '31')).toHaveLength(7);
    const again = normalizeDesign(JSON.parse(JSON.stringify(d)))!;
    expect(all(again).length).toBe(all(d).length);
    expect(artboardSvg(again.artboards[0], { measure })).toContain('January');
  });

  it('builds a year on one page and a month calendar that starts mid-year', () => {
    const y = buildCalendar({ year: 2027, layout: 'year', size: 'a4l' });
    expect(y.artboards).toHaveLength(1);
    expect(texts(y).filter((t) => /^(January|December)$/.test(t))).toHaveLength(2);
    const m = buildCalendar({ year: 2027, startMonth: 8, months: 6, photo: false, weekNumbers: true });
    expect(m.artboards.map((a) => a.name)[0]).toBe('September 2027');
    expect(m.artboards.at(-1)!.name).toBe('February 2028');
    expect(all(m).some((n) => n.name === 'Photo area')).toBe(false);
    expect(all(m).some((n) => n.name === 'Week numbers')).toBe(true);
  });

  it('builds every planner kind inside its page', () => {
    for (const [kind] of PLANNER_KINDS) {
      const d = buildPlanner({ kind, start: '2027-01-07', pages: 2 });
      expect(d.artboards, kind).toHaveLength(2);
      for (const a of d.artboards) for (const n of all({ ...d, artboards: [a] })) {
        if (n.type === 'group') continue;
        expect(n.x, `${kind} ${n.name}`).toBeGreaterThanOrEqual(-0.5);
        expect(n.y + n.h, `${kind} ${n.name}`).toBeLessThanOrEqual(a.h + 0.5);
        expect(n.x + n.w, `${kind} ${n.name}`).toBeLessThanOrEqual(a.w + 0.5);
      }
    }
    expect(texts(buildPlanner({ kind: 'weekly', start: '2027-01-07' }))[1]).toMatch(/^Monday 4 January 2027 – Sunday 10 January 2027 · Week 1$/);
    expect(texts(buildPlanner({ kind: 'daily', start: '2027-01-07', fromHour: 8, toHour: 18 }))).toContain('17:00');
    expect(texts(buildPlanner({ kind: 'habit', start: '2027-02-01' }))).toContain('28');
    expect(texts(buildPlanner({ kind: 'habit', start: '2027-02-01' }))).not.toContain('29');
  });

  it('uses brand colours and fonts', () => {
    const th = themeFromBrand({ colours: [{ role: 'primary', hex: '#112233' }, { role: 'accent', hex: '#AA5500' }], typography: { heading: { family: 'Lora', weight: 700 }, body: { family: 'Inter' } } });
    const d = buildCalendar({ year: 2027, months: 1, theme: th });
    const month = all(d).find((n) => n.type === 'text' && n.name === 'Month');
    expect(month && month.type === 'text' && [month.colour, month.fontFamily]).toEqual(['#112233', 'Lora']);
  });

  it('exports every month of a calendar to one PDF', async () => {
    const d = buildCalendar({ year: 2027, photo: false });
    const bytes = await exportDesignPdf(d, d.artboards.map((a) => a.id), { colour: 'rgb', text: 'embed', includeBleed: false }, measure);
    const head = new TextDecoder('latin1').decode(bytes);
    expect(head.startsWith('%PDF-')).toBe(true);
    expect(head.match(/\/Type\s*\/Page\b/g)).toHaveLength(12);
  }, 30000);
});
