#!/usr/bin/env node
/**
 * Compares copies of the KaiQuote reader and writer (packages/kaiquote-kit) kept in other KaiHub
 * apps with the source here, so the app that writes a quotation file and the app that reads it
 * apply the same checks. Allowed differences: a leading "Copied from KaiWriter" comment and the
 * `.js` ending on relative imports.
 *
 *   node scripts/kaihub/check-quote-kit.mjs KaiInvoice=../kaiinvoice/lib/kaiquote-kit.ts
 *
 * Exit code 1 when a copy is missing or differs.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const source = path.join(ROOT, 'packages/kaiquote-kit/src/index.ts');
const normalise = (text) => text.replace(/\r\n/g, '\n')
  .replace(/^\/\*\*\n \* Copied from KaiWriter[\s\S]*?\*\/\n/, '')
  .replace(/(from\s+['"]\.{1,2}\/[^'"]+?)\.js(['"])/g, '$1$2');
const fingerprint = (text) => createHash('sha256').update(normalise(text)).digest('hex').slice(0, 12);
const want = fingerprint(readFileSync(source, 'utf8'));
let failed = false;
for (const arg of process.argv.slice(2)) {
  const [name, file] = arg.split('=');
  if (!existsSync(file)) { console.log(`${name}: ${file} not found`); failed = true; continue; }
  const got = fingerprint(readFileSync(file, 'utf8'));
  if (got !== want) failed = true;
  console.log(`${name}: kaiquote-kit ${got === want ? 'identical to' : 'differs from'} the KaiWriter source (${got} / ${want})`);
}
process.exit(failed ? 1 : 0);
