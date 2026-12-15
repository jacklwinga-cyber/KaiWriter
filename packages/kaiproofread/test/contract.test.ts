/**
 * The KaiProofread contract (docs/KAIHUB_INTEGRATION.md): one version number everywhere, and a
 * result shape apps can rely on. A change to the result shape is a major version.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ENGINE_VERSION, proofread } from '../src/index';

const here = (p: string) => new URL(p, import.meta.url);
const pkg = JSON.parse(readFileSync(here('../package.json'), 'utf8')) as { version: string };
const rules = JSON.parse(readFileSync(here('../rules/kaiproofread-rules.json'), 'utf8')) as { engine: string; version: number };

describe('KaiProofread contract', () => {
  it('reports the same version in the package, the engine and the shared rules file', () => {
    expect(ENGINE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.version).toBe(ENGINE_VERSION);
    expect(rules.engine).toBe(ENGINE_VERSION);
    expect(rules.version).toBe(1);
  });

  it('returns the documented result shape', () => {
    const r = proofread('We could of left. Their is a a problem.', { language: 'en-GB', tone: 'formal' });
    expect(Object.keys(r).sort()).toEqual(['engine', 'findings', 'language', 'readability', 'tone']);
    expect(r.findings.length).toBeGreaterThan(0);
    for (const f of r.findings) {
      expect(Object.keys(f).sort()).toEqual(['kind', 'length', 'message', 'offset', 'original', 'rule', 'suggestions']);
      expect(typeof f.rule).toBe('string');
      expect('We could of left. Their is a a problem.'.slice(f.offset, f.offset + f.length)).toBe(f.original);
      expect(Array.isArray(f.suggestions)).toBe(true);
    }
  });

  it('never needs the network', () => {
    const src = ['index', 'grammar', 'vocabulary', 'clarityTone', 'englishVariants', 'readability'].map((n) => readFileSync(here(`../src/${n}.ts`), 'utf8')).join('\n');
    expect(src).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|import\(['"]https?:/);
  });
});
