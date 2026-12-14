import {loadPdfRuntime} from './pdfRuntime';
export type TextExtractionOptions={first:number;last:number;forceOcr:boolean;clampLast?:boolean};
export async function extractDocumentText(file:File,options:TextExtractionOptions,signal:AbortSignal,progress:(text:string)=>void):Promise<string>{
 if(file.size>25*1024*1024)throw new Error('Choose a file smaller than 25 MB.');
 if(!/\.(pdf|png|jpe?g|webp)$/i.test(file.name))throw new Error('Choose a PDF, PNG, JPEG or WebP file.');
 if(!Number.isInteger(options.first)||!Number.isInteger(options.last)||options.first<1||options.last<options.first||options.last-options.first>=20)throw new Error('Choose a range of up to 20 pages.');
 let worker:import('tesseract.js').Worker|undefined;let task:import('pdfjs-dist').PDFDocumentLoadingTask|undefined;
 let rejectAbort:(reason:Error)=>void=()=>{};
 const cancelled=new Promise<never>((_,reject)=>{rejectAbort=reject;});
 const abort=()=>{rejectAbort(new Error('Text recognition cancelled.'));void worker?.terminate();void task?.destroy();};
 const wait=<T,>(promise:Promise<T>)=>Promise.race([promise,cancelled]);
 signal.addEventListener('abort',abort,{once:true});
 const check=()=>{if(signal.aborted)throw new Error('Text recognition cancelled.');};
 const recognize=async(image:File|HTMLCanvasElement)=>{
  check();if(!worker){progress('Loading local English OCR…');const {createWorker}=await import('tesseract.js');check();
   const base=new URL('/ocr/',location.href).href;
   const pending=createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false,cacheMethod:'none',logger:message=>{if(!signal.aborted&&message.status==='recognizing text')progress(`Recognizing text: ${Math.round(message.progress*100)}%`);}});
   pending.then(value=>{if(signal.aborted)void value.terminate();}).catch(()=>{});worker=await wait(pending);
  }
  return (await wait(worker.recognize(image))).data.text.trim();
 };
 try{
  check();if(!/\.pdf$/i.test(file.name)){
   const bitmap=await createImageBitmap(file);const pixels=bitmap.width*bitmap.height;bitmap.close();if(pixels>20_000_000)throw new Error('Choose an image smaller than 20 megapixels.');return await recognize(file);
  }
  const runtime=await loadPdfRuntime();check();task=runtime.getDocument({data:new Uint8Array(await file.arrayBuffer()),useSystemFonts:true});const pdf=await wait(task.promise);
  if(options.first>pdf.numPages||(!options.clampLast&&options.last>pdf.numPages))throw new Error(`This PDF has ${pdf.numPages} pages. Adjust the page range.`);
  const last=Math.min(options.last,pdf.numPages);const pages:string[]=[];
  for(let number=options.first;number<=last;number++){
   check();progress(`Reading page ${number} of ${last}…`);const page=await wait(pdf.getPage(number));
   try{
    let text='';if(!options.forceOcr){const content=await wait(page.getTextContent());text=content.items.map(item=>'str'in item?item.str+(item.hasEOL?'\n':' '):'').join('').trim();}
    if(!text){const initial=page.getViewport({scale:2});const scale=Math.min(2,Math.sqrt(12_000_000/(initial.width*initial.height))*2);const viewport=page.getViewport({scale});const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
     try{await wait(page.render({canvas,viewport}).promise);text=await recognize(canvas);}finally{canvas.width=canvas.height=0;}}
    pages.push(text);
   }finally{page.cleanup();}
  }
  return pages.join('\n\n');
 }finally{signal.removeEventListener('abort',abort);await worker?.terminate();await task?.destroy();}
}
