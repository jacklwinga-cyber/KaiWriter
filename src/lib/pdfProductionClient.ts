import type { ProductionRequest } from './pdfProduction.worker';
import { PRODUCTION_MAX_AGGREGATE_BYTES, PRODUCTION_MAX_BYTES, PRODUCTION_MAX_PAGES, PRODUCTION_MAX_SOURCES, validatePageLayout } from '../../packages/kaidocs-engine/src/page-production/layout';

/** Run on bounded copies of used sources; never detach the organiser's original buffers. */
export function producePdf(request:ProductionRequest,signal:AbortSignal):Promise<Uint8Array>{
  signal.throwIfAborted();
  validatePageLayout(request.layout);
  const indices=[...new Set(request.plan.filter(p=>!p.blank).map(p=>p.source))];
  if(request.plan.length<1||request.plan.length>PRODUCTION_MAX_PAGES||indices.length>PRODUCTION_MAX_SOURCES||indices.some(i=>!request.sources[i]||request.sources[i].byteLength>PRODUCTION_MAX_BYTES)||indices.reduce((n,i)=>n+request.sources[i].byteLength,0)>PRODUCTION_MAX_AGGREGATE_BYTES)return Promise.reject(new Error('Page layout supports up to 100 pages, 10 PDFs, 25 MiB each and 75 MiB total.'));
  const sources=indices.map(i=>request.sources[i].slice(0));
  const plan=request.plan.map(p=>p.blank?p:{...p,source:indices.indexOf(p.source)});
  const worker=new Worker(new URL('./pdfProduction.worker.ts',import.meta.url),{type:'module'});
  return new Promise((resolve,reject)=>{
    let done=false;
    const finish=(error?:Error,bytes?:Uint8Array)=>{
      if(done)return;done=true;clearTimeout(timeout);signal.removeEventListener('abort',abort);worker.terminate();
      if(error)reject(error);else resolve(bytes!);
    };
    const abort=()=>finish(new DOMException('Cancelled','AbortError'));
    const timeout=setTimeout(()=>finish(new Error('Page layout timed out. Nothing was saved.')),90_000);
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=(event:MessageEvent<{ok:true;bytes:Uint8Array}|{ok:false;message:string}>)=>event.data.ok?finish(undefined,event.data.bytes):finish(new Error(event.data.message));
    worker.onerror=()=>finish(new Error('The local page layout worker failed. Nothing was saved.'));
    worker.onmessageerror=()=>finish(new Error('The page layout result could not be read.'));
    try{worker.postMessage({...request,sources,plan},sources);}catch{finish(new Error('Could not start page layout. Nothing was saved.'));}
  });
}
