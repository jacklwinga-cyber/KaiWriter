import { mkdtemp, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadLocalGlossaries } from './local-glossaries.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import nspell from 'nspell';
import american from 'dictionary-en';
import british from 'dictionary-en-gb';
import { createThesaurus, createVocabularyCatalog, proofread } from '../dist/index.js';
import { createKaiProofreadServer } from './service.mjs';

const secret = 'local-test-key-long-enough-for-authentication';
const dictionaries = { 'en-US': nspell(american), 'en-GB': nspell(british) };
const thesaurus = createThesaurus(async () => ({
  sweetener: [['n', 'A substance that makes something sweeter.', ['sweetening agent']]],
  happy: [['a', 'Feeling pleasure.', ['glad'], ['unhappy']], ['n','An unrelated nominal sense.', ['example']]],
  aid: [['v', 'Give assistance.', ['assist','help']], ['n','Material assistance.', ['financial aid','assistance']]]
}));
const catalog = createVocabularyCatalog(async letter => letter === 'c' ? 'color\t35\t17\ncolour\t35\t9\ncolourist\t85\t32\n' : letter === 's' ? 'sweeten\t35\t24\nsweetener\t35\t24\nsweeteners\t35\t24\n' : letter === 'y' ? 'you\t35\t24\n' : letter === 'k' ? 'know\t35\t24\n' : letter === 't' ? 'to\t35\t24\n' : '');
const glossary = {format:'kailexicon-glossary',schema:1,id:'my-notes',title:'Trade notes',author:'Example author',rights:'original',rightsNote:'I wrote these entries.',entries:[{term:'project handover',definition:'Our final document delivery.'}]};
let now = 0;
let server, base;
before(async () => {
  server = createKaiProofreadServer({ apiKey: secret, dictionaries, thesaurus, catalog, glossaries:[glossary], clock: () => now });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  await new Promise(resolve => server.close(resolve));
});
const get = (path, token = secret) => fetch(base + path, { headers: { authorization: 'Bearer ' + token } });
const post = (path, body, token = secret) => fetch(base + path, {
  method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
  body: JSON.stringify(body)
});

test('local rewrite is authenticated, explicit, bounded and preserves facts', async () => {
  assert.equal((await post('/v1/rewrite',{text:'In order to help.',style:'improve'},'bad')).status,401);
  const result=await (await post('/v1/rewrite',{text:'In order to complete the work, pay £125 on Monday.',style:'concise'})).json();
  assert.equal(result.mode,'local-phrase-preview');
  assert.equal(result.rewrite,'To complete the work, pay £125 on Monday.');
  assert.equal(result.engine,'kaiproofread@2.3.0');
  assert.equal((await post('/v1/rewrite',{text:'Hello.',style:'expand'})).status,400);
  assert.equal((await post('/v1/rewrite',{text:'a'.repeat(6001),style:'improve'})).status,413);
  const unchanged=await (await post('/v1/rewrite',{text:'In order to help.',style:'improve',language:'fr'})).json();
  assert.equal(unchanged.unchanged,true);
});
test('health and authenticated capability discovery', async () => {
  assert.equal((await get('/v1/health', 'bad')).status, 200);
  assert.equal((await get('/v1/capabilities', 'bad')).status, 401);
  const r = await get('/v1/capabilities');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const data = await r.json();
  assert.equal(data.externalProviders, false);
  assert.ok(data.endpoints.includes('/v1/thesaurus'));
});
test('same result contract as SDK, with real Hunspell dictionaries', async () => {
  const text = 'We could of left. I will recieve the invoice.';
  const r = await post('/v1/proofread', { text, language: 'en-GB' });
  assert.equal(r.status, 200);
  const result = await r.json();
  assert.deepEqual(result, proofread(text, { language: 'en-GB', dictionary: dictionaries['en-GB'] }));
  assert.ok(result.findings.some(f => f.original === 'recieve' && f.suggestions.includes('receive')));
  assert.ok(result.findings.some(f => f.original === 'of' && f.suggestions.includes('have')));
});
test('corpus context ranks the same spelling slip differently without applying a guessed correction', async () => {
  const text = 'Please complete the fom before leaving. The materials were delivered fom the warehouse.';
  const result = await (await post('/v1/spelling', { text, language: 'en-GB' })).json();
  assert.equal(result.engine, 'kaiproofread@2.3.0');
  assert.deepEqual(result.findings.filter(f=>f.original==='fom').map(f=>f.suggestions[0]), ['form','from']);
  const preview = await (await post('/v1/autocorrect', { text, language: 'en-GB' })).json();
  assert.equal(preview.previewText, text);
  assert.deepEqual(preview.edits, []);
});
test('spelling and grammar endpoints filter categories and respect accepted words', async () => {
  const text = 'We could of left. Prowire will recieve the payment.';
  const s = await (await post('/v1/spelling', { text, accepted: ['Prowire'] })).json();
  assert.ok(s.findings.some(f => f.original === 'recieve'));
  assert.ok(s.findings.every(f => f.kind === 'spelling' && f.original !== 'Prowire'));
  const g = await (await post('/v1/grammar', { text })).json();
  assert.ok(g.findings.length);
  assert.ok(g.findings.every(f => f.kind === 'grammar'));
});
test('singular lookup, inflection and not found', async () => {
  const r = await post('/v1/definitions', { word: 'sweetener' });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).word, 'sweetener');
  assert.equal((await (await post('/v1/thesaurus', { word: 'sweeteners' })).json()).word, 'sweetener');
  assert.equal((await post('/v1/thesaurus', { word: 'qzzzx' })).status, 404);
});
test('vocabulary and dialect-aware prefix completion do not auto-accept extended words', async () => {
  const response = await post('/v1/vocabulary', { word: 'Colourist' });
  assert.equal(response.status, 200);
  const entry = await response.json();
  assert.equal(entry.word, 'colourist');
  assert.deepEqual(entry.dictionaryLanguages, []);
  const gb = await (await post('/v1/predict', { prefix: 'colo', language: 'en-GB' })).json();
  assert.deepEqual(gb.suggestions.map(s => s.word), ['colour']);
  const us = await (await post('/v1/predict', { prefix: 'colo', language: 'en-US' })).json();
  assert.deepEqual(us.suggestions.map(s => s.word), ['color']);
  const rare = await (await post('/v1/predict', { prefix: 'colo', includeExtended: true })).json();
  assert.deepEqual(rare.suggestions.map(s => s.word), ['colour', 'colourist']);
  assert.equal((await post('/v1/predict', { prefix: 'c' })).status, 400);
  assert.equal((await post('/v1/predict', { prefix: 'co', includeExtended: 'yes' })).status, 400);
  assert.equal((await post('/v1/vocabulary', { word: 'zzzzz' })).status, 404);
});
test('invalid, oversized and unknown requests fail without reflecting supplied text', async () => {
  for (const body of [{ text: null }, { text: 'a', limit: 0 }, { text: 'a', checks: { grammar: 'yes' } },
    { text: 'a', tone: 'unknown' }, { text: 'a', accepted: ['two words'] }, { text: 'a', unknown: true }]) {
    const response = await post('/v1/proofread', body);
    assert.equal(response.status, 400);
    assert.deepEqual(Object.keys(await response.json()), ['error']);
  }
  assert.equal((await post('/v1/proofread', { text: 'a'.repeat(20001) })).status, 413);
  assert.equal((await post('/v1/proofread', { text: 'a'.repeat(150000) })).status, 413);
  assert.equal((await get('/v1/proofread')).status, 405);
  assert.equal((await post('/v1/unknown', {})).status, 404);
  assert.equal((await post('/v1/definitions', { word: '../bad' })).status, 400);
});
test('autocorrect preview and contextual next-word routes are authenticated and bounded', async () => {
  const r = await post('/v1/autocorrect', { text:'I will recieve the invoice. I could of left.' });
  assert.equal(r.status,200);
  const preview=await r.json();
  assert.equal(preview.previewText,'I will receive the invoice. I could of left.');
  assert.equal(preview.mode,'preview-only');
  assert.ok(preview.reviewFindings.some(f=>f.original==='of'));
  assert.equal((await post('/v1/autocorrect',{text:'recieve'},'bad')).status,401);
  const next=await post('/v1/next',{previous:'thank',language:'en-GB'});
  assert.equal(next.status,200);assert.deepEqual((await next.json()).suggestions.map(w=>w.word),['you']);
  assert.equal((await post('/v1/next',{previous:'too many words'})).status,400);
  assert.equal((await post('/v1/next',{previous:'thank',limit:21})).status,400);
  const prefix=await post('/v1/predict',{prefix:'colo',previous:'good',language:'en-GB'});
  assert.equal(prefix.status,200);assert.equal((await prefix.json()).mode,'context-ranked-prefix');
});
test('semantic lookup augments legacy reference data and rejects invalid or unauthenticated requests', async () => {
  assert.equal((await post('/v1/lexicon',{word:'sweetener'},'bad')).status,401);
  const r=await post('/v1/lexicon',{word:'sweeteners',context:'food taste',partOfSpeech:'n',limit:1});
  assert.equal(r.status,200);
  const x=await r.json();
  assert.equal(x.matchedForm,'sweetener');assert.equal(x.match,'inflected');
  assert.equal(x.source.id,'princeton-wordnet-3.1');assert.equal(x.senses[0].senseId,null);
  assert.equal((await post('/v1/lexicon',{word:'unknownzz'})).status,404);
  for(const bad of [{word:'../bad'},{word:'sweetener',context:'x'.repeat(513)},
    {word:'sweetener',limit:31},{word:'sweetener',partOfSpeech:'bad'},{word:'sweetener',provider:'oxford'}])
    assert.equal((await post('/v1/lexicon',bad)).status,400);
  const caps=await (await get('/v1/capabilities')).json();
  assert.equal(caps.semanticLexicon.id,'princeton-wordnet-3.1');
  assert.ok(caps.endpoints.includes('/v1/lexicon'));assert.equal(caps.externalProviders,false);
});
test('professional routes expose read-only local reference packs and enforce validation', async () => {
  now += 60_001;
  assert.equal((await get('/v1/professional/packs','bad')).status,401);
  const info = await (await get('/v1/professional/packs')).json();
  assert.equal(info.uniqueTerms,308); assert.equal(info.packs.length,7);
  assert.equal(info.autoAcceptsSpelling,false);
  const capabilities = await (await get('/v1/capabilities')).json();
  assert.equal(capabilities.professionalLexicon.uniqueTerms,308);
  assert.ok(capabilities.endpoints.includes('/v1/professional/analyse'));
  const term = await (await post('/v1/professional/lookup',{term:'consumer unit'})).json();
  assert.equal(term.entries[0].pack,'electrical');
  assert.equal((await post('/v1/professional/lookup',{term:'consumer unitt'})).status,404);
  const browse = await (await post('/v1/professional/search',{prefix:'',pack:'plumbing',limit:50})).json();
  assert.equal(browse.entries.length,44);
  const contextual = await (await post('/v1/professional/context',{prefix:'heat',context:'combi boiler and expansion vessel'})).json();
  assert.equal(contextual.mode,'context-supported');
  assert.equal(contextual.pack,'plumbing');
  assert.deepEqual(contextual.entries.map(e=>e.term),['heat exchanger']);
  assert.equal((await post('/v1/professional/context',{prefix:'heat',context:'x'.repeat(2001)})).status,400);
  assert.equal((await post('/v1/professional/context',{prefix:'h',context:'combi boiler'})).status,400);
  assert.equal((await post('/v1/professional/context',{prefix:'heat',context:'combi boiler and expansion vessel'},'bad')).status,401);
  const text = '🔧 pro forma invoice and `consumer unit`, heat exchanger';
  const scan = await (await post('/v1/professional/analyse',{text})).json();
  assert.deepEqual(scan.matches.map(m=>text.slice(m.offset,m.offset+m.length)),['pro forma invoice','heat exchanger']);
  for (const [route,body] of [['lookup',{term:'a',unknown:true}],['search',{prefix:'xx',pack:'unknown'}],['search',{prefix:'',limit:4}],['search',{prefix:'co',limit:51}],['analyse',{text:'invoice',language:'fr'}],['analyse',{text:null}]]) {
    assert.equal((await post('/v1/professional/'+route,body)).status,400);
  }
  assert.equal((await post('/v1/professional/analyse',{text:'a'.repeat(20001)})).status,413);
  assert.equal((await post('/v1/professional/analyse',{text:'invoice'},'bad')).status,401);
  assert.equal((await get('/v1/professional/lookup')).status,405);
});
test('rate limit resets and character quota is enforced', async () => {
  now += 60_001;
  for (let i = 0; i < 60; i++) assert.equal((await post('/v1/proofread', { text: '' })).status, 200);
  const limited = await post('/v1/proofread', { text: '' });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
  now += 60_001;
  assert.equal((await post('/v1/proofread', { text: '' })).status, 200);
  // A fresh window: six exact-length calls consume the 120,000-character budget.
  now += 60_001;
  const text = ' '.repeat(20_000);
  for (let i = 0; i < 6; i++) assert.equal((await post('/v1/readability', { text })).status, 200);
  assert.equal((await post('/v1/proofread', { text: 'x' })).status, 429);
});

test('dictionary source discovery and unified lookup are local-only and authenticated', async()=>{
  now += 60_001;
  assert.equal((await get('/v1/dictionary/sources','bad')).status,401);
  const sources=await (await get('/v1/dictionary/sources')).json();
  assert.equal(sources.externalApiEnabled,false);
  assert.equal(sources.localGlossaries[0].count,1);
  const semantic=await (await post('/v1/dictionary/lookup',{term:'sweetener'})).json();
  assert.equal(semantic.sources.semantic,'found');
  const vocabulary=await (await post('/v1/dictionary/lookup',{term:'colour'})).json();
  assert.equal(vocabulary.vocabulary.word,'colour');
  const professional=await (await post('/v1/dictionary/lookup',{term:'consumer unit'})).json();
  assert.equal(professional.professional[0].pack,'electrical');
  const user=await (await post('/v1/dictionary/lookup',{term:'project handover'})).json();
  assert.equal(user.glossaries[0].entry.definition,'Our final document delivery.');
  assert.equal(user.automaticSpellingAcceptance,false);
  for(const body of [{term:'word',context:'secret'},{term:'word',provider:'oxford'},{term:'word',url:'https://example.com'},{term:'../bad'},{term:'word',limit:21},{term:'word',language:'fr'}])
    assert.equal((await post('/v1/dictionary/lookup',body)).status,400);
  assert.equal((await post('/v1/dictionary/lookup',{term:'word'},'bad')).status,401);
  const missing=await (await post('/v1/dictionary/lookup',{term:'unknownzz'})).json();
  assert.equal(missing.sources.glossaries,'not-found');
});
test('startup loader accepts only bounded, explicit local JSON glossaries',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kp-glossaries-'));
  try {
    await writeFile(join(dir,'notes.json'),JSON.stringify(glossary));
    assert.equal((await loadLocalGlossaries(dir))[0].id,'my-notes');
    await assert.rejects(loadLocalGlossaries('relative/path'));
    await symlink(join(dir,'notes.json'),join(dir,'link.json'));
    await assert.rejects(loadLocalGlossaries(dir));
    await rm(join(dir,'link.json'));
    await writeFile(join(dir,'duplicate.json'),JSON.stringify(glossary));
    await assert.rejects(loadLocalGlossaries(dir));
  } finally { await rm(dir,{recursive:true,force:true}); }
});

test('contextual intelligence: review-only evidence, phrase completion, auth and validation',async()=>{
  now+=60_001;
  assert.equal((await post('/v1/context/analyse',{text:'He has already went.'},'bad')).status,401);
  const text='😀 Notes. The price of the products are rising.';
  const response=await post('/v1/context/analyse',{text});
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.mode,'review-only');assert.equal(result.findings.length,1);
  const hit=result.findings[0];
  assert.equal(hit.reviewOnly,true);assert.equal(hit.suggestions[0],'is');
  assert.equal(text.slice(hit.offset,hit.offset+hit.length),'are');
  assert.ok(hit.evidence.length>=2);
  const grammar=await (await post('/v1/grammar',{text})).json();
  assert.ok(grammar.findings.some(f=>f.rule==='context-head-singular'));
  assert.equal((await (await post('/v1/context/analyse',{text,language:'fr'})).json()).findings.length,0);
  for(const body of [{text,provider:'openai'},{text,limit:201},{text,language:'bad locale'},{text:null}])
    assert.equal((await post('/v1/context/analyse',body)).status,400);
  assert.equal((await post('/v1/context/analyse',{text:'a'.repeat(20001)})).status,413);
  assert.equal((await post('/v1/context/complete',{previous:'please let me',prefix:'kn'},'bad')).status,401);
  const completed=await (await post('/v1/context/complete',{previous:'please let me',prefix:'kn',language:'en-GB'})).json();
  assert.equal(completed.matchedContext,'please let me');
  assert.deepEqual(completed.suggestions.map(x=>x.word),['know']);
  assert.equal(completed.mode,'curated-phrase-completion');
  const absent=await (await post('/v1/context/complete',{previous:'unknown word please'})).json();
  assert.deepEqual(absent.suggestions,[]);
  for(const body of [{previous:'one two three four five'},{previous:'../bad'},{previous:'please',prefix:'../bad'},{previous:'please',limit:21},{previous:'please',language:'fr'},{previous:'please',provider:'openai'}])
    assert.equal((await post('/v1/context/complete',body)).status,400);
  const caps=await (await get('/v1/capabilities')).json();
  assert.equal(caps.contextualIntelligence.neural,false);
  assert.ok(caps.endpoints.includes('/v1/context/analyse'));
  assert.ok(caps.endpoints.includes('/v1/context/complete'));
});

test('professional contextual upgrades are local, dialect-aware and review-only', async () => {
  now+=60_001;
  const text = 'Please confirm weather you can attend. I look forward to hear from you. The quote is £1,250.';
  const response = await post('/v1/context/analyse', { text, language:'en-GB' });
  assert.equal(response.status,200);
  const result = await response.json();
  const findings = result.findings.filter(f => ['context-whether-clause','context-gerund-complement'].includes(f.rule));
  assert.deepEqual(findings.map(f=>f.suggestions[0]), ['whether','hearing']);
  assert.ok(findings.every(f=>f.reviewOnly && text.slice(f.offset,f.offset+f.length)===f.original));
  for (const [language,replacement] of [['en-GB','cancelling'],['en-US','canceling']]) {
    const res = await post('/v1/grammar',{text:'I apologise for cancel the appointment.',language});
    assert.equal(res.status,200);
    const body = await res.json();
    assert.equal(body.findings.find(f=>f.rule==='context-gerund-object')?.suggestions[0],replacement);
  }
  const corrected = await (await post('/v1/correct',{text,language:'en-GB'})).json();
  assert.equal(corrected.correctedText,text);
  assert.ok(corrected.held>=2);
});

test('correct applies only sure fixes, leaves amounts and quotes, and says it ran locally', async () => {
  const text = 'We could of left earlier. She dont know the answer. The quote is £1,250 and he said “we could of won”.';
  const response = await post('/v1/correct', { text, language: 'en-GB' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-kai-execution-mode'), 'local-service');
  const body = await response.json();
  assert.equal(body.mode, 'sure-fixes-only');
  assert.equal(body.correctedText, "We could have left earlier. She doesn't know the answer. The quote is £1,250 and he said “we could of won”.");
  assert.deepEqual(body.fixes.map(f => f.rule), ['modal-of', 'agreement']);
  assert.ok(body.held >= 1, 'the quoted "could of" is held for review');
  const spelling = await (await post('/v1/correct', { text: 'There is alot to do. We could of left.', fix: 'spelling' })).json();
  assert.equal(spelling.correctedText, 'There is a lot to do. We could of left.');
  assert.equal((await post('/v1/correct', { text: 'Hello there.', fix: 'everything' })).status, 400);
  assert.equal((await post('/v1/correct', { text: 'Hello there.' }, 'wrong-key-wrong-key-wrong-key-wrong')).status, 401);
});

test('language names clear text and abstains on short or mixed text', async () => {
  const fr = await (await post('/v1/language', { text: 'Nous allons installer le nouveau tableau électrique lundi et tester tous les circuits.' })).json();
  assert.equal(fr.language, 'fr');
  assert.equal(fr.certainty, 'clear');
  const short = await (await post('/v1/language', { text: 'Invoice 1043' })).json();
  assert.equal(short.language, null);
  assert.equal(short.certainty, 'unclear');
  const caps = await (await get('/v1/capabilities')).json();
  assert.equal(caps.executionMode, 'local-service');
  assert.ok(caps.endpoints.includes('/v1/correct') && caps.endpoints.includes('/v1/language'));
});

test('opt-in corpus prediction and completed words retain validation and default contracts', async () => {
  const old = await (await post('/v1/next', {previous:'according'})).json();
  assert.deepEqual(old.suggestions, []);
  const result = await (await post('/v1/next', {previous:'according',corpus:true})).json();
  assert.equal(result.mode, 'corpus-assisted-next-word');
  assert.equal(result.suggestions[0].word, 'to');
  const completed = await (await post('/v1/predict', {prefix:'colour',includeExact:true})).json();
  assert.equal(completed.suggestions[0].word, 'colour');
  assert.equal((await post('/v1/predict', {prefix:'colour',includeExact:'true'})).status, 400);
  assert.equal((await post('/v1/next', {previous:'according',corpus:1})).status, 400);
  assert.equal((await post('/v1/next', {previous:'according',corpus:true},'bad')).status, 401);
});

test('2.1.6 misspelling recovery is offline, context-aware and review-only through the API', async () => {
  const text = 'Please submit the from by Friday. Inthe morning we will check the work. The parts areinthe van.';
  const full = await post('/v1/proofread', { text, language: 'en-GB' });
  assert.equal(full.status, 200);
  const result = await full.json();
  assert.equal(result.engine, 'kaiproofread@2.3.0');
  for (const [original, correction] of [['from','form'], ['Inthe','In the'], ['areinthe','are in the']]) {
    const hit = result.findings.find(f=>f.original===original);
    assert.equal(hit?.offset, text.indexOf(original));
    assert.equal(hit?.suggestions[0], correction);
  }
  const preview = await (await post('/v1/autocorrect', { text, language: 'en-GB' })).json();
  assert.equal(preview.previewText, text);
  assert.deepEqual(preview.edits, []);
  const protectedText = 'https://example.com/areinthe `Inthe`';
  const protectedResult = await (await post('/v1/proofread', { text:protectedText, language:'en-GB' })).json();
  assert.ok(!protectedResult.findings.some(f=>f.original==='areinthe'||f.original==='Inthe'));
});

test('2.1.7 phonetic recovery and opt-in frequency prefix mode use the local API without auto-edits', async () => {
  const text='the elektrishun checked the wiring';
  const response=await post('/v1/proofread',{text,language:'en-GB'});
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.engine,'kaiproofread@2.3.0');
  assert.equal(result.findings.find(f=>f.original==='elektrishun')?.suggestions[0],'electrician');
  const preview=await (await post('/v1/autocorrect',{text,language:'en-GB'})).json();
  assert.equal(preview.previewText,text);
  const prediction=await (await post('/v1/predict',{prefix:'colo',language:'en-GB',frequencyRank:true,corpus:true})).json();
  assert.equal(prediction.mode,'frequency-ranked-prefix');
  assert.deepEqual(prediction.suggestions.map(s=>s.word),['colour']);
  assert.equal((await post('/v1/predict',{prefix:'colo',frequencyRank:'true'})).status,400);
});

test('2.1.8 contextual spelling, severe sound spelling and mode boundaries in the local API', async () => {
  const text = 'The deposit has been payed already. Please precede with the installation. The district counsl issued the notice. The legal counsl advised the client. The engineer has practical nolij of the system.';
  const response = await post('/v1/proofread', {text,language:'en-GB'});
  assert.equal(response.status,200);
  const result = await response.json();
  assert.equal(result.engine,'kaiproofread@2.3.0');
  assert.deepEqual(result.findings.filter(f=>['payed','precede','counsl','nolij'].includes(f.original)).map(f=>f.suggestions[0]),['paid','proceed','council','counsel','knowledge']);
  const context = await (await post('/v1/context/analyse',{text,language:'en-GB'})).json();
  assert.deepEqual(context.findings.filter(f=>f.rule.startsWith('context-spell-')).map(f=>[f.original,f.suggestions[0],f.reviewOnly]),[['payed','paid',true],['precede','proceed',true]]);
  const preview = await (await post('/v1/autocorrect',{text,language:'en-GB'})).json();
  assert.equal(preview.previewText,text);
  assert.deepEqual(preview.edits,[]);
  const allowed = 'The sailor payed out the cable. Please insure that the doors are locked. The doctor conducted a sight assessment. The personal assistant replied.';
  const valid = await (await post('/v1/context/analyse',{text:allowed,language:'en-GB'})).json();
  assert.ok(!valid.findings.some(f=>f.rule.startsWith('context-spell-')));
  const protectedText = 'The district `counsl` issued the notice. The invoice was `payed` yesterday.';
  const protectedResult = await (await post('/v1/proofread',{text:protectedText,language:'en-GB'})).json();
  assert.ok(!protectedResult.findings.some(f=>['counsl','payed'].includes(f.original)));
  const personal = await (await post('/v1/spelling',{text:'The engineer has practical nolij of the system.',language:'en-GB',accepted:['nolij']})).json();
  assert.ok(!personal.findings.some(f=>f.original==='nolij'));
});


test('2.1.9 thesaurus optional phrase context preserves legacy calls and validates the selection', async () => {
  const plain=await (await post('/v1/thesaurus',{word:'aid'})).json();
  assert.deepEqual(plain.senses[0].synonyms,['assist','help']);
  const text='We will aid you with the project.';
  const response=await post('/v1/thesaurus',{word:'aid',context:text,at:text.indexOf('aid')});
  assert.equal(response.status,200);
  const ranked=await response.json();
  assert.deepEqual(ranked.senses[0].synonyms,['help','assist']);
  assert.equal(ranked.senses[0].contextualAlternative,'help');
  assert.deepEqual(ranked.senses[1],plain.senses[1]);
  assert.equal((await post('/v1/thesaurus',{word:'aid',context:text,at:0})).status,400);
  assert.equal((await post('/v1/thesaurus',{word:'aid',context:text})).status,400);
  assert.equal((await post('/v1/definitions',{word:'aid',context:text,at:text.indexOf('aid')})).status,400);
});

test('2.2.0 explicit adaptive prediction uses up to four words and preserves legacy callers', async () => {
  const response=await post('/v1/next',{previous:'please let me',contextualRank:true,language:'en-GB'});
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.mode,'adaptive-context-next-word');
  assert.equal(result.suggestions[0].word,'know');
  assert.equal((await post('/v1/next',{previous:'please let me'})).status,400);
  assert.equal((await post('/v1/next',{previous:'one two three four five',contextualRank:true})).status,400);
  assert.equal((await post('/v1/next',{previous:'please\nlet me',contextualRank:true})).status,400);
  assert.equal((await post('/v1/next',{previous:'according',contextualRank:'true'})).status,400);
  assert.equal((await post('/v1/next',{previous:'according',contextualRank:true},'bad')).status,401);
  const prefix=await (await post('/v1/predict',{prefix:'colour',previous:'I would like',contextualRank:true,includeExact:true,language:'en-GB'})).json();
  assert.equal(prefix.mode,'adaptive-context-prefix');
  assert.equal(prefix.suggestions[0].word,'colour');
  const text='Ill send the invoice. Id like to confirm the date.';
  const review=await (await post('/v1/proofread',{text,language:'en-GB'})).json();
  assert.deepEqual(review.findings.filter(f=>['Ill','Id'].includes(f.original)).map(f=>f.suggestions[0]),["I'll","I'd"]);
  const preview=await (await post('/v1/autocorrect',{text,language:'en-GB'})).json();
  assert.equal(preview.previewText,text);
});

test('2.2.1 clause reconstruction uses exact offsets, protects meaning and remains review-only', async () => {
  const text='I waiting for your response. We would like confirm the appointment. Thank you for you patience.';
  const response=await post('/v1/proofread',{text,language:'en-GB'});
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.engine,'kaiproofread@2.3.0');
  const repaired=result.findings.filter(f=>f.rule.startsWith('context-reconstruct-'));
  assert.deepEqual(repaired.map(f=>[f.original,f.suggestions[0]]),[['waiting','am waiting'],['confirm','to confirm'],['you','your']]);
  // The detailed context endpoint exposes evidence and reviewOnly; the stable
  // proofread envelope intentionally omits contextual metadata.
  const details=await (await post('/v1/context/analyse',{text,language:'en-GB'})).json();
  assert.deepEqual(details.findings.filter(f=>f.rule.startsWith('context-reconstruct-')).map(f=>[f.original,f.reviewOnly]),[['waiting',true],['confirm',true],['you',true]]);
  for(const f of repaired)assert.equal(text.slice(f.offset,f.offset+f.length),f.original);
  const preview=await (await post('/v1/autocorrect',{text,language:'en-GB'})).json();
  assert.equal(preview.previewText,text);
  const valid='I appreciate you understanding. We ready the equipment before each visit. The psychologist assessed the affect of the patient. Use `I waiting for your response.` as a literal.';
  const checked=await (await post('/v1/proofread',{text:valid,language:'en-GB'})).json();
  assert.ok(!checked.findings.some(f=>f.rule.startsWith('context-reconstruct-')||f.original==='affect'));
});

test('2.2.3 contextual spelling slots use exact offsets and remain explicit review suggestions', async () => {
  const text='I came form the office. We need too send the invoice. The box is to heavy to lift. Their will be a delay. Please check the report and them we can send it.';
  const response=await post('/v1/context/analyse',{text,language:'en-GB'});
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.engine,'kaiproofread@2.3.0');
  const hits=result.findings.filter(f=>f.rule.startsWith('context-spell-'));
  assert.deepEqual(hits.map(f=>[f.original,f.suggestions[0]]),[['form','from'],['too','to'],['to','too'],['Their','There'],['them','then']]);
  for(const f of hits){
    assert.equal(f.reviewOnly,true);
    assert.equal(text.slice(f.offset,f.offset+f.length),f.original);
  }
  const normal=await (await post('/v1/proofread',{text,language:'en-GB'})).json();
  assert.equal(normal.findings.filter(f=>f.rule.startsWith('context-spell-')).length,5);
  const preview=await (await post('/v1/autocorrect',{text,language:'en-GB'})).json();
  assert.equal(preview.previewText,text);
  const controls='We received the invoice form the supplier sent yesterday. We need too many invoices. Their will to succeed was strong. Please send it to me.';
  const safe=await (await post('/v1/context/analyse',{text:controls,language:'en-GB'})).json();
  assert.equal(safe.findings.filter(f=>f.rule.startsWith('context-spell-')).length,0);
});

test('2.2.4 explicit two-sided prediction validates boundaries and preserves locale/exact words',async()=>{
  const body={previous:'according',following:'the',contextualRank:true,language:'en-GB'};
  const response=await post('/v1/next',body);
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.engine,'kaiproofread@2.3.0');
  assert.equal(result.mode,'two-sided-context-next-word');
  assert.equal(result.suggestions[0].word,'to');
  const prefix=await post('/v1/predict',{prefix:'colour',previous:'the',following:'of',contextualRank:true,includeExact:true,language:'en-GB'});
  assert.equal(prefix.status,200);
  const completion=await prefix.json();
  assert.equal(completion.mode,'two-sided-context-prefix');
  assert.equal(completion.suggestions[0].word,'colour');
  assert.ok(completion.suggestions.every(e=>e.dictionaryLanguages.includes('en-GB')));
  for(const invalid of ['two words','the\n','the!','a'.repeat(33),1,null]){
    assert.equal((await post('/v1/next',{...body,following:invalid})).status,400);
  }
  assert.equal((await post('/v1/next',{...body,contextualRank:false})).status,400);
  assert.equal((await post('/v1/predict',{prefix:'co',following:'of',contextualRank:true})).status,400);
});

test('2.2.5 comparative vocabulary base forms are explicitly labelled and adjective-verified',async()=>{
  const thes=await post('/v1/thesaurus',{word:'happier'});
  assert.equal(thes.status,200);
  const entry=await thes.json();
  assert.equal(entry.engine,'kaiproofread@2.3.0');
  assert.equal(entry.word,'happy');
  assert.ok(entry.senses.length&&entry.senses.every(s=>s.pos==='a'||s.pos==='r'));
  const exact=await (await post('/v1/thesaurus',{word:'happy'})).json();
  assert.equal(exact.word,'happy');
  assert.ok(exact.senses.some(s=>s.pos==='n'));
  const sem=await post('/v1/lexicon',{word:'happiest',partOfSpeech:'a'});
  assert.equal(sem.status,200);
  const value=await sem.json();
  assert.equal(value.matchedForm,'happy');
  assert.equal(value.match,'inflected');
  assert.ok(value.senses.every(s=>s.pos==='a'));
});

test('2.2.5 short sound spelling and adjacent swaps remain explicit local review findings',async()=>{
  const text='He demonstrated a lack of nolij about the system. We drove across the brij over the river. Please check the prezhur gauge. The team completed the wrok on time.';
  const response=await post('/v1/spelling',{text,language:'en-GB'});
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.engine,'kaiproofread@2.3.0');
  assert.deepEqual(result.findings.map(f=>[f.original,f.suggestions[0]]),[['nolij','knowledge'],['brij','bridge'],['prezhur','pressure'],['wrok','work']]);
  for(const finding of result.findings)assert.equal(text.slice(finding.offset,finding.offset+finding.length),finding.original);
  const preview=await (await post('/v1/autocorrect',{text,language:'en-GB'})).json();
  assert.equal(preview.previewText,text);
  const accepted=await (await post('/v1/spelling',{text,language:'en-GB',accepted:['nolij']})).json();
  assert.ok(!accepted.findings.some(f=>f.original==='nolij'));
});

test('2.2.6 source-backed pronunciation suggestions are review only and respect accepted words',async()=>{
  const text='The colleague explained the nimonik device. He agreed to a rondevu with the team. The customer ordered a keesh for lunch.';
  const result=await (await post('/v1/spelling',{text,language:'en-GB'})).json();
  assert.equal(result.engine,'kaiproofread@2.3.0');
  assert.equal(result.findings.find(f=>f.original==='nimonik').suggestions[0],'mnemonic');
  assert.equal(result.findings.find(f=>f.original==='rondevu').suggestions[0],'rendezvous');
  assert.ok(result.findings.find(f=>f.original==='keesh').suggestions.includes('quiche'));
  const preview=await (await post('/v1/autocorrect',{text,language:'en-GB'})).json();
  assert.equal(preview.previewText,text);
  const accepted=await (await post('/v1/spelling',{text,language:'en-GB',accepted:['nimonik']})).json();
  assert.ok(!accepted.findings.some(f=>f.original==='nimonik'));
});

test('2.2.7 modern dictionary spelling recovery is independent and locale-specific',async()=>{
  const text='The auditable codebase includes a microcontroller. The client requested a framless enclosure.';
  const result=await (await post('/v1/spelling',{text,language:'en-GB'})).json();
  assert.equal(result.engine,'kaiproofread@2.3.0');
  for(const word of ['auditable','codebase','microcontroller'])assert.ok(!result.findings.some(f=>f.original===word));
  assert.equal(result.findings.find(f=>f.original==='framless').suggestions[0],'frameless');
  const uk=await (await post('/v1/spelling',{text:'The workflow includes tokenisaton.',language:'en-GB'})).json();
  const us=await (await post('/v1/spelling',{text:'The workflow includes tokenizaton.',language:'en-US'})).json();
  assert.equal(uk.findings.find(f=>f.original==='tokenisaton').suggestions[0],'tokenisation');
  assert.equal(us.findings.find(f=>f.original==='tokenizaton').suggestions[0],'tokenization');
  assert.equal((await (await post('/v1/autocorrect',{text,language:'en-GB'})).json()).previewText,text);
});

test('2.2.8 shared anchored thesaurus ranking and opt-in locale-verified inflections',async()=>{
 const localThesaurus=createThesaurus(async()=>({
  bank:[['n','sloping land beside water',['riverbank']],['n','a financial institution that accepts deposits',['depository']]],
  assistant:[['n','A person who helps.',['helper','supporter']]]
 }));
 // Dictionary membership has one British form only; discovery-only forms
 // must not be turned into a replaceable inflection.
 const localCatalog=createVocabularyCatalog(async letter=>letter==='a'?'assistants\t35\t24\n':letter==='h'?'helpers\t35\t8\n':letter==='s'?'supporters\t35\t32\n':'');
 const instance=createKaiProofreadServer({apiKey:secret,dictionaries,thesaurus:localThesaurus,catalog:localCatalog,clock:()=>now});
 await new Promise((resolve,reject)=>{instance.once('error',reject);instance.listen(0,'127.0.0.1',resolve);});
 const request=body=>fetch('http://127.0.0.1:'+instance.address().port+'/v1/thesaurus',{method:'POST',headers:{authorization:'Bearer '+secret,'content-type':'application/json'},body:JSON.stringify(body)});
 try{
  const text='The bank opened a savings account for a customer.';
  const response=await request({word:'bank',context:text,at:text.indexOf('bank')});
  assert.equal(response.status,200);
  const matched=await response.json();assert.equal(matched.contextMatch,true);assert.equal(matched.contextSource,'usage-profile');assert.ok(matched.senses[0].gloss.startsWith('a financial institution'));
  const adjacent='The bank was mentioned. A customer has a savings account.';
  assert.equal((await (await request({word:'bank',context:adjacent,at:adjacent.indexOf('bank')})).json()).contextMatch,false);
  const gb=await (await request({word:'assistants',language:'en-GB'})).json();
  assert.deepEqual(gb.inflectedAlternatives,[{senseIndex:0,form:'plural',words:['helpers']}]);
  const us=await (await request({word:'assistants',language:'en-US'})).json();
  assert.deepEqual(us.inflectedAlternatives,[]);
  assert.equal((await request({word:'assistants',language:'fr-FR'})).status,400);
 }finally{await new Promise(resolve=>instance.close(resolve));}
});

test('2.2.9 shared local count-aware prediction preserves exact words and locale boundaries',async()=>{
 for(const [prefix,previous,expected] of [['sweeten','a','sweetener'],['sweeten','two','sweeteners']]){
  const response=await post('/v1/predict',{prefix,previous,contextualRank:true,includeExact:true,language:'en-GB'});
  assert.equal(response.status,200);const result=await response.json();
  assert.equal(result.engine,'kaiproofread@2.3.0');assert.equal(result.suggestions[0].word,expected);
 }
 const plain=await (await post('/v1/predict',{prefix:'sweetener',includeExact:true,language:'en-GB'})).json();
 assert.equal(plain.suggestions[0].word,'sweetener');
});
