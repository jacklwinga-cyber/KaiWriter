/**
 * The KaiBrand Kit contract (docs/KAIHUB_INTEGRATION.md). Other KaiHub apps keep a copy of
 * this reader; these tests make a change to it deliberate: the reader's fingerprint is
 * recorded in the README, so changing the reader fails here until the README (and the
 * copies in KaiInvoice and KaiNotes) are updated with it.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { KAIBRAND_FORMAT, KAIBRAND_VERSION, parseBrandKit } from '../src/index';

const here = (p: string) => new URL(p, import.meta.url);
const readme = readFileSync(here('../README.md'), 'utf8');
const pkg = JSON.parse(readFileSync(here('../package.json'), 'utf8')) as { version: string };
const minimal = { format: KAIBRAND_FORMAT, version: 1, name: 'Acme', company: { name: 'Acme Ltd' } };

describe('KaiBrand Kit contract', () => {
  it('matches the reader fingerprint recorded in the README (copies in other apps must match it)', () => {
    const sha = createHash('sha256').update(readFileSync(here('../src/index.ts'))).digest('hex');
    const recorded = /Reader fingerprint \(SHA-256 of `src\/index\.ts`\): `([0-9a-f]{64})`/.exec(readme)?.[1];
    expect(recorded, 'Update the fingerprint in packages/kaibrand-kit/README.md and copy the reader to KaiInvoice and KaiNotes').toBe(sha);
  });

  it('is file format version 1, package version 1.x', () => {
    expect(KAIBRAND_VERSION).toBe(1);
    expect(pkg.version.split('.')[0]).toBe('1');
  });

  it('reads files with extra, unknown fields (a newer app may add optional fields within version 1)', () => {
    const { kit } = parseBrandKit({ ...minimal, futureField: { a: 1 }, company: { ...minimal.company, futureCompanyField: 'x' } });
    expect(kit.company.name).toBe('Acme Ltd');
    expect(JSON.stringify(kit)).not.toContain('future');
  });

  it('refuses a newer version instead of guessing', () => {
    expect(() => parseBrandKit({ ...minimal, version: KAIBRAND_VERSION + 1 })).toThrow(/newer app/);
  });

  it('returns exactly the version 1 fields the README lists', () => {
    const { kit } = parseBrandKit(minimal);
    const listed = /## Version 1 fields\n\n([\s\S]*?)(?:\n\n|$)/.exec(readme)?.[1] ?? '';
    for (const key of Object.keys(kit)) expect(listed, `README should list "${key}"`).toContain(`\`${key}\``);
    for (const key of Object.keys(kit.company)) expect(listed, `README should list company.${key}`).toContain(key);
  });
});
