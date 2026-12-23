import {it} from 'vitest';
import assert from 'node:assert/strict';
import {proofread,proofreadDocument,protectedSpans,makeLiteralSlicer,ENGINE_VERSION,rulesData} from '../../../packages/kaiproofread/src/index';
import {englishGrammarFindings} from '../grammarRules';
import {offlineIssues,localGrammarIssues} from '../offlineProofreading';
import {advancedGrammarIssues} from '../advancedGrammar';
import {DEFAULT_ADVANCED} from '../advancedWriting';
import type {ProofContext} from '../offlineProofreading';
const checks={grammar:true,spelling:false,punctuation:false,clarity:false,tone:false};
const ctx:ProofContext={language:'en-GB',prefs:{...DEFAULT_ADVANCED,clarity:false,punctuation:false},accepted:[],addons:[],includeSuggestions:false};
const examples=[
 ['Please bare with me.','bare','bear'],
 ['I look forward to hear from you.','hear','hearing'],
 ['We need your advise.','advise','advice'],
 ['I added a sweeteners.','sweeteners','sweetener'],
 ['These invoice are overdue.','invoice','invoices'],
 ['Please except our apologies.','except','accept'],
 ['The list of invoices are here.','are','is'],
 ['The price of boilers are high.','are','is'],
 ['Everyone have a copy.','have','has'],
 ['We could already went home.','went','go'],
 ['He has just wrote the report.','wrote','written'],
 ['😀 Please BARE with us.','BARE','BEAR'],
] as const;
for(const [text,original,replacement] of examples)it('real offline editor route: '+text,()=>{
 const direct=proofread(text,{checks}).findings;
 const editor=advancedGrammarIssues(text,'en-GB',ctx);
 const workerCore=offlineIssues(text,ctx,[]);
 for(const findings of [direct,editor,workerCore]){
  const f=findings.find(x=>x.original===original&&x.suggestions.includes(replacement));
  assert.ok(f,JSON.stringify(findings));assert.equal(f.offset,text.indexOf(original));assert.equal(text.slice(f.offset,f.offset+f.length),f.original);
 }
 assert.ok(englishGrammarFindings(text).some(f=>f.original===original&&f.suggestions.includes(replacement)));
});
it('clean controls: no new contextual findings on valid text, including compounds and ambiguous forms',()=>{
 for(const text of ['I look forward to work.','Please bear with me.','We need your advice.','We need a sweetener.','These invoice templates are overdue.','The Netherlands is beautiful.','Many equipment suppliers attended.','The price of boilers is high.','She read the report.','These invoices are overdue.']){
  assert.ok(!englishGrammarFindings(text).some(x=>x.rule.startsWith('kai-context-')||x.rule.startsWith('kai-semantic-')),text);
 }
});
it('literal ranges are excluded by the shared engine and real editor route',()=>{
 for(const text of ['`Please bare with me.`','```\nI added a sweeteners.\n```','`Please bare with me.','https://example.com/could/of','foo@example.com']){
  assert.ok(!offlineIssues(text,ctx,[]).some(f=>protectedSpans(text).some(s=>f.offset<s.end&&f.offset+f.length>s.start)));
  assert.ok(!proofread(text,{checks}).findings.some(f=>protectedSpans(text).some(s=>f.offset<s.end&&f.offset+f.length>s.start)));
 }
 const text='`teh` teh';assert.deepEqual(localGrammarIssues(text,'en-GB',[]).map(f=>f.offset),[6]);
});
it('full-document chunks protect code fences across chunk boundaries; outside finding offset is exact',()=>{
 const text='```\n'+('Please bare with me. We need your advise.\n').repeat(40)+'```\nPlease bare with me.';
 const chunks=[...proofreadDocument(text,{checks,chunkSize:200})];
 assert.ok(chunks.length>5);const findings=chunks.flatMap(c=>c.findings);
 assert.equal(findings.length,1);assert.equal(findings[0].offset,text.lastIndexOf('bare'));
 // Real worker route receives clipped spans from the full source, not each chunk in isolation.
 const slice=makeLiteralSlicer(text);const got=[];
 for(let start=0;start<text.length;start+=200){
  const part=text.slice(start,start+200);
  for(const f of offlineIssues(part,ctx,[],slice(start,part.length)))got.push({...f,offset:f.offset+start});
 }
 assert.equal(got.length,1);assert.equal(got[0].offset,text.lastIndexOf('bare'));
});
it('disabled grammar and semantic switches, accepted spelling, and no duplicate contextual edits',()=>{
 const text='Please bare with me.';
 assert.equal(proofread(text,{checks:{...checks,semantic:false}}).findings.length,0);
 assert.equal(proofread(text,{checks:{...checks,grammar:false}}).findings.length,0);
 assert.ok(!offlineIssues(text,{...ctx,prefs:{...ctx.prefs,grammar:false}},[]).some(f=>f.kind==='grammar'));
 assert.ok(!offlineIssues('teh',{...ctx,accepted:['teh']},[]).some(f=>f.kind==='spelling'));
 assert.equal(proofread(text,{checks}).findings.length,1);
});
it('engine version and data export version agree without changing the rule format',()=>{
 assert.equal(ENGINE_VERSION,'1.3.0');assert.equal(rulesData().engine,ENGINE_VERSION);assert.equal(rulesData().version,1);
});
