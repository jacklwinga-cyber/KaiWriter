import {tmpdir} from 'node:os';
import {describe,it,expect,vi} from 'vitest';
import {runInNewContext} from 'node:vm';
import {readFileSync,existsSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {serviceWorkerSource,offlineFiles,lexiconCacheName} from '../../../offlinePlugin';

function worker(safeReplies:boolean[]=[],activateAfterInstall=false){
 const handlers:Record<string,(event:Record<string,unknown>)=>void>={};
 const cached={body:'cached shell'};const match=vi.fn(async()=>cached);const remove=vi.fn(async()=>true);
 const clients=safeReplies.map((safe,i)=>({id:String(i),postMessage:(data:{token:string})=>handlers.message({source:{id:String(i)},data:{type:'KAIWRITER_UPDATE_REPLY',token:data.token,safe}})}));
 const self={location:{origin:'https://writer.test'},addEventListener:(type:string,handler:typeof handlers[string])=>{handlers[type]=handler;},skipWaiting:vi.fn(),clients:{claim:vi.fn(async()=>{}),matchAll:vi.fn(async()=>clients)}};
 runInNewContext(serviceWorkerSource('kaiwriter-app-new',['/index.html','/assets/app.js'],activateAfterInstall),{self,URL,crypto:{randomUUID:()=> 'probe'},setTimeout,clearTimeout,caches:{open:async()=>({match,addAll:vi.fn(async()=>{})}),keys:async()=>['kaiwriter-app-old','kaiwriter-app-new','kaiwriter-lexicon-1','kaiwriter-lexicon-old','unrelated'],delete:remove},fetch:vi.fn()});
 return {handlers,cached,match,remove,self};
}
describe('installable app release',()=>{
 it('serves a consistent cached shell offline for document routes',async()=>{const w=worker();let response:Promise<unknown>|undefined;w.handlers.fetch({request:{method:'GET',mode:'navigate',url:'https://writer.test/doc/report'},respondWith:(p:Promise<unknown>)=>{response=p;}});expect(await response).toEqual(w.cached);expect(w.match).toHaveBeenCalledWith('/index.html',{ignoreVary:true});});
 it('serves cached code offline even when the host sends Vary: Origin (module scripts carry an Origin header)',async()=>{const w=worker();let response:Promise<unknown>|undefined;const request={method:'GET',mode:'cors',destination:'script',url:'https://writer.test/assets/app.js'};w.handlers.fetch({request,respondWith:(p:Promise<unknown>)=>{response=p;}});expect(await response).toEqual(w.cached);expect(w.match).toHaveBeenCalledWith(request,{ignoreVary:true});});
 it('never intercepts private API requests, writes or external services',()=>{const w=worker();const respondWith=vi.fn();for(const request of [{method:'POST',url:'https://writer.test/assets/app.js'},{method:'GET',url:'https://writer.test/api/account'},{method:'GET',url:'https://api.example.test/private'}])w.handlers.fetch({request,respondWith});expect(respondWith).not.toHaveBeenCalled();});
 it('preserves older app caches for legacy windows during an explicit legacy update',async()=>{const w=worker();expect(w.self.skipWaiting).not.toHaveBeenCalled();w.handlers.message({data:{type:'SKIP_WAITING'}});expect(w.self.skipWaiting).toHaveBeenCalledOnce();let task:Promise<unknown>|undefined;w.handlers.activate({waitUntil:(p:Promise<unknown>)=>{task=p;}});await task;expect(w.remove).not.toHaveBeenCalled();expect(w.self.clients.claim).toHaveBeenCalledOnce();});
 it('provides standalone launch metadata and real 192/512 pixel PNG icons',()=>{const manifest=JSON.parse(readFileSync(resolve('public/manifest.webmanifest'),'utf8'));expect(manifest.start_url).toBe('/app');expect(manifest.scope).toBe('/');expect(manifest.display).toBe('standalone');for(const size of [192,512]){const icon=manifest.icons.find((i:{sizes:string})=>i.sizes===`${size}x${size}`);expect(icon).toBeDefined();const png=readFileSync(resolve('public',icon.src.slice(1)));expect(png.readUInt32BE(16)).toBe(size);expect(png.readUInt32BE(20)).toBe(size);}expect(existsSync('public/icons/apple-touch-icon.png')).toBe(true);});
});

it('builds offline cache entries only from files that survived the final build',()=>{const dir=mkdtempSync(resolve(tmpdir(),'kaiwriter-offline-'));try{mkdirSync(resolve(dir,'assets'));writeFileSync(resolve(dir,'index.html'),'shell');writeFileSync(resolve(dir,'assets','reader.css'),'body{}');writeFileSync(resolve(dir,'sw.js'),'old');expect(offlineFiles(dir).sort()).toEqual(['/assets/reader.css','/index.html']);}finally{rmSync(dir,{recursive:true,force:true});}});

for(const [description,replies,shouldUpdate] of [['all windows are safe',[true,true],true],['another window has work open',[true,false],false]] as const){it(`coordinates automatic activation when ${description}`,async()=>{const w=worker([...replies]);let task:Promise<unknown>|undefined;w.handlers.message({data:{type:'CHECK_FOR_SAFE_UPDATE'},waitUntil:(p:Promise<unknown>)=>{task=p;}});await task;expect(w.self.skipWaiting).toHaveBeenCalledTimes(shouldUpdate?1:0);if(shouldUpdate){w.handlers.activate({waitUntil:(p:Promise<unknown>)=>{task=p;}});await task;expect(w.remove.mock.calls).toEqual([['kaiwriter-app-old'],['kaiwriter-lexicon-old']]);}});}

it('allows a manual update from a safe dashboard while retaining caches for another busy window',async()=>{const w=worker([true,false]);let task:Promise<unknown>|undefined;const postMessage=vi.fn();w.handlers.message({source:{id:'0',postMessage},data:{type:'CHECK_FOR_SAFE_UPDATE',manual:true},waitUntil:(p:Promise<unknown>)=>{task=p;}});await task;expect(w.self.skipWaiting).toHaveBeenCalledOnce();expect(postMessage).toHaveBeenCalledWith({type:'KAIWRITER_UPDATE_STATUS',status:'activating'});w.handlers.activate({waitUntil:(p:Promise<unknown>)=>{task=p;}});await task;expect(w.remove).not.toHaveBeenCalled();});
it('does not activate manually when the requesting window has open work',async()=>{const w=worker([false,true]);let task:Promise<unknown>|undefined;const postMessage=vi.fn();w.handlers.message({source:{id:'0',postMessage},data:{type:'CHECK_FOR_SAFE_UPDATE',manual:true},waitUntil:(p:Promise<unknown>)=>{task=p;}});await task;expect(w.self.skipWaiting).not.toHaveBeenCalled();expect(postMessage).toHaveBeenCalledWith({type:'KAIWRITER_UPDATE_STATUS',status:'blocked'});});
it('honours a manual click while an automatic safety check is already running',async()=>{
 const w=worker([true,false]);const pending:Promise<unknown>[]=[];const postMessage=vi.fn();
 const waitUntil=(p:Promise<unknown>)=>pending.push(p);
 w.handlers.message({data:{type:'CHECK_FOR_SAFE_UPDATE'},waitUntil});
 w.handlers.message({source:{id:'0',postMessage},data:{type:'CHECK_FOR_SAFE_UPDATE',manual:true},waitUntil});
 await Promise.all(pending);
 expect(w.self.skipWaiting).toHaveBeenCalledOnce();
 expect(postMessage).toHaveBeenCalledWith({type:'KAIWRITER_UPDATE_STATUS',status:'activating'});
});

it('activates the recovery worker after caching while retaining every older client cache',async()=>{const w=worker([],true);let task:Promise<unknown>|undefined;w.handlers.install({waitUntil:(p:Promise<unknown>)=>{task=p;}});await task;expect(w.self.skipWaiting).toHaveBeenCalledOnce();w.handlers.activate({waitUntil:(p:Promise<unknown>)=>{task=p;}});await task;expect(w.remove).not.toHaveBeenCalled();expect(w.self.clients.claim).toHaveBeenCalledOnce();});
it('pre-caches the fonts exports need, and caches other fonts when first used',()=>{const dir=mkdtempSync(resolve(tmpdir(),'kaiwriter-offline-'));try{mkdirSync(resolve(dir,'assets'));for(const f of ['LiberationSans-Regular-cbskN6YR.ttf','inter-latin-400-normal-CyCys3Eg.woff','inter-latin-ext-700-normal-TidjK2hL.woff2','inter-greek-400-normal-q2sYcFCs.woff','inter-vietnamese-400-normal-z.woff','roboto-latin-400-normal-x1.woff2'])writeFileSync(resolve(dir,'assets',f),'font');expect(offlineFiles(dir).sort()).toEqual(['/assets/LiberationSans-Regular-cbskN6YR.ttf','/assets/inter-greek-400-normal-q2sYcFCs.woff','/assets/inter-latin-400-normal-CyCys3Eg.woff','/assets/inter-latin-ext-700-normal-TidjK2hL.woff2']);const sw=serviceWorkerSource('kaiwriter-app-1',[],false);expect(sw).toContain("/\\.(woff2?|ttf|otf)$/");expect(sw).toMatch(/woff2\?\|ttf\|otf\)\$\/\.test\(u\.pathname\)&&!FILES\.includes\(u\.pathname\)\)\{e\.respondWith\(caches\.open\(CACHE\)\.then\(async c=>\{const saved=await c\.match/);}finally{rmSync(dir,{recursive:true,force:true});}});
it('keeps saved word data in its own store, named after its content, so app updates leave it alone',()=>{
 const dir=mkdtempSync(resolve(tmpdir(),'kaiwriter-lexicon-'));
 try{
  mkdirSync(resolve(dir,'lexicon/thesaurus'),{recursive:true});writeFileSync(resolve(dir,'lexicon/thesaurus/a.json'),'{"a":1}');
  const first=lexiconCacheName(dir);expect(first).toMatch(/^kaiwriter-lexicon-[0-9a-f]{12}$/);
  writeFileSync(resolve(dir,'index.html'),'a new app build');expect(lexiconCacheName(dir)).toBe(first);
  writeFileSync(resolve(dir,'lexicon/thesaurus/a.json'),'{"a":2}');expect(lexiconCacheName(dir)).not.toBe(first);
  const sw=serviceWorkerSource('kaiwriter-app-1',[],false,first);
  expect(sw).toContain(`const LEXICON=${JSON.stringify(first)}`);
  expect(sw).toContain("caches.open(u.pathname.startsWith('/lexicon/')?LEXICON:CACHE)");
  expect(sw).toMatch(/if\(u\.pathname\.startsWith\('\/language\/'\)\)\{e\.respondWith\(caches\.open\(LEXICON\)\.then\(c=>fetch\(e\.request\)/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
