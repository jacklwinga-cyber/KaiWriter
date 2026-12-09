import { describe, it, expect } from 'vitest';
import { fillPageFields, normalizeSectionSettings, pageNumbers, sectionBreakLabel, sectionLayouts } from '../sections';
import { headerFooterText } from '../docxSectionImport';

const base = { pageSize: 'A4', orientation: 'Portrait', margins: 'Normal', headerText: 'Doc header', showPageNumbers: true };

describe('sections', () => {
  it('carries settings on from the section before, as Word links to previous', () => {
    const [a, b, c] = sectionLayouts(base, [
      { start: 'nextPage', settings: { orientation: 'Landscape', headerText: 'Annex' } },
      { start: 'continuous', settings: { columns: 2, pageNumberStart: 1 } },
    ]);
    expect(a.headerText).toBe('Doc header');
    expect(b).toMatchObject({ orientation: 'Landscape', headerText: 'Annex', showPageNumbers: true });
    expect(c).toMatchObject({ orientation: 'Landscape', headerText: 'Annex', columns: 2, pageNumberStart: 1 });
  });
  it('numbers pages on, restarting where a section says so', () => {
    const layouts = sectionLayouts({ ...base, pageNumberStart: 5 }, [{ start: 'nextPage', settings: { pageNumberStart: 1 } }, { start: 'nextPage', settings: {} }]);
    expect(pageNumbers([0, 0, 1, 1, 2], layouts)).toEqual([5, 6, 1, 2, 3]);
  });
  it('keeps only valid settings', () => {
    expect(normalizeSectionSettings({ orientation: 'Sideways', columns: 7, pageNumberStart: -2, headerText: 5, margins: 'Custom' })).toEqual({});
    expect(normalizeSectionSettings({ orientation: 'Landscape', columns: 2, footerText: 'f', pageNumberStart: 3 })).toEqual({ orientation: 'Landscape', columns: 2, footerText: 'f', pageNumberStart: 3 });
  });
  it('labels breaks as Word does and fills page fields', () => {
    expect(sectionBreakLabel('continuous', {})).toBe('Section Break (Continuous)');
    expect(sectionBreakLabel('nextPage', { orientation: 'Landscape' })).toBe('Section Break (Next Page) · Landscape');
    expect(fillPageFields('Page {page} of {pages}', 3, 9)).toBe('Page 3 of 9');
  });
  it('reads Word header text with page fields', () => {
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const xml = `<w:ftr ${W}><w:p><w:r><w:t xml:space="preserve">Page </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/><w:instrText>PAGE</w:instrText><w:fldChar w:fldCharType="separate"/><w:t>7</w:t><w:fldChar w:fldCharType="end"/></w:r><w:r><w:t xml:space="preserve"> of </w:t></w:r><w:fldSimple w:instr=" NUMPAGES "><w:r><w:t>9</w:t></w:r></w:fldSimple></w:p></w:ftr>`;
    expect(headerFooterText(xml)).toBe('Page {page} of {pages}');
  });
});
