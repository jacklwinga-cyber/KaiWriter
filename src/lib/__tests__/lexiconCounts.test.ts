import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('KaiLexicon counts', () => {
  it('docs/KAILEXICON_COUNTS.md matches the files the app ships', () => {
    expect(() => execFileSync(process.execPath, ['scripts/lexicon/count-vocabulary.mjs', '--check'], { stdio: 'pipe' })).not.toThrow();
  }, 60000);
});
