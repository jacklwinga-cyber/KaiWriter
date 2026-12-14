import type * as PDF from 'pdfjs-dist';
/** Supply only the byte ranges the PDF engine requests from the local file. */
export async function localPdfRange(runtime:typeof PDF,file:File,onError:(error:unknown)=>void){
 const initial=new Uint8Array(await file.slice(0,65536).arrayBuffer());
 return new class extends runtime.PDFDataRangeTransport{
  stopped=false;
  requestDataRange(begin:number,end:number){if(this.stopped)return;if(!Number.isInteger(begin)||!Number.isInteger(end)||begin<0||end<=begin||end>file.size){onError(new Error('Invalid PDF byte range.'));return;}void file.slice(begin,end).arrayBuffer().then(bytes=>{if(!this.stopped)this.onDataRange(begin,new Uint8Array(bytes));}).catch(error=>{if(!this.stopped)onError(error);});}
  abort(){this.stopped=true;}
 }(file.size,initial,true,file.name);
}
