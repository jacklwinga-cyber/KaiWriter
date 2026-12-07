import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {releaseIdentity} from './release-identity.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
const config=JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json',import.meta.url),'utf8'));
const cargo=readFileSync(new URL('../src-tauri/Cargo.toml',import.meta.url),'utf8').match(/^version = "([^"]+)"/m)?.[1];
if(pkg.version!==config.version||pkg.version!==cargo)throw new Error('Web and desktop versions do not match.');
console.log(`Coordinated release ${releaseIdentity(root)}`);
