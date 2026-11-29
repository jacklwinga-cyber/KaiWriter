// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  ImportError,
  checkFile,
  friendlyError,
  looksBinary,
  processFiles,
  stripBom,
  summarizeBatch,
} from '../importGuards';

const rule = { pattern: /\.md$/i, maxBytes: 100, kind: 'Markdown' };

describe('checkFile', () => {
  it('accepts a valid file', () => {
    expect(() => checkFile(new File(['hello'], 'a.md'), rule)).not.toThrow();
  });

  it('rejects the wrong extension', () => {
    expect(() => checkFile(new File(['x'], 'a.pdf'), rule)).toThrow(/not a Markdown file/);
  });

  it('rejects an empty file', () => {
    expect(() => checkFile(new File([], 'a.md'), rule)).toThrow(/empty/);
  });

  it('rejects an oversized file', () => {
    const big = new File(['x'], 'a.md');
    Object.defineProperty(big, 'size', { value: 5000 });
    expect(() => checkFile(big, rule)).toThrow(/too large/);
  });
});

describe('text helpers', () => {
  it('strips a byte-order mark', () => {
    expect(stripBom('\uFEFFhello')).toBe('hello');
    expect(stripBom('hello')).toBe('hello');
  });

  it('detects binary-looking text', () => {
    expect(looksBinary('abc\u0000def')).toBe(true);
    expect(looksBinary('\uFFFD\uFFFD\uFFFD\uFFFDabc')).toBe(true);
    expect(looksBinary('# A normal heading\n\nSome text.')).toBe(false);
    expect(looksBinary('')).toBe(false);
  });
});

describe('friendlyError', () => {
  it('passes ImportError messages through unchanged', () => {
    expect(friendlyError(new ImportError('custom'), 'f.md')).toBe('custom');
  });

  it('explains full browser storage', () => {
    const e = new Error('x');
    e.name = 'QuotaExceededError';
    expect(friendlyError(e, 'f.md')).toMatch(/storage is full/);
  });

  it('explains a missing mammoth install', () => {
    const e = new Error('Failed to fetch dynamically imported module: /src/lib/docxImport.ts');
    expect(friendlyError(e, 'f.docx')).toMatch(/npm install mammoth/);
  });

  it('explains a corrupt Word file', () => {
    const e = new Error("Can't find end of central directory : is this a zip file ?");
    expect(friendlyError(e, 'f.docx')).toMatch(/corrupt, password-protected/);
  });

  it('falls back to a generic message with the file name', () => {
    expect(friendlyError(new Error('boom'), 'f.md')).toBe('Could not read "f.md": boom');
  });
});

describe('processFiles and summarizeBatch', () => {
  const files = [new File(['a'], 'good.md'), new File(['b'], 'bad.md'), new File(['c'], 'good2.md')];

  it('keeps going after a failure and collects reasons', async () => {
    const seen: string[] = [];
    const outcome = await processFiles(files, async (f) => {
      if (f.name === 'bad.md') throw new ImportError('"bad.md" is broken.');
      seen.push(f.name);
    });
    expect(seen).toEqual(['good.md', 'good2.md']);
    expect(outcome.succeeded).toBe(2);
    expect(outcome.failures).toEqual(['"bad.md" is broken.']);
  });

  it('summarises full success, partial success and total failure', () => {
    expect(summarizeBatch('file', 2, { succeeded: 2, failures: [] })).toEqual({
      ok: true,
      text: 'Imported 2 files.',
    });
    const partial = summarizeBatch('file', 3, { succeeded: 2, failures: ['bad one.'] });
    expect(partial.ok).toBe(false);
    expect(partial.text).toBe('Imported 2 of 3. bad one.');
    const none = summarizeBatch('file', 1, { succeeded: 0, failures: ['nope.'] });
    expect(none.text).toBe('nope.');
  });

  it('truncates long failure lists', () => {
    const failures = ['1.', '2.', '3.', '4.', '5.'];
    expect(summarizeBatch('file', 5, { succeeded: 0, failures }).text).toBe('1. 2. 3. …and 2 more.');
  });
});
