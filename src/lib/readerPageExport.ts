import type {PDFDocumentProxy} from 'pdfjs-dist';
import {PDFDocument,degrees} from 'pdf-lib';
export type PageExportFormat='pdf'|'png'|'jpg'|'webp'|'txt';
/** Export exactly the selected page; never reuse a canvas from a previous render. */
export async function exportReaderPage(file:File,pdf:PDFDocumentProxy,pageNumber:number,format:PageExportFormat,rotation=0):Promise<File>{
 const name=`${file.name.replace(/\.[^.]+$/,'')}-page-${pageNumber}`;
 if(format==='pdf'){
  const source=await PDFDocument.load(await file.arrayBuffer());const output=await PDFDocument.create();const [page]=await output.copyPages(source,[pageNumber-1]);page.setRotation(degrees((page.getRotation().angle+rotation)%360));output.addPage(page);
  return new File([new Uint8Array(await output.save())],`${name}.pdf`,{type:'application/pdf'});
 }
 const page=await pdf.getPage(pageNumber);
 if(format==='txt'){
  const content=await page.getTextContent();const text=content.items.filter(i=>'str'in i).map(i=>i.str+('hasEOL'in i&&i.hasEOL?'\n':' ')).join('').trim();
  if(!text)throw new Error('This page has no selectable text. Use Edit / OCR for a scanned page.');
  return new File([text],`${name}.txt`,{type:'text/plain;charset=utf-8'});
 }
 const viewport=page.getViewport({scale:1.5,rotation:(page.rotate+rotation)%360});
 if(viewport.width*viewport.height>24_000_000)throw new Error('This page is too large to export as an image. Choose PDF.');
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 try{
  await page.render({canvas,viewport,background:'#ffffff'}).promise;
  const mime=format==='jpg'?'image/jpeg':`image/${format}`;
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Could not create the page image.')),mime,.94));
  if(blob.type!==mime)throw new Error('This device does not support that image format. Choose PNG or PDF.');
  return new File([blob],`${name}.${format}`,{type:mime});
 }finally{canvas.width=canvas.height=0;}
}
