import {readFileSync,writeFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createThesaurus,type ThesaurusShard} from '../src/lexicon';
import {createLegacySemanticLexicon} from '../src/semanticLexicon';
const thesaurus=createThesaurus(async letter=>JSON.parse(readFileSync('public/lexicon/thesaurus/'+letter+'.json','utf8')) as ThesaurusShard);
const semantic=createLegacySemanticLexicon(thesaurus);
// Fixed list from standard comparative/superlative spelling families.
// Exact entries are intentionally excluded from the fallback score.
const cases=[
 ['happier','happy'],['happiest','happy'],['biggest','big'],['sadder','sad'],['saddest','sad'],['thinnest','thin'],
 ['busier','busy'],['busiest','busy'],['easier','easy'],['easiest','easy'],['heavier','heavy'],['heaviest','heavy'],
 ['friendlier','friendly'],['friendliest','friendly'],['saltier','salty'],['saltiest','salty'],
 ['noisier','noisy'],['noisiest','noisy'],['driest','dry'],['fittest','fit'],['fatter','fat'],['fattest','fat'],
 ['sunnier','sunny'],['sunniest','sunny'],['luckier','lucky'],['luckiest','lucky'],['healthiest','healthy'],
 ['largest','large'],['narrower','narrow'],['narrowest','narrow']
];
it('compares adjective base-form recovery on the real local WordNet shards',async()=>{
 const results=[];
 for(const [query,expected] of cases){
   const entry=await thesaurus.lookUp(query),meaning=await semantic.lookup(query);
   results.push({query,expected,word:entry?.word??null,adjectiveOnly:!!entry?.senses.length&&entry.senses.every(s=>s.pos==='a'||s.pos==='r'),semantic:meaning?.matchedForm??null});
 }
 if(process.env.KAI_225_VOCAB_REPORT)writeFileSync(process.env.KAI_225_VOCAB_REPORT,JSON.stringify(results,null,2)+'\n');
 if(process.env.KAI_225_BASELINE==='1')return;
 for(const row of results){
   expect(row.word,row.query).toBe(row.expected);expect(row.adjectiveOnly,row.query).toBe(true);expect(row.semantic,row.query).toBe(row.expected);
 }
},120000);

it('preserves exact nominal homographs, singulars, and missing or incompatible senses',async()=>{
 for(const word of ['drier','thinner','fitter','sweetener','sweeteners','earlier']){
   const result=await thesaurus.lookUp(word);
   expect(result?.word).toBe(word==='sweeteners'?'sweetener':word);
 }
 expect(await semantic.lookup('happier',{partOfSpeech:'n'})).toBeNull();
 const result=await semantic.lookup('happier',{partOfSpeech:'a'});
 expect(result?.match).toBe('inflected');
 expect(result?.matchedForm).toBe('happy');
 const mock=createThesaurus(async()=>({sunni:[['n','A nominal entry.',['example']]]}));
 expect(await mock.lookUp('sunnier')).toBeNull();
});
