/** Reproducible offline pronunciation evidence from the pinned CMUdict.
 * Usage: node packages/kaiproofread/scripts/build-pronunciation-index.mjs /path/to/cmudict.dict /path/to/LICENSE
 * No downloads, no new spelling acceptance. Existing dictionary flags
 * independently validate candidate sources; the live dictionary validates
 * each candidate again. CMUdict contains many names; do not accept them.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const src=root+'packages/kaiproofread/src/';
const catalog=root+'public/lexicon/catalog/';
const sha=b=>createHash('sha256').update(b).digest('hex');
const [sourcePath,licencePath]=process.argv.slice(2);
if(!sourcePath||!licencePath)throw Error('Supply pinned CMUdict data and licence paths');
const source=readFileSync(sourcePath),licence=readFileSync(licencePath);
const SOURCE_SHA='81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22';
const LICENCE_SHA='bd4ce8e44170a5f9f481310ca85c51de3c4f851a65e679b40e603b143bd3542a';
const REVISION='74790861f652b15e4ac49015a90074ad62a27690';
if(sha(source)!==SOURCE_SHA||sha(licence)!==LICENCE_SHA)throw Error('CMUdict source or licence mismatch');
for(const path of ['packages/kaiproofread/LICENSE-CMUdict.txt','public/licenses/KaiLexicon-CMUdict.txt'])
 if(!readFileSync(root+path).equals(licence))throw Error('Distribution licence mismatch: '+path);
const indexBytes=readFileSync(catalog+'index.json'), index=JSON.parse(indexBytes);
const entries=new Map();
for(const letter of 'abcdefghijklmnopqrstuvwxyz'){
 const bytes=readFileSync(catalog+letter+'.tsv');
 if(sha(bytes)!==index.shards[letter].sha256)throw Error('Catalog mismatch: '+letter);
 for(const line of bytes.toString('utf8').trimEnd().split('\n')){
   const [word,rank,flags]=line.split('\t');entries.set(word,{rank:+rank,flags:+flags});
 }
}
const frequency=new Set(readFileSync(src+'spellingFrequencyData.ts','utf8').split('\n')
 .filter(line=>/^\d+\t/.test(line)).flatMap(line=>line.split('\t')[1].split(' ')));
const phones={AA:'A',AE:'A',AH:'A',AO:'O',AW:'O',AY:'V',EH:'E',ER:'Ar',EY:'E',IH:'I',IY:'I',OW:'O',OY:'V',UH:'U',UW:'U',
 B:'b',CH:'C',D:'d',DH:'T',F:'f',G:'g',HH:'h',JH:'j',K:'k',L:'l',M:'m',N:'n',NG:'N',P:'p',R:'r',S:'s',SH:'S',T:'t',TH:'T',V:'v',W:'w',Y:'y',Z:'z',ZH:'S'};
const coarse=key=>key.replace(/[AEIOUV]+/g,'#').replace(/(.)\1+/g,'$1');
const groups=new Map(),wordset=new Set(),allWords=new Set(),allCatalog=new Set(),extra=new Set(),extended=new Set(),extendedCorroborated=new Set();
let rows=0;
for(const line of source.toString('utf8').split('\n')){
 if(!line.trim()||line.startsWith(';;;'))continue;
 const [raw,...rest]=line.trim().split(/\s+/);
 const word=raw.replace(/\(\d+\)$/,'');
 if(!/^[a-z]{3,24}$/.test(word))continue;
 allWords.add(word);
 const entry=entries.get(word);
 if(!entry)continue;
 allCatalog.add(word);
 if(!(entry.flags&24)){
   extended.add(word);
   if((entry.flags&4)&&(entry.flags&35))extendedCorroborated.add(word);
   continue;
 }
 const pron=rest.slice(0,rest.indexOf('#')===-1?rest.length:rest.indexOf('#')).map(p=>phones[p.replace(/[012]$/,'')]);
 if(!pron.length||pron.some(p=>!p))continue;
 const strict=pron.join('').replace(/(.)\1+/g,'$1'), key=coarse(strict);
 if(key.length<2||key.length>40)continue;
 const pair=key+'\t'+strict;
 const words=groups.get(pair)??new Set();words.add(word);groups.set(pair,words);
 wordset.add(word);if(!frequency.has(word))extra.add(word);rows++;
}
const sorted=[...groups].map(([key,words])=>[key, [...words].sort().join(' ')])
 .sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
// Split only between coarse-key groups so each bucket has a single home.
let parts=[],part=[],bytes=0,lastKey='';
for(const [key,words] of sorted){
 const first=key.split('\t')[0],row=key+'\t'+words;
 if(bytes+row.length>42000&&first!==lastKey&&part.length){parts.push(part);part=[];bytes=0;}
 part.push(row);bytes+=row.length+1;lastKey=first;
}
if(part.length)parts.push(part);
const outputs={},imports=[],descriptors=[];
for(let i=0;i<parts.length;i++){
 const file='pronunciationData'+String(i).padStart(2,'0')+'.ts';
 const data='// Generated from pinned CMUdict; licence: ../LICENSE-CMUdict.txt\nexport const DATA: string = '+JSON.stringify(parts[i].join('\n'))+';\n';
 writeFileSync(src+file,data);outputs[file]=sha(Buffer.from(data));imports.push("import { DATA as d"+i+" } from './"+file.replace('.ts','.js')+"';");
 descriptors.push("{first:"+JSON.stringify(parts[i][0].split('\t')[0])+",last:"+JSON.stringify(parts[i].at(-1).split('\t')[0])+",data:d"+i+"}");
}
const meta={source:'cmusphinx/cmudict',revision:REVISION,sourceSha256:SOURCE_SHA,licenceSha256:LICENCE_SHA,catalogSha256:sha(indexBytes),
 counts:{sourceLowercaseForms:allWords.size,catalogOverlap:allCatalog.size,dictionaryBacked:wordset.size,newToFrequencySearch:extra.size,
 extendedDiscoveryOverlap:extended.size,extendedWithScowlAndWordnet:extendedCorroborated.size,pronunciationRows:rows,distinctKeys:groups.size,shards:parts.length},
 shards:outputs};
const header='// Generated pronunciation evidence; see docs/KAIPROOFREAD_PRONUNCIATION_2_2_6.md.\n'+imports.join('\n')+'\nexport const PRONUNCIATION_PARTS: readonly {first:string;last:string;data:string}[] = [\n'+descriptors.join(',\n')+'\n] as const;\nexport const PRONUNCIATION_COUNTS = '+JSON.stringify(meta.counts)+' as const;\n';
writeFileSync(src+'pronunciationData.ts',header);
// Do not leave stale generated modules in the engine manifest.
for(const f of readdirSync(src))if(/^pronunciationData\d+\.ts$/.test(f)&&!outputs[f])throw Error('Remove stale generated shard: '+f);
writeFileSync(root+'packages/kaiproofread/rules/pronunciation-manifest.json',JSON.stringify({...meta,indexSha256:sha(Buffer.from(header))},null,2)+'\n');
console.log(JSON.stringify(meta.counts,null,2));
