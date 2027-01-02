/** Refresh only the small curated pack and its two existing integrity indexes. */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildCarePack,careReviewSource} from './care-pack.mjs';
const manifestPath='public/lexicon/manifest.json',indexPath='public/lexicon/keyboard/index.json',rel='public/lexicon/packs/care.json';
const manifest=JSON.parse(readFileSync(manifestPath,'utf8')),index=JSON.parse(readFileSync(indexPath,'utf8'));
const pack=buildCarePack(manifest.version),data=JSON.stringify(pack);
const meta={bytes:Buffer.byteLength(data),sha256:createHash('sha256').update(data).digest('hex')};
writeFileSync(rel,data);
writeFileSync('src/lib/careReviewWords.ts',careReviewSource(pack));
manifest.counts.packs.care=pack.count;
manifest.sources.care={what:'scripts/lexicon/care-words.tsv, original editorial UK care terminology',licence:'CC0'};
manifest.outputs[rel]=meta;
index.packs=[...index.packs.filter(p=>p.id!=='care'),{id:'care',count:pack.count,path:'/lexicon/packs/care.json',language:'en-GB'}];
index.files['/lexicon/packs/care.json']=meta;
writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
writeFileSync(indexPath,JSON.stringify(index,null,2)+'\n');
console.log({words:pack.count,review:pack.reviewWords.length,acceptOnly:pack.count-pack.reviewWords.length});
