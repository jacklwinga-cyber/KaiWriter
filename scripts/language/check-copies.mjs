#!/usr/bin/env node
/**
 * Compares copies of the KaiProofread engine kept in other KaiHub apps with the source here.
 * TypeScript copies are compared with packages/kaiproofread/src, compiled JavaScript copies with a
 * fresh build of it; the only difference allowed is the `.js` ending on relative imports.
 *
 *   node scripts/language/check-copies.mjs KaiInvoice=../kaiinvoice/lib/kaiproofread KaiKeys=../kaikeys/KaiKeys/backend/lib/kaiproofread
 *
 * Exit code 1 when any copy differs, with the files that differ.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const fingerprint = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n').replace(/(from\s+['"]\.{1,2}\/[^'"]+?)\.js(['"])/g, '$1$2')).digest('hex');
const pkg = path.join(ROOT, 'packages/kaiproofread');
const version = JSON.parse(readFileSync(path.join(pkg, 'package.json'), 'utf8')).version;
let built = null;
const sourceDir = (ext) => {
  if (ext !== '.js') return path.join(pkg, 'src');
  // A clean build in a temporary folder, so stale files in dist/ cannot hide a difference.
  if (!built) { built = mkdtempSync(path.join(tmpdir(), 'kaiproofread-')); execFileSync('npx', ['tsc', '-p', 'tsconfig.build.json', '--outDir', built], { cwd: pkg, stdio: 'inherit' }); }
  return built;
};
let failed = false;
for (const arg of process.argv.slice(2)) {
  const [name, dir] = arg.split('=');
  if (!existsSync(dir)) { console.log(`${name}: ${dir} not found`); failed = true; continue; }
  const files = readdirSync(dir).filter((f) => /\.(ts|js)$/.test(f) && !f.endsWith('.d.ts'));
  const ext = files.some((f) => f.endsWith('.ts')) ? '.ts' : '.js';
  const src = sourceDir(ext);
  const expected = readdirSync(src).filter((f) => f.endsWith(ext) && !f.endsWith('.d.ts'));
  const differ = expected.filter((f) => !files.includes(f) || fingerprint(readFileSync(path.join(dir, f), 'utf8')) !== fingerprint(readFileSync(path.join(src, f), 'utf8')));
  const extra = files.filter((f) => !expected.includes(f));
  const copyVersion = (/ENGINE_VERSION = '([0-9.]+)'/.exec(readFileSync(path.join(dir, `version${ext}`), 'utf8')) ?? [])[1] ?? 'unknown';
  if (differ.length || extra.length) failed = true;
  console.log(`${name}: kaiproofread ${copyVersion} (source ${version}) — ${differ.length || extra.length ? `differs: ${[...differ, ...extra.map((f) => `${f} (extra)`)].join(', ')}` : 'identical to the source'}`);
}
process.exit(failed ? 1 : 0);
