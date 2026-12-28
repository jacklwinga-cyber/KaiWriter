/** Offline, deterministic catalog quality audit. Do not inflate validation counts
 * by adding overlapping sources or treating SCOWL editions as independent. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root=fileURLToPath(new URL('../../public/lexicon/catalog/',import.meta.url));
const raw=readFileSync(join(root,'index.json'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const index=JSON.parse(raw);
const counts={uniqueWords:0,dictionaryBacked:0,extendedOnly:0,twoOrMoreSourceFamilies:0,
  threeSourceFamilies:0,corroboratedExtended:0,singleFamilyExtended:0};
const familyCounts={scowl:0,wordnet:0,hunspell:0};
const flags=index.flags;
const validMask=Object.values(flags).reduce((a,b)=>a|b,0);
for(const letter of 'abcdefghijklmnopqrstuvwxyz'){
  const info=index.shards[letter];
  if(info?.file!==letter+'.tsv')throw new Error('Invalid shard manifest '+letter);
  const bytes=readFileSync(join(root,info.file));
  if(bytes.length!==info.bytes||sha(bytes)!==info.sha256)throw new Error('Shard integrity failure '+letter);
  const rows=bytes.toString('utf8').trimEnd().split('\n');
  if(rows.length!==info.words)throw new Error('Shard count mismatch '+letter);
  let previous='';
  for(const row of rows){
    const m=/^([a-z]+(?:['-][a-z]+)*)\t(\d{1,2})\t(\d{1,3})$/.exec(row);
    if(!m||m[1].length>40||m[1]<=previous||!m[1].startsWith(letter)||+m[2]<1||+m[2]>99||
        +m[3]<1||(+m[3]&~validMask))throw new Error('Invalid row in '+letter);
    previous=m[1];const mask=+m[3];
    const scowl=Boolean(mask&(flags.currentRank|flags.scowl2016|flags.esdb));
    const wordnet=Boolean(mask&flags.wordnet);
    const hunspell=Boolean(mask&(flags.british|flags.american));
    const n=Number(scowl)+Number(wordnet)+Number(hunspell);
    counts.uniqueWords++;
    familyCounts.scowl+=Number(scowl);familyCounts.wordnet+=Number(wordnet);familyCounts.hunspell+=Number(hunspell);
    if(hunspell)counts.dictionaryBacked++;else counts.extendedOnly++;
    if(n>=2)counts.twoOrMoreSourceFamilies++;
    if(n===3)counts.threeSourceFamilies++;
    if(!hunspell&&n>=2)counts.corroboratedExtended++;
    if(!hunspell&&n===1)counts.singleFamilyExtended++;
  }
}
for(const k of ['uniqueWords','dictionaryBacked','extendedOnly'])if(counts[k]!==index.counts[k])throw new Error('Count mismatch '+k);
const report={format:'kailexicon-quality-audit',version:1,catalogManifestSha256:sha(raw),counts,familyCounts,
  notes:['SCOWL historical and modern editions plus the current SCOWL-derived rank are a single family.',
    'UK and US Hunspell dictionaries are one family; Hunspell shares ancestry with SCOWL, so overlap is corroboration, not independent human validation.',
    'WordNet is a distinct lexical family. No new words are added or accepted by this audit.',
    'The 500,000 manually or otherwise independently validated word target is not claimed.']};
const value=JSON.stringify(report,null,2)+'\n';
if(process.argv.includes('--check')){
  if(readFileSync(join(root,'quality.json'),'utf8')!==value)throw new Error('Stale catalog quality audit');
}else writeFileSync(join(root,'quality.json'),value);
console.log(JSON.stringify(report,null,2));
