import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import type {Plugin} from 'vite';

/**
 * `lexicon` names a separate store for KaiLexicon word data, named after its content: an app
 * update that leaves the word data alone keeps what the person saved for offline use.
 */
export function serviceWorkerSource(cache:string,files:string[],activateAfterInstall=false,lexicon='kaiwriter-lexicon-1'):string{
 return `const CACHE=${JSON.stringify(cache)};const LEXICON=${JSON.stringify(lexicon)};const FILES=${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>${activateAfterInstall?'self.skipWaiting()':'undefined'})));
let safeActivation=false;let checking=null;const replies=new Map();
async function safeUpdate(manual,requester){
 if(checking){await checking;if(!manual)return;}
 checking=(async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  if(!windows.length)return;
  const token=crypto.randomUUID();
  const answers=windows.map(client=>new Promise(resolve=>{
   const key=token+':'+client.id;const timer=setTimeout(()=>{replies.delete(key);resolve(false);},3000);
   replies.set(key,ok=>{clearTimeout(timer);replies.delete(key);resolve(ok);});
   client.postMessage({type:'KAIWRITER_UPDATE_PROBE',token,manual});
  }));
  const results=await Promise.all(answers);const allSafe=results.every(Boolean);
  const requesterSafe=manual&&requester&&windows.some((client,index)=>client.id===requester.id&&results[index]);
  if(allSafe||requesterSafe){safeActivation=allSafe;requester?.postMessage({type:'KAIWRITER_UPDATE_STATUS',status:'activating'});await self.skipWaiting();}
  else requester?.postMessage({type:'KAIWRITER_UPDATE_STATUS',status:'blocked'});
 })();
 try{await checking;}finally{checking=null;}
}
self.addEventListener('message',e=>{
 if(e.data?.type==='KAIWRITER_UPDATE_REPLY'&&e.source?.id){replies.get(e.data.token+':'+e.source.id)?.(e.data.safe===true);return;}
 if(e.data?.type==='CHECK_FOR_SAFE_UPDATE'){e.waitUntil(safeUpdate(e.data.manual===true,e.source));return;}
 // Compatibility with an already installed older release's explicit update button.
 if(e.data?.type==='SKIP_WAITING')self.skipWaiting();
});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all((safeActivation?keys:[]).filter(k=>(k.startsWith('kaiwriter-app-')&&k!==CACHE)||(k.startsWith('kaiwriter-lexicon-')&&k!==LEXICON)).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 // Share sheet (Android): keep the shared file or text for the app to open, then show the app.
 if(e.request.method==='POST'&&u.origin===self.location.origin&&u.pathname==='/share-target'){
  e.respondWith((async()=>{
   try{
    const form=await e.request.formData();
    const file=form.getAll('files').find(f=>f&&typeof f==='object'&&typeof f.size==='number'&&f.size>0);
    const text=['title','text','url'].map(k=>form.get(k)).filter(v=>typeof v==='string'&&v.trim()).join('\\n');
    const box=await caches.open('kaiwriter-shared');
    for(const k of await box.keys())await box.delete(k);
    if(file)await box.put('/shared/file',new Response(file,{headers:{'x-kw-name':encodeURIComponent(file.name||'Shared file')}}));
    else if(text)await box.put('/shared/file',new Response(text,{headers:{'x-kw-name':encodeURIComponent('Shared text.txt')}}));
   }catch{}
   return Response.redirect(self.location.origin+'/app?shared=1',303);
  })());
  return;
 }
 if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 // Keep the cached shell and its hashed chunks together until an update is accepted.
 if(e.request.mode==='navigate'){
  // A host that redirects /index.html leaves a redirected copy in the cache, which browsers refuse
  // for page loads ("net::ERR_FAILED" on reload). Serve its body as a plain response instead.
  e.respondWith(caches.open(CACHE).then(c=>c.match('/index.html',{ignoreVary:true})).then(r=>r?(r.redirected?r.blob().then(body=>new Response(body,{status:200,headers:{'content-type':r.headers.get('content-type')||'text/html; charset=utf-8'}})):r):fetch(e.request)).catch(()=>fetch(e.request)));return;
 }
 // The language manifest: fresh when online, the last copy when offline (it lists the word data saved above).
 if(u.pathname.startsWith('/language/')){e.respondWith(caches.open(LEXICON).then(c=>fetch(e.request).then(async response=>{if(response.ok)await c.put(u.pathname,response.clone());return response;}).catch(async()=>(await c.match(u.pathname,{ignoreVary:true}))||Response.error())));return;}
 // OCR models and KaiLexicon data (thesaurus, catalogue, subject packs) are cached the first time they are
 // used, or all at once when the person saves them for offline use.
 if(u.pathname.startsWith('/ocr/')||u.pathname.startsWith('/lexicon/')){e.respondWith(caches.open(u.pathname.startsWith('/lexicon/')?LEXICON:CACHE).then(async c=>{const saved=await c.match(e.request,{ignoreVary:true});if(saved)return saved;const response=await fetch(e.request);if(response.ok)await c.put(e.request,response.clone());return response;}));return;}
 // Fonts are cached the first time they are used, so a font shown once is there offline too.
 if(u.pathname.startsWith('/assets/')&&/\\.(woff2?|ttf|otf)$/.test(u.pathname)&&!FILES.includes(u.pathname)){e.respondWith(caches.open(CACHE).then(async c=>{const saved=await c.match(e.request,{ignoreVary:true});if(saved)return saved;const response=await fetch(e.request);if(response.ok)await c.put(e.request,response.clone());return response;}));return;}
 // Only public app files are cached; account and document API responses bypass this worker.
 // ignoreVary: a host may send Vary: Origin, and module scripts carry an Origin header that the
 // install step's requests did not, so without it every chunk misses the cache when offline.
 if(u.pathname.startsWith('/assets/')&&!FILES.includes(u.pathname)){e.respondWith(caches.match(e.request,{ignoreVary:true}).then(r=>r||fetch(e.request)));return;}
 if(FILES.includes(u.pathname))e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreVary:true})).then(r=>r||fetch(e.request)));
});`;
}
/** Fonts that PDF and PowerPoint export need even before they have been shown (about 350 KB); the other fonts are cached when first used. */
export const ESSENTIAL_FONT=/^assets\/(LiberationSans-Regular-[\w-]+\.ttf|inter-(latin|latin-ext|cyrillic|greek)-(400|700)-normal-[\w-]+\.woff2?)$/;
export function offlineFiles(directory:string,prefix=''):string[]{
 return readdirSync(join(directory,prefix),{withFileTypes:true}).flatMap(entry=>{
  const name=prefix?`${prefix}/${entry.name}`:entry.name;
  if(name==='ocr'||name==='native'||name==='lexicon')return [];
  if(entry.isDirectory())return offlineFiles(directory,name);
  return name!=='sw.js'&&(/\.(mjs|js|css|html|svg|png|jpg|ico|wasm|gz|webmanifest)$/.test(name)||ESSENTIAL_FONT.test(name))?['/'+name]:[];
 });
}
/** A name for the word-data store that changes only when a file under lexicon/ changes. */
export function lexiconCacheName(directory:string):string{
 const hash=createHash('sha256');
 const walk=(prefix:string)=>{for(const entry of readdirSync(join(directory,prefix),{withFileTypes:true}).sort((x,y)=>x.name.localeCompare(y.name))){const name=`${prefix}/${entry.name}`;if(entry.isDirectory())walk(name);else hash.update(name).update(readFileSync(join(directory,name)));}};
 try{walk('lexicon');}catch{return 'kaiwriter-lexicon-1';}
 return `kaiwriter-lexicon-${hash.digest('hex').slice(0,12)}`;
}
export function offlinePlugin(buildId=new Date().toISOString()):Plugin{
 let outputDirectory='';
 return {name:'kaiwriter-offline',apply:'build',
  configResolved(config){outputDirectory=resolve(config.root,config.build.outDir);},
  // CSS-only JS chunks can disappear after generateBundle. Build the cache list
  // from final files so one missing optional chunk cannot prevent every update.
  closeBundle(){writeFileSync(join(outputDirectory,'build.json'),JSON.stringify({buildId}));writeFileSync(join(outputDirectory,'sw.js'),serviceWorkerSource(`kaiwriter-app-${Date.now()}`,offlineFiles(outputDirectory),buildId.startsWith('0.2.36-'),lexiconCacheName(outputDirectory)));},
 };
}
