import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {contextualGrammarFindings,proofread,previewSafeCorrections,phraseContextFollowers,createVocabularyCatalog,proofreadDocument} from '../src/index';

const cases:readonly [string,string,string,string,string][]=[
  ['The price of the products are rising.','are','is','The price of the products is rising.','context-head-singular'],
  ['The condition of these components were assessed.','were','was','The condition of these components was assessed.','context-head-singular'],
  ['The total of the payments have changed.','have','has','The total of the payments has changed.','context-head-singular'],
  ['The dates for the meeting is wrong.','is','are','The dates for the meeting are wrong.','context-head-plural'],
  ['The results of the test was published.','was','were','The results of the test were published.','context-head-plural'],
  ['The details of the contract has changed.','has','have','The details of the contract have changed.','context-head-plural'],
  ['These invoice is overdue.','These','This','This invoice is overdue.','context-demonstrative-singular'],
  ['Those document was signed.','Those','That','That document was signed.','context-demonstrative-singular'],
  ['This invoices are overdue.','This','These','These invoices are overdue.','context-demonstrative-plural'],
  ['That files were deleted.','That','Those','Those files were deleted.','context-demonstrative-plural'],
  ['He has already went home.','went','gone','He has already gone home.','context-perfect-adverb'],
  ['They have recently wrote to us.','wrote','written','They have recently written to us.','context-perfect-adverb'],
  ["She hasn't ever drove a van.",'drove','driven',"She hasn't ever driven a van.",'context-perfect-adverb'],
  ['Have you ever saw the report?','saw','seen','Have you ever seen the report?','context-perfect-question'],
  ['Had he already took the keys?','took','taken','Had he already taken the keys?','context-perfect-question'],
  ['I did not went there.','went','go','I did not go there.','context-do-adverb'],
  ['She does usually sends a report.','sends','send','She does usually send a report.','context-do-adverb'],
  ['Did you already wrote to them?','wrote','write','Did you already write to them?','context-do-question'],
  ['Do they usually checks the files?','checks','check','Do they usually check the files?','context-do-question'],
  ['He can easily goes there.','goes','go','He can easily go there.','context-modal-adverb'],
  ['We will probably wrote a report.','wrote','write','We will probably write a report.','context-modal-adverb'],
  ['I have choose the option.','choose','chosen','I have chosen the option.','context-perfect-choose'],
  ['The principle amount of the loan is specified.','principle','principal','The principal amount of the loan is specified.','context-principal-loan'],
  ['The outstanding principle balance is shown.','principle','principal','The outstanding principal balance is shown.','context-principal-balance'],
  ['Follow the principal of least privilege.','principal','principle','Follow the principle of least privilege.','context-principle-least'],
  ['This is a breech of contract.','breech','breach','This is a breach of contract.','context-breach-contract'],
  ['We studied discreet mathematics.','discreet','discrete','We studied discrete mathematics.','context-discrete-maths'],
  ['The payment is overdo.','overdo','overdue','The payment is overdue.','context-overdue-payment'],
  ['I received your helpful advise.','advise','advice','I received your helpful advice.','context-advice-noun'],
  ['Bare in mind that the deadline may change.','Bare','Bear','Bear in mind that the deadline may change.','context-bear-mind'],
  ['Please bare with me while I check.','bare','bear','Please bear with me while I check.','context-bear-with'],
  ['This is between you and I.','I','me','This is between you and me.','context-between-pronoun'],
];
describe('KaiProofread 2.0 contextual grammar',()=>{
  it.each(cases)('finds a precise contextual correction for %s',(wrong,original,correction,right,id)=>{
    const matches=contextualGrammarFindings(wrong);
    const f=matches.find(x=>x.rule===id);
    expect(f).toBeDefined();
    expect(f?.reviewOnly).toBe(true);
    expect(f?.evidence.length).toBeGreaterThanOrEqual(2);
    expect(f?.original).toBe(original);
    expect(f?.suggestions).toEqual([correction]);
    expect(wrong.slice(f!.offset,f!.offset+f!.length)).toBe(original);
    expect(f!.contextOffset).toBeLessThanOrEqual(f!.offset);
    expect(f!.contextOffset+f!.contextLength).toBeGreaterThanOrEqual(f!.offset+f!.length);
    expect(wrong.slice(0,f!.offset)+correction+wrong.slice(f!.offset+f!.length)).toBe(right);
    expect(contextualGrammarFindings(right)).toEqual([]);
    expect(proofread(wrong,{checks:{clarity:false,tone:false}}).findings.some(x=>x.offset===f!.offset && x.suggestions.includes(correction))).toBe(true);
  });
  it.each([
    'The board of directors are meeting today.', 'The team of engineers are here.',
    'The price of the products and the taxes are rising.', 'The number of the items is unchanged.',
    'A number of the items are available.', 'The results of the test and the report are ready.',
    'This invoices customers automatically.', 'These invoice their customers monthly.',
    'I can easily saw wood.', 'They did not fell the trees.', 'We did not know the answer.',
    'She has already read the report.', 'We have never bought one.', 'He can easily write a report.',
    'The principal of the school spoke.', 'Our guiding principle remains unchanged.',
    'The discreet adviser spoke to the client.', 'The baby was in the breech position.',
    'We should not overdo the training.', 'Please advise on the invoice.',
    'The phrase “bare arms” is often used.', 'They bore the cost in mind.',
    'The dispute is between you and Ian.', 'A conversation between you and I am not involved in it.',
    'The price of the\nproducts are rising.', 'He has already. Went home.',
    'I did not saw the timber.', 'The price of the products `are` rising.',
    'He has `already` went home.', 'https://example.com/breech-of-contract',
    '`Please bare with me while I check.`', '~~~\nThe payment is overdo.\n~~~',
    'The price of the products `hidden` are rising.',
    'He can easily GoEs there.',
  ])('abstains on valid, uncertain or protected context: %s',text=>expect(contextualGrammarFindings(text)).toEqual([]));
  it('does not introduce contextual findings on the existing 1,000-sentence PUD clean-text sample',()=>{
    const corpus=JSON.parse(readFileSync(resolve('packages/kaiproofread/bench/data/pud.json'),'utf8')) as {sentences:{text:string}[]};
    expect(corpus.sentences).toHaveLength(1000);
    const hits=corpus.sentences.flatMap(s=>contextualGrammarFindings(s.text));
    expect(hits).toEqual([]);
  });
  it('maintains UTF-16 offsets and honours review-only, language, and limit boundaries',()=>{
    const text='😀 Notes. The price of the products are rising. Please bare with me while I check.';
    const hits=contextualGrammarFindings(text);
    expect(hits).toHaveLength(2);
    expect(hits[0].offset).toBe(text.indexOf('are'));
    expect(contextualGrammarFindings(text,{limit:1})).toHaveLength(1);
    expect(contextualGrammarFindings(text,{language:'fr'})).toEqual([]);
    expect(()=>contextualGrammarFindings(text,{limit:201})).toThrow();
    expect(proofread(text,{checks:{grammar:false}}).findings.some(x=>x.rule.startsWith('context-'))).toBe(false);
    const preview=previewSafeCorrections(text,{dictionary:{correct:()=>true,suggest:()=>[]}});
    expect(preview.previewText).toBe(text);
    expect(preview.reviewFindings.some(x=>x.rule==='context-head-singular')).toBe(true);
    const chunked=[...proofreadDocument(text,{chunkSize:200})].flatMap(x=>x.findings);
    expect(chunked.some(x=>x.offset===hits[0].offset&&x.original==='are')).toBe(true);
  });
});
describe('longer phrase completion',()=>{
  it('selects the longest known suffix and returns no generic guess from longer unknown context',()=>{
    expect(phraseContextFollowers('THANK YOU FOR YOUR')).toEqual({matchedContext:'thank you for your',candidates:['time','help','patience','payment','support']});
    expect(phraseContextFollowers('we will send the').matchedContext).toBe('will send the');
    expect(phraseContextFollowers('unknown word please')).toEqual({matchedContext:null,candidates:[]});
    expect(phraseContextFollowers('please. let me')).toEqual({matchedContext:null,candidates:[]});
    expect(phraseContextFollowers('x x x x x')).toEqual({matchedContext:null,candidates:[]});
    const result=phraseContextFollowers('please let me');result.candidates.push('injected');
    expect(phraseContextFollowers('please let me').candidates).toEqual(['know']);
  });
  it('only returns locale-confirmed prefix matches; preserves legacy next-word behaviour',async()=>{
    const shards:Record<string,string>={h:'help\t35\t8\n',p:'patience\t35\t8\npayment\t35\t16\n',t:'time\t35\t3\n',y:'you\t35\t24\n'};
    const catalog=createVocabularyCatalog(async letter=>shards[letter]??'');
    const gb=await catalog.contextualNext('thank you for your');
    expect(gb.mode).toBe('curated-phrase-completion');
    expect(gb.suggestions.map(x=>x.word)).toEqual(['help','patience']);
    const us=await catalog.contextualNext('thank you for your',{language:'en-US',prefix:'pa'});
    expect(us.suggestions.map(x=>x.word)).toEqual(['payment']);
    expect((await catalog.contextualNext('thank you for your',{prefix:'pa',limit:1})).suggestions.map(x=>x.word)).toEqual(['patience']);
    expect((await catalog.contextualNext('unknown word please')).suggestions).toEqual([]);
    expect((await catalog.next('thank')).map(x=>x.word)).toEqual(['you']);
  });
});
