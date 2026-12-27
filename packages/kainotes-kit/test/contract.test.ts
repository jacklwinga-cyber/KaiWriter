import { describe, expect, it } from 'vitest';
import { KAINOTES_FORMAT, parseNotesFile, textBlocks } from '../src/index';

describe('KaiNotes Share contract', () => {
  it('reads notes, cleaning markup and filling in missing titles', () => {
    const { file } = parseNotesFile({ format: KAINOTES_FORMAT, version: 1, notes: [{ title: 'Site <b>visit</b>', text: 'Hello' }, { text: '# Costs\nTiles' }, { nope: 1 }] });
    expect(file.notes.map((n) => n.title)).toEqual(['Site visit', 'Costs']);
  });
  it('refuses other files, newer versions and empty files', () => {
    expect(() => parseNotesFile('{"format":"x"}')).toThrow('not a KaiNotes Share file');
    expect(() => parseNotesFile({ format: KAINOTES_FORMAT, version: 9, notes: [] })).toThrow(/newer app/);
    expect(() => parseNotesFile({ format: KAINOTES_FORMAT, version: 1, notes: [] })).toThrow(/no notes/);
  });
  it('reads Markdown and plain notes as blocks', () => {
    const b = textBlocks('# Meeting\n\nWe met **today**.\n\nAgreed:\n- [ ] Order tray\n- Keep [window](http://x)\n\n| A | B |\n|---|---|\n| 1 | 2 |\n> Quote');
    expect(b).toEqual([
      { kind: 'heading', level: 1, text: 'Meeting' },
      { kind: 'paragraph', text: 'We met today.' },
      { kind: 'heading', level: 3, text: 'Agreed' },
      { kind: 'list', items: ['Order tray', 'Keep window'], tasks: [true, false] },
      { kind: 'table', rows: [['A', 'B'], ['1', '2']] },
      { kind: 'quote', text: 'Quote' },
    ]);
  });
});
