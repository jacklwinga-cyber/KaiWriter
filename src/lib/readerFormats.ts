import {openDocumentArchive,parseDocumentXml} from './safeArchive';
import DOMPurify from 'dompurify';
export const WORKBOOK_EXTENSIONS=['xlsx','xls','xlsb','xlsm','ods','csv','tsv'];
export const READER_EXTENSIONS=['xlsx','xls','xlsb','xlsm','ods','csv','tsv','eml','msg','pdf','png','jpg','jpeg','webp','gif','bmp','avif','epub','mobi','azw','azw3','fb2','cbz'];
export const readerExtension=(name:string)=>name.split('.').pop()?.toLowerCase()??'';
export const isReaderFile=(name:string)=>READER_EXTENSIONS.includes(readerExtension(name));
export interface ReadingSection {title:string;html:string;}
// Render inert prose only. No ebook CSS, scripts, links, embedded frames or remote resources.
export function safeReadingHtml(html:string):string {
 return DOMPurify.sanitize(html,{ALLOWED_TAGS:['p','div','span','h1','h2','h3','h4','h5','h6','br','hr','strong','b','em','i','u','s','blockquote','pre','code','ul','ol','li','table','thead','tbody','tr','td','th','sup','sub'],ALLOWED_ATTR:[]});
}
function archivePath(base:string,relative:string):string {
 const parts=base.split('/').slice(0,-1);
 for(const p of decodeURIComponent(relative.split('#')[0]).split('/')) {if(p==='..')parts.pop();else if(p&&p!=='.')parts.push(p);}
 return parts.join('/');
}
export async function readEbook(file:File):Promise<ReadingSection[]> {
 const ext=readerExtension(file.name);
 if(file.size>25*1024*1024)throw new Error('Choose a file smaller than 25 MB.');
 if(['mobi','azw','azw3'].includes(ext)) {
  const {MOBI}=await import('../vendor/mobi.js');
  const book=await new MOBI({unzlib:async data=>new Uint8Array(await new Response(new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())}).open(file);
  try {
   if(book.sections.length>1500)throw new Error('Too many ebook chapters.');
   const sections:ReadingSection[]=[];let size=0;
   for(const [i,section] of book.sections.entries()) {
    const doc=await section.createDocument();const html=safeReadingHtml(doc.body?.innerHTML??new XMLSerializer().serializeToString(doc));size+=html.length;
    if(size>20*1024*1024)throw new Error('Ebook text exceeds the reading limit.');
    sections.push({title:doc.querySelector('h1,h2,h3')?.textContent?.slice(0,120)||`Chapter ${i+1}`,html});
   }
   return sections;
  }finally{book.destroy();}
 }
 if(ext==='fb2') {
  const doc=parseDocumentXml(await file.text());
  const sections=Array.from(doc.querySelectorAll('body > section'));
  return (sections.length?sections:[doc.documentElement]).map((s,i)=>({title:s.querySelector('title')?.textContent?.slice(0,120)||`Section ${i+1}`,html:safeReadingHtml(new XMLSerializer().serializeToString(s).replace(/<(\/?)(title|subtitle)(\s|>)/g,'<$1h2$3'))}));
 }
 const zip=await openDocumentArchive(await file.arrayBuffer());
 if(zip.file('META-INF/encryption.xml'))throw new Error('Encrypted EPUB resources are not supported. Use a DRM-free edition.');
 const container=zip.file('META-INF/container.xml');if(!container)throw new Error('Missing EPUB container.');
 const root=parseDocumentXml(await container.async('string')).querySelector('rootfile')?.getAttribute('full-path');
 if(!root||!zip.file(root))throw new Error('Missing EPUB package.');
 const opf=parseDocumentXml(await zip.file(root)!.async('string'));
 const items=new Map(Array.from(opf.querySelectorAll('manifest > item')).map(n=>[n.getAttribute('id'),n.getAttribute('href')??'']));
 const chapters=Array.from(opf.querySelectorAll('spine > itemref'));if(chapters.length>1500)throw new Error('Too many ebook chapters.');
 const result:ReadingSection[]=[];
 for(const [i,chapter] of chapters.entries()) {
  const href=items.get(chapter.getAttribute('idref'));const entry=href?zip.file(archivePath(root,href)):null;
  if(!entry)throw new Error('An EPUB chapter is missing.');
  const doc=new DOMParser().parseFromString(await entry.async('string'),'text/html');
  result.push({title:doc.querySelector('h1,h2,h3,title')?.textContent?.slice(0,120)||`Chapter ${i+1}`,html:safeReadingHtml(doc.body.innerHTML)});
 }
 if(!result.length)throw new Error('This EPUB has no readable chapters.');return result;
}
export async function readComic(file:File):Promise<Blob[]> {
 const zip=await openDocumentArchive(await file.arrayBuffer());
 const entries=Object.values(zip.files).filter(e=>!e.dir&&/\.(png|jpe?g|webp|gif)$/i.test(e.name)).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
 if(!entries.length)throw new Error('No supported images in this comic archive.');
 return Promise.all(entries.map(async e=>new Blob([await e.async('arraybuffer')],{type:`image/${/\.png$/i.test(e.name)?'png':/\.webp$/i.test(e.name)?'webp':/\.gif$/i.test(e.name)?'gif':'jpeg'}`})));
}
