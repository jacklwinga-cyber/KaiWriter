// Preserve KaiWriter's local Wry patch. A registry copy is a development-only fallback.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const marker = '.kaiwriter-upstream-wry.json';
const root = resolve(import.meta.dirname, '..');

function present(path) {
  try { lstatSync(path); return true; } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function command(executable, args, options) {
  const result = spawnSync(executable, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${executable} ${args[0]} failed (${result.status ?? result.signal}).`);
}

function lockedVersion(repoRoot) {
  const lock = readFileSync(join(repoRoot, 'src-tauri', 'Cargo.lock'), 'utf8');
  const entries = lock.split(/\[\[package\]\]/).filter(entry => /^name = "wry"\s*$/m.test(entry));
  const version = entries.length === 1 && entries[0].match(/^version = "(\d+\.\d+\.\d+)"\s*$/m)?.[1];
  if (!version) throw new Error('Expected one pinned Wry version in Cargo.lock. Review the native dependency configuration.');
  return version;
}

function validateManifest(directory, version) {
  const manifest = join(directory, 'Cargo.toml');
  if (!existsSync(manifest)) throw new Error(`Existing Wry directory is incomplete: ${manifest}. Restore it or move it aside manually; nothing was overwritten.`);
  const pkg = readFileSync(manifest, 'utf8').split(/^\[package\]\s*$/m)[1]?.split(/^\[/m)[0] ?? '';
  if (!/^name\s*=\s*"wry"\s*$/m.test(pkg) || !pkg.split(/\r?\n/).some(line => line.trim() === `version = "${version}"`)) {
    throw new Error(`Expected Wry ${version} in ${manifest}. Nothing was overwritten.`);
  }
}

// Use a fresh Cargo home so an edited local registry cache cannot become the fallback.
// cargo info fetches/verifies the exact crate from crates.io without reading the broken workspace.
function fetchRegistryWry({ version, staging }) {
  const scratch = mkdtempSync(join(tmpdir(), 'kaiwriter-wry-'));
  try {
    const cargoHome = join(scratch, 'cargo');
    command('cargo', ['info', '--registry', 'crates-io', `wry@${version}`], {
      cwd: scratch, env: { ...process.env, CARGO_HOME: cargoHome },
    });
    const cache = join(cargoHome, 'registry', 'cache');
    const candidates = readdirSync(cache).filter(name => /^(index\.crates\.io|github\.com)-[a-f0-9]+$/.test(name))
      .map(name => join(cache, name, `wry-${version}.crate`)).filter(existsSync);
    if (candidates.length !== 1) throw new Error('Could not locate the exact downloaded crates.io Wry archive. Restore the original vendor directory instead.');
    const archive = candidates[0];
    const sha256 = createHash('sha256').update(readFileSync(archive)).digest('hex');
    command('tar', ['-xzf', archive, '-C', staging, '--strip-components=1'], { cwd: scratch });
    return sha256;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function prepareNativeWry({ repoRoot = root, allowUpstream = false, release = false, fetchWry = fetchRegistryWry } = {}) {
  const version = lockedVersion(repoRoot);
  const vendor = join(repoRoot, 'src-tauri', 'vendor');
  const target = join(vendor, 'wry');
  if (present(target)) {
    validateManifest(target, version);
    if (present(join(target, marker))) {
      if (release) throw new Error('Development-only upstream Wry fallback cannot be packaged or signed. Restore the original KaiWriter patched Wry source before release.');
      return 'upstream';
    }
    return 'existing';
  }
  if (release || !allowUpstream) {
    throw new Error('KaiWriter’s patched Wry source is missing (src-tauri/vendor/wry). Restore the original source, or run npm run desktop:recover for an explicitly development-only upstream fallback.');
  }
  mkdirSync(vendor, { recursive: true });
  // Exclusive lock prevents two recovery commands from modifying the same directory.
  const lock = join(vendor, '.wry-recovery-lock');
  mkdirSync(lock);
  let staging;
  try {
    if (present(target)) throw new Error('Wry source appeared during recovery. No existing source was overwritten.');
    staging = mkdtempSync(join(vendor, '.wry-recovery-'));
    const sha256 = fetchWry({ version, staging });
    if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error('Missing upstream archive SHA-256.');
    validateManifest(staging, version);
    writeFileSync(join(staging, marker), JSON.stringify({ source: 'crates.io', version, sha256, developmentOnly: true }, null, 2) + '\n', { flag: 'wx' });
    if (present(target)) throw new Error('Wry source appeared during recovery. No existing source was overwritten.');
    renameSync(staging, target);
    staging = undefined;
    return 'upstream';
  } finally {
    if (staging) rmSync(staging, { recursive: true, force: true });
    rmSync(lock, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    if (args.some(arg => !['--allow-upstream', '--release'].includes(arg)) || (args.includes('--release') && args.includes('--allow-upstream'))) throw new Error('Invalid Wry preparation flags.');
    const status = prepareNativeWry({ allowUpstream: args.includes('--allow-upstream'), release: args.includes('--release') });
    if (status === 'upstream') console.warn('KaiWriter: using development-only upstream Wry. Custom native behavior is unverified; do not commit the generated vendor directory or ship this build.');
    else console.log('KaiWriter: using existing Wry source.');
  } catch (error) {
    console.error(`KaiWriter native preflight: ${error.message}`);
    process.exitCode = 1;
  }
}
