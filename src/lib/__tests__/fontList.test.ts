import { describe, it, expect, beforeEach } from 'vitest';
import JSZip from 'jszip';
import { FONT_CHOICES, fontLabel, fontSizeInPoints, recentFonts, rememberFont, stepFontSize } from '../fontList';
import { lexicalToDocxBlob } from '../exportDocx';

describe('font list', () => {
  beforeEach(() => localStorage.clear());

  it('names fonts, including older saved values', () => {
    expect(fontLabel('Calibri, Carlito, sans-serif')).toBe('Calibri');
    expect(fontLabel('"Times New Roman", Times, serif')).toBe('Times New Roman');
    expect(fontLabel('"My Font", sans-serif')).toBe('My Font');
    expect(fontLabel('')).toBe('Default');
  });

  it('remembers the five most recent fonts, newest first', () => {
    for (const f of FONT_CHOICES.slice(0, 6)) rememberFont(f.value);
    rememberFont(FONT_CHOICES[2].value);
    expect(recentFonts().map((f) => f.label)).toEqual(['Arial', 'Inter', 'Courier New', 'Times New Roman', 'Cambria']);
  });

  it('steps sizes like Word and reads sizes as points', () => {
    expect(stepFontSize('11', 1)).toBe('12');
    expect(stepFontSize('12', 1)).toBe('14');
    expect(stepFontSize('72', 1)).toBe('73');
    expect(stepFontSize('8', -1)).toBe('7');
    expect(fontSizeInPoints('16px')).toBe(12);
    expect(fontSizeInPoints('11pt')).toBe(11);
  });

  it('exports the Word font name and point size, not the stand-in', async () => {
    const doc = { root: { type: 'root', children: [{ type: 'paragraph', children: [
      { type: 'text', text: 'Hi', format: 0, style: 'font-family: Calibri, Carlito, sans-serif; font-size: 11pt' },
    ] }] } };
    const xml = await (await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'D'))).file('word/document.xml')!.async('string');
    expect(xml).toMatch(/w:ascii="Calibri"/);
    expect(xml).not.toContain('Carlito');
    expect(xml).toContain('<w:sz w:val="22"/>');
  });
});
