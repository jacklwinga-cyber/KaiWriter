import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import nspell from 'nspell';
import british from 'dictionary-en-gb';
import { dictionaryFor, handleLanguageRequest, type LanguageReply } from '../languageService';
import { editDistance, isProseRange, maskNonProse, spellingFindings } from '../../../packages/kaiproofread/src/spelling';

const root='packages/kaiproofread/bench/data/';
const source = JSON.parse(readFileSync(root+'pud.json','utf8')) as {sentences:{id:string;text:string}[]};
const casesPath=root+'generated-typing-2.1.9.json';
type Case={id:string;offset:number;correction:string;original:string;group:string};
const groups=['swap','missing','extra','substitution','double'] as const;
const alphabet='abcdefghijklmnopqrstuvwxyz';
const rows=['qwertyuiop','asdfghjkl','zxcvbnm'];
function generator(seed:number) {
  let state=seed>>>0;
  const next=(n:number)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n);};
  const mutate=(word:string,group:typeof groups[number])=>{
    const pos=next(word.length);
    if(group==='swap'){
      const i=Math.min(pos,word.length-2);
      return word.slice(0,i)+word[i+1]+word[i]+word.slice(i+2);
    }
    if(group==='missing')return word.slice(0,pos)+word.slice(pos+1);
    if(group==='extra')return word.slice(0,pos)+word[pos]+word.slice(pos);
    const row=rows.find(r=>r.includes(word[pos]))!;
    const index=row.indexOf(word[pos]);
    const neighbour=row[index===0?1:index===row.length-1?index-1:index+(next(2)?1:-1)];
    const single=word.slice(0,pos)+neighbour+word.slice(pos+1);
    if(group==='substitution')return single;
    const i=(pos+1+next(word.length-1))%word.length;
    // Two separate nonidentical substitutions: no benchmark candidates are
    // chosen by the engine's suggestion list.
    const ch=alphabet[(alphabet.indexOf(single[i])+1+next(25))%26];
    return single.slice(0,i)+ch+single.slice(i+1);
  };
  return {next,mutate};
}
const byId=new Map(source.sentences.map(s=>[s.id,s.text]));
async function generate(){
  const dict=await dictionaryFor('en-GB');
  const {next,mutate}=generator(0x4b414932);
  const seen=new Set<string>();
  const cases:Case[]=[];
  for(const group of groups){
    let count=0;
    for(let attempt=0;count<60&&attempt<30000;attempt++){
      const s=source.sentences[next(source.sentences.length)];
      const options=[...s.text.matchAll(/(?<![\p{L}\p{N}_'’-])[a-z]{5,14}(?![\p{L}\p{N}_'’-])/gu)];
      if(!options.length)continue;
      const match=options[next(options.length)], correction=match[0], offset=match.index!;
      if(seen.has(correction)||!dict.correct(correction)||!isProseRange(s.text,maskNonProse(s.text),offset,correction.length))continue;
      const original=mutate(correction,group);
      if(original===correction||dict.correct(original)||editDistance(original,correction)!==(group==='double'?2:1))continue;
      seen.add(correction);cases.push({id:s.id,offset,correction,original,group});count++;
    }
    expect(count).toBe(60);
  }
  return cases;
}
async function spell(text:string){
  const out:LanguageReply[]=[];
  await handleLanguageRequest({id:219,op:'spell',text,language:'en-GB',words:[]},r=>out.push(r));
  expect(out.some(r=>'error' in r)).toBe(false);
  return out.flatMap(r=>'matches' in r?r.matches:[]);
}
it('measures seeded typing errors in unchanged external sentences under British English',async()=>{
  // The generation path is used ONLY before implementation; committed fixture
  // is verified as reproducible, and the default gate never rewrites it.
  const cases=process.env.KAI_219_GENERATE==='1'
    ? await generate():JSON.parse(readFileSync(casesPath,'utf8')).cases as Case[];
  if(process.env.KAI_219_GENERATE==='1')writeFileSync(casesPath,JSON.stringify({source:'UD English PUD, CC BY-SA 3.0; seeded synthetic typing corruptions, en-GB dictionary filtered',seed:0x4b414932,cases},null,2)+'\n');
  expect(cases).toHaveLength(300);
  if(process.env.KAI_219_VERIFY_FIXTURE==='1')expect(await generate()).toEqual(cases);
  const counts:Record<string,{cases:number;detected:number;first:number;top4:number}>={};
  const misses:unknown[]=[], falseFlags:unknown[]=[];
  for(const c of cases){
    const clean=byId.get(c.id)!;
    expect(clean.slice(c.offset,c.offset+c.correction.length)).toBe(c.correction);
    const text=clean.slice(0,c.offset)+c.original+clean.slice(c.offset+c.correction.length);
    const hit=(await spell(text)).find(f=>f.offset===c.offset&&f.original===c.original);
    const n=counts[c.group]??={cases:0,detected:0,first:0,top4:0};n.cases++;
    if(hit)n.detected++;
    if(hit?.suggestions[0]===c.correction)n.first++;
    else misses.push({...c,suggestions:hit?.suggestions??[]});
    if(hit?.suggestions.slice(0,4).includes(c.correction))n.top4++;
    const correctHit=(await spell(clean)).find(f=>f.offset===c.offset&&f.original===c.correction);
    if(correctHit)falseFlags.push({...c,suggestions:correctHit.suggestions});
  }
  const total=Object.values(counts).reduce((a,b)=>({cases:a.cases+b.cases,detected:a.detected+b.detected,first:a.first+b.first,top4:a.top4+b.top4}),{cases:0,detected:0,first:0,top4:0});
  if(process.env.KAI_219_REPORT)writeFileSync(process.env.KAI_219_REPORT,JSON.stringify({counts,total,misses,falseFlags},null,2)+'\n');
  if(process.env.KAI_219_BASELINE==='1')return;
  expect(falseFlags).toEqual([]);
  expect(total.detected).toBe(300);
  expect(total.first).toBeGreaterThanOrEqual(263);
  expect(total.top4).toBeGreaterThanOrEqual(293);
  expect(counts.double.first).toBeGreaterThanOrEqual(35);
  expect(counts.double.top4).toBeGreaterThanOrEqual(53);
},180000);

it('measures the standalone SDK with the same frozen typo fixture',()=>{
  const cases=JSON.parse(readFileSync(casesPath,'utf8')).cases as Case[];
  const dictionary=nspell(Buffer.from(british.aff),Buffer.from(british.dic));
  const ranks=new Map<string,number>();
  for(const line of readFileSync('src/vendor/lexicon/rank-en.txt','utf8').split('\n')){
    const [tier,words]=line.split('\t');
    if(words)for(const word of words.split(' '))if(word&&!ranks.has(word))ranks.set(word,Number(tier));
  }
  const counts:Record<string,{cases:number;detected:number;first:number;top4:number}>={};
  const flags:unknown[]=[];
  for(const c of cases){
    const clean=byId.get(c.id)!;
    const text=clean.slice(0,c.offset)+c.original+clean.slice(c.offset+c.correction.length);
    const opts={dictionary,rank:(w:string)=>ranks.get(w)};
    const hit=spellingFindings(text,dictionary,opts).find(f=>f.offset===c.offset&&f.original===c.original);
    const n=counts[c.group]??={cases:0,detected:0,first:0,top4:0};n.cases++;
    if(hit)n.detected++;
    if(hit?.suggestions[0]===c.correction)n.first++;
    if(hit?.suggestions.slice(0,4).includes(c.correction))n.top4++;
    const correctHit=spellingFindings(clean,dictionary,opts).find(f=>f.offset===c.offset&&f.original===c.correction);
    if(correctHit)flags.push(c);
  }
  const total=Object.values(counts).reduce((a,b)=>({cases:a.cases+b.cases,detected:a.detected+b.detected,first:a.first+b.first,top4:a.top4+b.top4}),{cases:0,detected:0,first:0,top4:0});
  if(process.env.KAI_219_SDK_REPORT)writeFileSync(process.env.KAI_219_SDK_REPORT,JSON.stringify({total,counts,flags},null,2)+'\n');
  if(process.env.KAI_219_BASELINE==='1')return;
  expect(flags).toEqual([]);
  expect(total.detected).toBe(300);
  expect(total.first).toBeGreaterThanOrEqual(267);
  expect(total.top4).toBeGreaterThanOrEqual(294);
  expect(counts.double.first).toBeGreaterThanOrEqual(39);
  expect(counts.double.top4).toBeGreaterThanOrEqual(54);
},180000);
