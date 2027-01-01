import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { prepareNativeWry } from './prepare-native-wry.mjs';

function fixture(t) {
  const repoRoot = mkdtempSync(join(tmpdir(), 'kaiwriter-wry-test-'));
  t.after(() => rmSync(repoRoot, { recursive: true, force: true }));
  const vendor = join(repoRoot, 'src-tauri', 'vendor');
  mkdirSync(vendor, { recursive: true });
  writeFileSync(join(repoRoot, 'src-tauri', 'Cargo.lock'), '[[package]]\nname = "wry"\nversion = "0.55.1"\n');
  const target = join(vendor, 'wry');
  const writeManifest = (directory, version = '0.55.1') => writeFileSync(join(directory, 'Cargo.toml'), `[package]\nname = "wry"\nversion = "${version}"\n[dependencies]\n`);
  const fetchWry = ({ version, staging }) => { writeManifest(staging, version); return 'a'.repeat(64); };
  return { repoRoot, vendor, target, fetchWry, writeManifest };
}

test('missing vendor fails by default without downloading or creating anything', t => {
  const { repoRoot, target, vendor } = fixture(t);
  assert.throws(() => prepareNativeWry({ repoRoot, fetchWry: () => assert.fail('unexpected download') }), /desktop:recover/);
  assert.equal(existsSync(target), false);
  assert.deepEqual(readdirSync(vendor), []);
});
test('existing custom source is preserved for development and release', t => {
  const { repoRoot, target, writeManifest } = fixture(t);
  mkdirSync(target); writeManifest(target); writeFileSync(join(target, 'custom.rs'), 'custom patch');
  const fetchWry = () => assert.fail('unexpected download');
  assert.equal(prepareNativeWry({ repoRoot, allowUpstream: true, fetchWry }), 'existing');
  assert.equal(prepareNativeWry({ repoRoot, release: true, fetchWry }), 'existing');
  assert.equal(readFileSync(join(target, 'custom.rs'), 'utf8'), 'custom patch');
});
test('explicit upstream fallback is marked, reused and prohibited for release', t => {
  const { repoRoot, target, vendor, fetchWry } = fixture(t);
  assert.equal(prepareNativeWry({ repoRoot, allowUpstream: true, fetchWry }), 'upstream');
  const marker = JSON.parse(readFileSync(join(target, '.kaiwriter-upstream-wry.json'), 'utf8'));
  assert.deepEqual(marker, { source: 'crates.io', version: '0.55.1', sha256: 'a'.repeat(64), developmentOnly: true });
  assert.equal(prepareNativeWry({ repoRoot, fetchWry: () => assert.fail('unexpected download') }), 'upstream');
  assert.throws(() => prepareNativeWry({ repoRoot, release: true }), /cannot be packaged or signed/);
  assert.deepEqual(readdirSync(vendor), ['wry']);
});
test('incomplete or wrong-version custom source is never overwritten', t => {
  const { repoRoot, target, writeManifest } = fixture(t);
  mkdirSync(target); writeFileSync(join(target, 'custom.rs'), 'preserve');
  assert.throws(() => prepareNativeWry({ repoRoot, allowUpstream: true }), /incomplete/);
  writeManifest(target, '0.54.0');
  assert.throws(() => prepareNativeWry({ repoRoot, allowUpstream: true }), /Expected Wry 0.55.1/);
  assert.equal(readFileSync(join(target, 'custom.rs'), 'utf8'), 'preserve');
});
test('failed download and invalid archive leave no partial Wry or staging files', t => {
  const { repoRoot, vendor, writeManifest } = fixture(t);
  assert.throws(() => prepareNativeWry({ repoRoot, allowUpstream: true, fetchWry: () => { throw new Error('network failure'); } }), /network failure/);
  assert.deepEqual(readdirSync(vendor), []);
  assert.throws(() => prepareNativeWry({ repoRoot, allowUpstream: true, fetchWry: ({ staging }) => { writeManifest(staging, '0.54.0'); return 'a'.repeat(64); } }), /Expected Wry/);
  assert.deepEqual(readdirSync(vendor), []);
});
test('release refuses to recover a missing source even if fallback is requested', t => {
  const { repoRoot, target } = fixture(t);
  assert.throws(() => prepareNativeWry({ repoRoot, release: true, allowUpstream: true, fetchWry: () => assert.fail('unexpected download') }), /missing/);
  assert.equal(existsSync(target), false);
});
