// @vitest-environment jsdom
import { beforeEach, describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { autoFormatEdit, DEFAULT_AUTOFORMAT, isBorderLineText, ordinalSuffix } from '../../components/editor/autoformat/autoFormatRules';
import {
  _resetAutoCorrectCache,
  deleteCorrection,
  getAutoCorrectEntries,
  resetCorrections,
  setCorrection,
} from '../../components/editor/autoformat/autoCorrectList';
import { lexicalToDocxBlob } from '../exportDocx';

const opts = DEFAULT_AUTOFORMAT;

describe('Ordinals', () => {
  it('raises the suffix when the word ends', () => {
    expect(autoFormatEdit('the 1st ', opts)).toEqual({ start: 5, end: 7, text: 'st', superscript: true });
    expect(autoFormatEdit('22nd,', opts)).toEqual({ start: 2, end: 4, text: 'nd', superscript: true });
    expect(autoFormatEdit('113th ', opts)).toMatchObject({ text: 'th', superscript: true });
  });

  it('leaves wrong suffixes, codes and the option off alone', () => {
    expect(autoFormatEdit('1th ', opts)).toBeNull();
    expect(autoFormatEdit('A1st ', opts)).toBeNull();
    expect(autoFormatEdit('1st ', { ...opts, ordinals: false })).toBeNull();
    expect([1, 2, 3, 4, 11, 12, 13, 21, 101, 111].map(ordinalSuffix)).toEqual(['st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'st', 'st', 'th']);
  });
});

describe('Border lines', () => {
  it('recognises the lines Word turns into borders', () => {
    for (const t of ['---', '***', '___', '===', '-----']) expect(isBorderLineText(t)).toBe(true);
    for (const t of ['--', '-- -', 'a---', '']) expect(isBorderLineText(t)).toBe(false);
  });

  it('does not turn the third hyphen into a dash', () => {
    expect(autoFormatEdit('--- ', opts)).toBeNull();
    expect(autoFormatEdit('word--x', opts)).toMatchObject({ text: '—' });
  });

  it('exports a horizontal line to Word as a border', async () => {
    const doc = { root: { type: 'root', children: [{ type: 'horizontalrule', version: 1 }] } };
    const xml = await (await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'D'))).file('word/document.xml')!.async('string');
    expect(xml).toMatch(/<w:pBdr><w:bottom w:val="single"/);
  });
});

describe('AutoCorrect list', () => {
  beforeEach(() => {
    localStorage.clear();
    _resetAutoCorrectCache();
  });

  it('adds, changes and deletes corrections, kept on the device', () => {
    expect(setCorrection('kw', 'KaiWriter')).toBeNull();
    expect(getAutoCorrectEntries().kw).toBe('KaiWriter');
    expect(autoFormatEdit('use kw ', opts, { entries: getAutoCorrectEntries() })).toMatchObject({ text: 'KaiWriter' });
    _resetAutoCorrectCache(); // as after a reload
    expect(getAutoCorrectEntries().kw).toBe('KaiWriter');
    deleteCorrection('teh'); // a built-in
    expect(getAutoCorrectEntries().teh).toBeUndefined();
    expect(autoFormatEdit('see teh ', opts, { entries: getAutoCorrectEntries() })).toBeNull();
    resetCorrections();
    expect(getAutoCorrectEntries().teh).toBe('the');
    expect(getAutoCorrectEntries().kw).toBeUndefined();
  });

  it('refuses entries the rules could never match', () => {
    expect(setCorrection('two words', 'x')).toMatch(/single word/);
    expect(setCorrection('abc', '  ')).toMatch(/replace it with/);
    expect(setCorrection('abc', 'ABC')).toMatch(/same/);
  });

  it('never corrects words in the personal dictionary', () => {
    const isKnownWord = (w: string) => w.toLowerCase() === 'teh';
    expect(autoFormatEdit('see teh ', opts, { isKnownWord })).toBeNull();
    expect(autoFormatEdit('see adn ', opts, { isKnownWord })).toMatchObject({ text: 'and' });
  });
});
