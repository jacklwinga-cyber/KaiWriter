import { withNotesHtml } from '../components/editor/references/notesHtml';
import {createEditor} from 'lexical';
import {$generateHtmlFromNodes} from '@lexical/html';
import {lexicalToPlainText,exportFilename} from './exportPlainText';
import {DEFAULT_PAGE_LAYOUT} from './pageLayout';
import {loadPdfRuntime} from './pdfRuntime';
import {sanitizeDocumentHtml} from './sanitizeDocumentHtml';
// The import engine, Word writer and PDF maker load only when a conversion runs.
const docx=()=>import('./exportDocx');
export type ConversionFormat='docx'|'pdf'|'txt'|'html';
export type PdfWordMode='editable'|'appearance'|'ocr';
export const CONVERSION_ACCEPT='.pdf,.docx,.doc,.odt,.rtf,.kaiwriter,.txt,.md,.markdown,.html,.htm,.png,.jpg,.jpeg,.webp';
export function conversionFormats(name:string):ConversionFormat[]{const extension=name.split('.').pop()?.toLowerCase();return extension==='pdf'?['docx','txt']:['pdf','docx','txt','html'];}
export async function pdfToWordState(file:File,mode:PdfWordMode,signal?:AbortSignal,progress?:(message:string)=>void){
 const runtime=await loadPdfRuntime();const task=runtime.getDocument({data:new Uint8Array(await file.arrayBuffer()),useSystemFonts:true});
 const abort=()=>{void task.destroy();};signal?.addEventListener('abort',abort,{once:true});
 try{
  const pdf=await task.promise;const children:Record<string,unknown>[]=[];let textPages=0;
  for(let number=1;number<=pdf.numPages;number++){
   if(signal?.aborted)throw new Error('Conversion cancelled.');progress?.(`Converting page ${number} of ${pdf.numPages}…`);const page=await pdf.getPage(number);
   if(number>1)children.push({type:'pagebreak',version:1});
   if(mode==='appearance'){
    const viewport=page.getViewport({scale:1.5});const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    if(canvas.width*canvas.height>20_000_000)throw new Error('This page is too large to convert. Try editable text mode.');
    await page.render({canvas,viewport}).promise;const width=Math.min(560,viewport.width),height=width*viewport.height/viewport.width;
    children.push({type:'paragraph',version:1,children:[{type:'image',version:1,src:canvas.toDataURL('image/png'),width,height,altText:`PDF page ${number}`}],format:'',indent:0,direction:null});canvas.width=canvas.height=0;
   }else{
    const content=await page.getTextContent();let line='';const lines:string[]=[];
    for(const item of content.items){if(!('str'in item))continue;line+=item.str+(item.hasEOL?'':' ');if(item.hasEOL){lines.push(line.trimEnd());line='';}}
    if(line.trim())lines.push(line.trimEnd());if(lines.some(line=>line.trim()))textPages++;
    for(const text of lines.length?lines:[''])children.push({type:'paragraph',version:1,format:'',indent:0,direction:null,children:[{type:'text',version:1,text,format:0,style:'',mode:'normal',detail:0}]});
   }
   page.cleanup();
  }
  if(mode==='editable'&&!textPages)throw new Error('This PDF contains scanned images. Choose OCR for editable text or “Keep page appearance” for pages as images.');
  return {root:{type:'root',version:1,children,format:'',indent:0,direction:null}};
 }finally{signal?.removeEventListener('abort',abort);await task.destroy();}
}
export async function convertDocument(file:File,format:ConversionFormat,mode:PdfWordMode='editable',signal?:AbortSignal,progress?:(message:string)=>void):Promise<File>{
 if(file.size>25*1024*1024)throw new Error('Choose a file smaller than 25 MB.');if(signal?.aborted)throw new Error('Conversion cancelled.');
 const name=file.name.replace(/\.[^.]+$/,'');let state:unknown;let layout=DEFAULT_PAGE_LAYOUT;
 if(/\.pdf$/i.test(file.name)){if(mode==='ocr'){const {extractDocumentText}=await import('./documentOcr');const text=await extractDocumentText(file,{first:1,last:20,forceOcr:true,clampLast:true},signal??new AbortController().signal,progress??(()=>{}));const {lexicalBuilder:b}=await import('./lexicalBuilder');state=JSON.parse(b.buildEditorState(...text.split(/\r?\n/).map(line=>b.paragraph(b.text(line)))));}else state=await pdfToWordState(file,format==='txt'?'editable':mode,signal,progress);}
 else if(/\.(png|jpe?g|webp)$/i.test(file.name)){
  const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);});
  const image=new Image();image.src=data;await image.decode();const width=Math.min(620,image.naturalWidth),height=width*image.naturalHeight/image.naturalWidth;
  state={root:{type:'root',version:1,children:[{type:'paragraph',version:1,children:[{type:'image',version:1,src:data,width,height,altText:name}]}]}};
 }else{const {importDocumentFile}=await import('./importDocument');const imported=await importDocumentFile(file,signal,progress);state=JSON.parse(imported.content);layout=imported.pageLayout??DEFAULT_PAGE_LAYOUT;}
 if(signal?.aborted)throw new Error('Conversion cancelled.');progress?.(`Creating ${format.toUpperCase()} copy…`);let blob:Blob;
 if(format==='docx')blob=await (await docx()).lexicalToDocxBlob(state,name,undefined,layout);
 else if(format==='txt')blob=new Blob([lexicalToPlainText(state,{notes:true})],{type:'text/plain;charset=utf-8'});
 else{
  const {IMPORT_NODES}=await import('./importDocument');
  const editor=createEditor({namespace:'KaiWriterConvert',nodes:IMPORT_NODES,onError:error=>{throw error;}});editor.setEditorState(editor.parseEditorState(JSON.stringify(state)));
  const html=withNotesHtml(editor.getEditorState().read(()=>sanitizeDocumentHtml($generateHtmlFromNodes(editor)),{editor}),editor);
  blob=format==='pdf'?await (await import('./documentPdf')).htmlToPdfBlob(html,name,layout,signal):new Blob([`<!doctype html><html><head><meta charset="utf-8"></head><body>${html}</body></html>`],{type:'text/html;charset=utf-8'});
 }
 if(signal?.aborted)throw new Error('Conversion cancelled.');return new File([blob],exportFilename(name,format),{type:blob.type});
}
export async function convertOpenDocument(editor:import('lexical').LexicalEditor,name:string,format:ConversionFormat,layout=DEFAULT_PAGE_LAYOUT):Promise<File>{
 const state=editor.getEditorState();let blob:Blob;
 if(format==='pdf'){const {editorToPdfBlob}=await import('./documentPdf');blob=await editorToPdfBlob(editor,name,layout,state);}
 else if(format==='docx')blob=await (await docx()).lexicalToDocxBlob(state.toJSON(),name,undefined,layout);
 else if(format==='txt')blob=new Blob([lexicalToPlainText(state.toJSON(),{notes:true})],{type:'text/plain;charset=utf-8'});
 else blob=new Blob([state.read(()=>sanitizeDocumentHtml($generateHtmlFromNodes(editor)),{editor})],{type:'text/html;charset=utf-8'});
 return new File([blob],exportFilename(name,format),{type:blob.type});
}
