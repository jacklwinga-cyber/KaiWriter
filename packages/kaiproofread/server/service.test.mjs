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
  happy: [['a', 'Feeling pleasure.', ['glad'], ['unhappy']]]
}));
const catalog = createVocabularyCatalog(async letter => letter === 'c' ? 'color\t35\t17\ncolour\t35\t9\ncolourist\t85\t32\n' : letter === 'y' ? 'you\t35\t24\n' : '');
let now = 0;
let server, base;
before(async () => {
  server = createKaiProofreadServer({ apiKey: secret, dictionaries, thesaurus, catalog, clock: () => now });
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
