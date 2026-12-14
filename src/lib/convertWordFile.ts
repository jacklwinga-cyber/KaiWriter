let warmWorker:Worker|null=null;
let warmTimer:ReturnType<typeof setTimeout>|null=null;
export function prewarmWordConverter(){
 if(warmWorker||typeof Worker==='undefined')return;
 try{const worker=new Worker(new URL('./docxImport.worker.ts',import.meta.url),{type:'module'});warmWorker=worker;
  warmTimer=setTimeout(()=>{if(warmWorker===worker){worker.terminate();warmWorker=null;}warmTimer=null;},120_000);
  worker.onerror=()=>{if(warmWorker===worker){worker.terminate();warmWorker=null;if(warmTimer)clearTimeout(warmTimer);warmTimer=null;}};
 }catch{/* Opening a file reports converter errors if preloading is unavailable. */}
}
export function convertWordFile(arrayBuffer:ArrayBuffer,signal?:AbortSignal,onProgress?:(message:string)=>void,styleMap:string[]=[]):Promise<{value:string;messages:Array<{message:string}>;xml:string}> {
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new Error('Opening cancelled.'));return;}
  const worker=warmWorker??new Worker(new URL('./docxImport.worker.ts',import.meta.url),{type:'module'});warmWorker=null;if(warmTimer)clearTimeout(warmTimer);warmTimer=null;
  const finish=()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);worker.terminate();};
  const cancel=()=>{finish();reject(new Error('Opening cancelled. Your original file is unchanged.'));};
  const timer=setTimeout(()=>{finish();reject(new Error('Word conversion took too long. Try a smaller DOCX copy or export the source as HTML. Your original is unchanged.'));},30_000);
  signal?.addEventListener('abort',cancel,{once:true});
  worker.onmessage=event=>{if(event.data.progress){onProgress?.(event.data.progress);return;}finish();if(event.data.error)reject(new Error(event.data.error));else resolve(event.data.result);};
  worker.onerror=()=>{finish();reject(new Error('The Word converter could not start or stopped unexpectedly. Reload KaiWriter and try again.'));};
  try{worker.postMessage(styleMap.length?{data:arrayBuffer,styleMap}:arrayBuffer,[arrayBuffer]);}catch(error){finish();reject(error);}
 });
}
