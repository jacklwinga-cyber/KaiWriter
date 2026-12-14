import {createHash} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import {join,relative} from 'node:path';
export function releaseIdentity(root){
 const hash=createHash('sha256');
 const files=[];const walk=path=>{for(const entry of readdirSync(path,{withFileTypes:true})){if(entry.name.startsWith('.')||(relative(root,path).replaceAll('\\','/')==='public'&&entry.name==='native'))continue;const next=join(path,entry.name);if(entry.isDirectory())walk(next);else files.push(next);}};
 for(const folder of ['src','public','src-tauri/src'])walk(join(root,folder));
 for(const name of ['package.json','package-lock.json','offlinePlugin.ts','vite.config.ts','src-tauri/tauri.conf.json','src-tauri/Cargo.toml','scripts/release-identity.mjs'])files.push(join(root,name));
 for(const path of files.sort()){hash.update(relative(root,path).replaceAll('\\','/'));hash.update('\0');hash.update(readFileSync(path));hash.update('\0');}
 const version=JSON.parse(readFileSync(join(root,'package.json'),'utf8')).version;
 return `${version}-${hash.digest('hex').slice(0,12)}`;
}
