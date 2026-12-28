/**
 * Phase 11: the "Where your data goes" list is complete. Every external host the code
 * names, and every host the site's Content-Security-Policy lets the browser contact,
 * must be in DATA_FLOWS — so the Settings page cannot silently fall out of date.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ALLOWED_HOSTS, DATA_FLOWS } from '../privacy/dataFlows';
import { LOCAL_ONLY } from '../deploymentMode';

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== '__tests__') sourceFiles(p, out); }
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

/** Hosts that appear in code but are never contacted: XML namespaces, links the person clicks, examples. */
const NOT_CONTACTED = /^(schemas\.openxmlformats\.org|schemas\.microsoft\.com|www\.w3\.org|purl\.org|ns\.adobe\.com|.*\.example(\.\w+)?|example\.(com|org|co\.uk)|localhost)$/;

describe('Where your data goes (Phase 11)', () => {
  it('lists every host a fetch or AI client in the code can reach', () => {
    const reached = new Set<string>();
    for (const f of sourceFiles('src')) {
      const text = readFileSync(f, 'utf8');
      // Only strings used as request targets: fetch('https://…'), doFetch('https://…'), ENDPOINT = 'https://…', *_URL = 'https://…'.
      for (const m of text.matchAll(/(?:fetch\(\s*|ENDPOINT\s*=\s*|_URL\s*=\s*)['"`]https:\/\/([a-z0-9.-]+)/gi)) reached.add(m[1].toLowerCase());
    }
    const unlisted = [...reached].filter((h) => !NOT_CONTACTED.test(h) && !ALLOWED_HOSTS.includes(h));
    // The free LanguageTool service is used only by the online check path, which this edition switches off.
    const offInThisEdition = LOCAL_ONLY ? ['api.languagetool.org'] : [];
    expect(unlisted.filter((h) => !offInThisEdition.includes(h))).toEqual([]);
    expect(reached.has('api.openai.com')).toBe(true); // the scan does find real targets
  });

  it('lists every host the Content-Security-Policy allows the browser to contact', () => {
    const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { headers: { key: string; value: string }[] }[] };
    const csp = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy')!.value;
    const connect = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('connect-src'))!.split(/\s+/).slice(1);
    const hosts = connect.filter((s) => s.startsWith('https://')).map((s) => new URL(s).host);
    expect(hosts.length).toBeGreaterThan(0);
    for (const h of hosts) expect(ALLOWED_HOSTS, `${h} is allowed by the CSP but not listed`).toContain(h);
    // And nothing broader than single hosts: no wildcards, no plain http, no "*".
    expect(connect.filter((s) => s.includes('*') || s.startsWith('http:'))).toEqual([]);
  });

  it('every online or AI flow says what is sent and when, and sync is marked unavailable in this edition', () => {
    for (const f of DATA_FLOWS) {
      expect(f.sends.length, f.id).toBeGreaterThan(10);
      expect(f.when.length, f.id).toBeGreaterThan(5);
      if (f.kind === 'online' || f.kind === 'ai') expect(f.hosts.length, f.id).toBeGreaterThan(0);
      if (f.kind === 'local') expect(f.hosts, f.id).toEqual([]);
    }
    expect(DATA_FLOWS.find((f) => f.kind === 'sync')?.available).toBe(!LOCAL_ONLY);
    expect(DATA_FLOWS.filter((f) => f.kind === 'ai').every((f) => /your own .*key/i.test(f.when))).toBe(true);
  });

  it('screens do not promise that nothing ever leaves the device', () => {
    const absolute = /(never leaves? (this|your) device|100% private|completely private|no data ever leaves)/i;
    const hits = sourceFiles('src').filter((f) => f.endsWith('.tsx')).filter((f) => absolute.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});
