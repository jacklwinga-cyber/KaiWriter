import type {PDFDocumentProxy} from 'pdfjs-dist';
import type {ReadingSection} from './readerFormats';
let disposePrevious:(()=>void)|undefined;
/** A separate local document keeps workspace controls out of the print job. */
export async function printReader({pdf,images,sections,title,onProgress}:{pdf:PDFDocumentProxy|null;images:string[];sections:ReadingSection[];title:string;onProgress:(message:string)=>void}){
 disposePrevious?.();
 const frame=document.createElement('iframe');frame.title='Reader print document';frame.setAttribute('aria-hidden','true');frame.style.cssText='position:fixed;left:-10000px;top:0;width:800px;height:1000px;border:0';
 const urls:string[]=[];let stopped=false;
 const cleanup=()=>{stopped=true;frame.remove();urls.forEach(URL.revokeObjectURL);if(disposePrevious===cleanup)disposePrevious=undefined;};disposePrevious=cleanup;
 document.body.append(frame);
 try{
  const doc=frame.contentDocument;const win=frame.contentWindow;if(!doc||!win)throw new Error('The print window could not open.');
  doc.title=title;const style=doc.createElement('style');style.textContent='@page{size:auto;margin:15mm}body{margin:0;color:#000;background:#fff;font:12pt Arial,sans-serif}article{overflow-wrap:anywhere;line-height:1.5}article+article{break-before:page}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #777;padding:5px}.print-page{break-after:page;break-inside:avoid;margin:0}.print-page:last-child{break-after:auto}.print-page img{display:block;width:100%;height:100%;object-fit:contain}';doc.head.append(style);
  let totalBytes=0;
  if(pdf){
   if(pdf.numPages>500)throw new Error('This PDF has over 500 pages. Save the original from Share and print it using your PDF viewer.');
   for(let i=1;i<=pdf.numPages;i++){
    if(stopped)throw new Error('Printing cancelled.');onProgress(`Preparing page ${i} of ${pdf.numPages}…`);
    const page=await pdf.getPage(i);const natural=page.getViewport({scale:1});const scale=Math.min(2,Math.sqrt(8000000/(natural.width*natural.height)));const viewport=page.getViewport({scale});
    const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await page.render({canvas,viewport,intent:'print'}).promise;
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Could not prepare a page for printing.')),'image/png'));canvas.width=canvas.height=0;
    totalBytes+=blob.size;if(totalBytes>100*1024*1024)throw new Error('This print job is too large. Save the original from Share and print it using your PDF viewer.');
    if(stopped)throw new Error('Printing cancelled.');const url=URL.createObjectURL(blob);urls.push(url);const section=doc.createElement('section');section.className='print-page';const name=`reader-page-${i}`;style.textContent+=`@page ${name}{size:${natural.width}pt ${natural.height}pt;margin:0}.print-page-${i}{page:${name};width:${natural.width}pt;height:${natural.height}pt}`;section.classList.add(`print-page-${i}`);const image=doc.createElement('img');image.alt=`Page ${i}`;image.src=url;section.append(image);doc.body.append(section);await image.decode();
   }
  }else if(images.length){
   for(const [i,url] of images.entries()){const section=doc.createElement('section');section.className='print-page';section.style.height='240mm';const image=doc.createElement('img');image.alt=`Page ${i+1}`;image.src=url;section.append(image);doc.body.append(section);await image.decode();}
  }else{
   for(const section of sections){const article=doc.createElement('article');article.innerHTML=section.html;doc.body.append(article);}
  }
  if(stopped)throw new Error('Printing cancelled.');
  await doc.fonts.ready;win.addEventListener('afterprint',()=>setTimeout(cleanup,0),{once:true});win.focus();win.print();
 }catch(error){cleanup();throw error;}
}
