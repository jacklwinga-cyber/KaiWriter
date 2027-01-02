/** Build a small audited supplement from exact official spelling-list forms.
 * No downloads, generated inflections, brand-name import or bulk acceptance.
 * node packages/kaiproofread/scripts/build-modern-vocabulary.mjs /path/to/esdb-files
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import nspell from 'nspell';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const pkg=root+'packages/kaiproofread/';
const sha=b=>createHash('sha256').update(b).digest('hex');
const gitSha=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const input=process.argv[2];if(!input)throw Error('Supply exact pinned ESDB files directory');
const files={
 'en_GB-ise.txt':{sha256:'82b22843c9958a1efac291e0ea7dbef22ce227dd4e5ca0fd84043cbc62e0a4f1',gitBlob:'36d3da4519718c95a2e758132bb2a9bec3b8b3fd'},
 'en_US.txt':{sha256:'4ff7e0b6d86763e1e042ffd746e94cdf4432618702deac303a1669e2a838db04',gitBlob:'b4222bda8be5826fce1635230f9503234ec31e5a'},
 Copyright:{sha256:'090575a131b4260926c7a6b30a90aca0f5db5fbb5c46778e0c5855227bf6ebc3',gitBlob:'562ec7df17753481162f2b993e2dbd47cea77b2f'}
};
const source={};for(const [name,id] of Object.entries(files)){
 const bytes=readFileSync(resolve(input,name));
 if(sha(bytes)!==id.sha256||gitSha(bytes)!==id.gitBlob)throw Error('Pinned ESDB file mismatch: '+name);
 source[name]=new Set(bytes.toString('utf8').split(/\r?\n/));
}
for(const file of [pkg+'LICENSE-ESDB-2026.txt',root+'public/licenses/KaiLexicon-ESDB-2026.txt'])if(sha(readFileSync(file))!==files.Copyright.sha256)throw Error('Licence mismatch');
const selection=readFileSync(pkg+'lexicon/modern-approved-2026.tsv');
const locales=['en-GB','en-US'];
const dicts=locales.map(locale=>nspell(readFileSync(root+'src/vendor/dictionaries/'+locale+'/index.aff'),readFileSync(root+'src/vendor/dictionaries/'+locale+'/index.dic')));
const rare=locales.map(locale=>new Set(readFileSync(root+'src/vendor/lexicon/scowl70-'+locale+'.txt','utf8').split('\n')));
const wordlists=[source['en_GB-ise.txt'],source['en_US.txt']];
const indexBytes=readFileSync(root+'public/lexicon/catalog/index.json'),index=JSON.parse(indexBytes),catalog=new Map();
for(const letter of 'abcdefghijklmnopqrstuvwxyz'){
 const bytes=readFileSync(root+'public/lexicon/catalog/'+letter+'.tsv');
 if(sha(bytes)!==index.shards[letter].sha256)throw Error('Catalog mismatch: '+letter);
 for(const row of bytes.toString('utf8').trimEnd().split('\n')){const [word,rank,flags]=row.split('\t');catalog.set(word,{rank:+rank,flags:+flags});}
}
let reviewed=new Map();const skipped=[];
for(const line of selection.toString('utf8').split('\n')){
 if(!line||line.startsWith('#'))continue;
 const [domain,locale,words]=line.split('\t');
 if(!domain||!['shared',...locales].includes(locale)||!words)throw Error('Invalid selection row');
 for(const word of words.split(' ')){
   if(!/^[a-z]{5,30}$/.test(word))throw Error('Invalid form: '+word);
   const selected=locale==='shared'?3:locale==='en-GB'?1:2;
   let mask=0;
   for(let n=0;n<2;n++)if(selected&(1<<n)){
     if(!wordlists[n].has(word)){skipped.push({word,locale:locales[n],reason:'not-in-pinned-locale-list'});continue;}
     if(!dicts[n].correct(word)&&!rare[n].has(word))mask|=1<<n;
   }
   if(mask){const old=reviewed.get(word);reviewed.set(word,{mask:mask|(old?.mask??0),domain:old?.domain??domain});}
 }
}
const rows=[...reviewed].sort(([a],[b])=>a<b?-1:a>b?1:0);
const counts={selectedUnique: new Set(selection.toString('utf8').split('\n').filter(l=>l&&!l.startsWith('#')).flatMap(l=>l.split('\t')[2].split(' '))).size,
 approvedUnique:rows.length,gb:rows.filter(([,x])=>x.mask&1).length,us:rows.filter(([,x])=>x.mask&2).length,
 newCatalogForms:rows.filter(([w])=>!catalog.has(w)).length,existingCatalogForms:rows.filter(([w])=>catalog.has(w)).length,
 corroboratedHistorical:rows.filter(([w])=>(catalog.get(w)?.flags??0)&6).length,
 excludedLocaleSelections:skipped.length};
const encoded=rows.map(([w,x])=>w+'\t'+x.mask).join('\n');
const out='// Generated from pinned ESDB official dictionaries. Licence: ../LICENSE-ESDB-2026.txt\nexport const MODERN_VOCABULARY_DATA: string = '+JSON.stringify(encoded)+';\nexport const MODERN_VOCABULARY_COUNTS = '+JSON.stringify(counts)+' as const;\n';
writeFileSync(pkg+'src/modernVocabularyData.ts',out);
writeFileSync(pkg+'rules/modern-vocabulary-manifest.json',JSON.stringify({source:'en-wl/wordlist-diff',ref:'rel-2026.02.25',files,selectionSha256:sha(selection),catalogSha256:sha(indexBytes),generatedSha256:sha(Buffer.from(out)),counts,skipped,domainCounts:Object.fromEntries([...new Set(rows.map(([,v])=>v.domain))].sort().map(d=>[d,rows.filter(([,v])=>v.domain===d).length]))},null,2)+'\n');
console.log(JSON.stringify(counts,null,2));
