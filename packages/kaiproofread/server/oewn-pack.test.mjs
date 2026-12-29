/** Explicit installed-data test: KAILEXICON_PACK_DIR points to the verified pack. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { openOewnPack } from './oewn-pack.mjs';
import { OEWN } from './oewn-pin.mjs';
import { createKaiProofreadServer } from './service.mjs';

const dir=process.env.KAILEXICON_PACK_DIR;
if(!dir) throw new Error('Set KAILEXICON_PACK_DIR to an installed verified pack');
const pack=await openOewnPack(dir);
test('complete pinned pack audit verifies all 256 bucket hashes and measured distinct counts',async()=>{
  const index=JSON.parse(await readFile(resolve(dir,'index.json'),'utf8'));
  const bytes=await readFile(resolve(dir,'lookup.pack'));
  const keys=new Set(), senseIds=new Set(), synsets=new Set();
  let records=0;
  for(let n=0;n<index.buckets.length;n++){
    const b=index.buckets[n], compressed=bytes.subarray(b.offset,b.offset+b.length);
    assert.equal(createHash('sha256').update(compressed).digest('hex'),b.sha256);
    const raw=gunzipSync(compressed,{maxOutputLength:b.rawLength});
    assert.equal(raw.length,b.rawLength);
    for(const [key,rows] of Object.entries(JSON.parse(raw))){
      assert.equal(createHash('sha256').update(key).digest()[0],n);
      assert.ok(!keys.has(key));keys.add(key);
      for(const row of rows){records++;senseIds.add(row.senseId);synsets.add(row.id);}
    }
  }
  assert.equal(keys.size,OEWN.keys);assert.equal(senseIds.size,OEWN.distinctSenseIds);
  assert.equal(synsets.size,OEWN.distinctSynsets);assert.equal(records,OEWN.lookupSenseRows);
});
test('real WordNet senses disambiguate bank, recognise sweeteners and phrases, and abstain',async()=>{
  const financial=await pack.lexicon.lookup('bank',{context:'I deposited money in a financial bank account with deposits.',partOfSpeech:'n'});
  assert.equal(financial.selection,'context-supported');
  assert.match(financial.senses[0].definitions[0],/financial institution/);
  assert.equal(financial.suggestedSenseId,financial.senses[0].senseId);
  const river=await pack.lexicon.lookup('bank',{context:'We sat on the bank beside the river water.'});
  assert.equal(river.selection,'context-supported');assert.match(river.senses[0].definitions[0],/body of water/);
  const none=await pack.lexicon.lookup('bank');assert.equal(none.selection,'no-context');assert.equal(none.suggestedSenseId,null);
  assert.equal((await pack.lexicon.lookup('sweeteners')).matchedForm,'sweetener');
  assert.equal((await pack.lexicon.lookup('heat pump')).match,'exact');
  assert.equal(await pack.lexicon.lookup('xyzzyqzx'),null);
});
test('verified pack is used by the actual local authenticated API',async()=>{
  const key='test-lexicon-api-key-long-enough-for-auth';
  const dictionary={correct:()=>true,suggest:()=>[]};
  const server=createKaiProofreadServer({apiKey:key,dictionaries:{'en-GB':dictionary,'en-US':dictionary},thesaurus:{lookUp:async()=>null},semantic:pack.lexicon,semanticInfo:pack.info});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  try{
    const base='http://127.0.0.1:'+server.address().port;
    const headers={authorization:'Bearer '+key,'content-type':'application/json'};
    const r=await fetch(base+'/v1/lexicon',{method:'POST',headers,body:JSON.stringify({word:'heat pump'})});
    assert.equal(r.status,200);const body=await r.json();
    assert.equal(body.source.id,'oewn-2025');assert.ok(body.senses[0].synsetId);
    const caps=await (await fetch(base+'/v1/capabilities',{headers})).json();
    assert.equal(caps.semanticLexicon.keys,131094);assert.equal(caps.externalProviders,false);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
test('refuses altered pack metadata or missing notice',async()=>{
  const temp=await mkdtemp(resolve(tmpdir(),'kai-oewn-invalid-'));
  try{
    await writeFile(resolve(temp,'index.json'),'{}');
    await symlink(resolve(dir,'lookup.pack'),resolve(temp,'lookup.pack'));
    await symlink(resolve(dir,'LICENSE.md'),resolve(temp,'LICENSE.md'));
    await symlink(resolve(dir,'WNDB_License.txt'),resolve(temp,'WNDB_License.txt'));
    await assert.rejects(openOewnPack(temp),/checksum mismatch/);
  }finally{await rm(temp,{recursive:true,force:true});}
});
