/** Explicit one-time installer; the reference service never downloads data. */
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, rename, rm, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir, homedir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { OEWN } from '../server/oewn-pin.mjs';
const args = process.argv.slice(2);
if (args.length !== 1) throw new Error('Pass --download (explicit npm download) or the pinned .tgz path.');
const target = resolve(process.env.KAILEXICON_PACK_DIR || resolve(homedir(),'.config/kai-ai/lexicon/oewn-2025'));
const h = bytes => createHash('sha256').update(bytes).digest('hex');
const expected = [
  ['package/data/index.json','index.json',OEWN.indexSha256],
  ['package/data/lookup.pack','lookup.pack',OEWN.packSha256],
  ['package/LICENSE.md','LICENSE.md',OEWN.licenceSha256],
  ['package/WNDB_License.txt','WNDB_License.txt',OEWN.princetonNoticeSha256],
];
let already = false;
try { already = (await stat(target)).isDirectory(); } catch(error) { if(error.code!=='ENOENT') throw error; }
if (already) {
  for (const [,name,sha] of expected) if (h(await readFile(resolve(target,name))) !== sha) throw new Error('Existing pack differs; will not overwrite '+target);
  console.log('Verified existing semantic pack:',target);
} else {
  const temp = await mkdtemp(resolve(tmpdir(),'kai-oewn-download-'));
  let staging;
  try {
    let archive = resolve(args[0]);
    if (args[0] === '--download') {
      const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      const fetched = spawnSync(npm,['pack','--ignore-scripts','--pack-destination',temp,OEWN.package],{stdio:'inherit'});
      if(fetched.error || fetched.status!==0) throw new Error('Pinned data download failed');
      archive=resolve(temp,'treehousecreations-oewn-data-2025.0.0.tgz');
    }
    if(h(await readFile(archive))!==OEWN.tarSha256) throw new Error('Refusing unrecognised semantic pack archive');
    await mkdir(dirname(target),{recursive:true});
    staging=await mkdtemp(resolve(dirname(target),'.oewn-stage-'));
    for(const [item,name,sha] of expected) {
      const extracted=spawnSync('tar',['-xOf',archive,item],{maxBuffer:24*1024*1024});
      if(extracted.error || extracted.status!==0 || h(extracted.stdout)!==sha) throw new Error('Pack extraction or checksum failed: '+name);
      await writeFile(resolve(staging,name),extracted.stdout,{flag:'wx'});
    }
    await rename(staging,target);
    staging=undefined;
    console.log('Installed verified offline semantic pack:',target);
    console.log('Source: Open English WordNet 2025, TreeHouse Creations redistribution; original notices retained.');
  } finally {
    if(staging) await rm(staging,{recursive:true,force:true});
    await rm(temp,{recursive:true,force:true});
  }
}
