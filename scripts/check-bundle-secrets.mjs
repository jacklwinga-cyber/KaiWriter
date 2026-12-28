#!/usr/bin/env node
/**
 * Fails if the built app (dist/) contains something that looks like a secret:
 * provider API keys, private keys, or a Supabase/JWT token with any role other
 * than the public "anon" role. Run after `npm run build`; CI runs it on every push.
 * Prints only the file and the kind of secret, never the value.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// A key stands on its own: not in the middle of a long run of base64 (such as an embedded program).
const B = '(?<![A-Za-z0-9+/])';
const E = '(?![A-Za-z0-9+/=])';
const k = (re) => new RegExp(B + re.source + E);
export const PATTERNS = [
  ['Anthropic API key', k(/sk-ant-[A-Za-z0-9_-]{20,}/)],
  ['OpenAI API key', k(/sk-(?:proj-)?[A-Za-z0-9]{32,}/)],
  ['Stripe secret key', /(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/],
  ['AWS access key', k(/AKIA[0-9A-Z]{16}/)],
  ['GitHub token', /gh[pousr]_[A-Za-z0-9]{30,}/],
  ['Slack token', /xox[abprs]-[A-Za-z0-9-]{10,}/],
  ['Google API key', k(/AIza[0-9A-Za-z_-]{35}/)],
  ['Private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
];
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g;

/** The kinds of secret found in a piece of text (empty when clean). */
export function findSecrets(text) {
  const found = PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
  for (const m of text.matchAll(JWT)) {
    let role = 'unreadable';
    try { role = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')).role ?? 'none'; } catch { /* not JSON */ }
    if (role !== 'anon') found.push(`Token with role "${role}"`);
  }
  return found;
}

function files(dir, out = []) {
  for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) files(p, out); else out.push(p); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2] ?? 'dist';
  const text = files(dir).filter((f) => /\.(js|mjs|html|json|map|css|webmanifest|txt)$/.test(f));
  const problems = text.flatMap((f) => findSecrets(readFileSync(f, 'utf8')).map((k) => `${f}: ${k}`));
  if (problems.length) { console.error(`Possible secrets in the built app:\n${problems.join('\n')}`); process.exit(1); }
  console.log(`No secrets found in ${text.length} built files.`);
}
