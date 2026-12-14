import {openDocumentArchive} from './safeArchive';
export interface WordRevision {kind:'insert'|'delete';author:string;date:string;id:string}
/** Rewrite text revisions as styled runs before Mammoth can discard deletions. */
export async function prepareWordReview(data:ArrayBuffer,xml:string){
 const revisions:WordRevision[]=[];
 const withBreaks=xml.replace(/(<w:pPr\b[^>]*>)([\s\S]*?)(<\/w:pPr>)/g,(whole:string,start:string,props:string,end:string)=>{
  const before=props.match(/<w:pageBreakBefore\b([^>]*)(?:\/>|>[\s\S]*?<\/w:pageBreakBefore>)/);
  return before&&!/w:val=["'](?:0|false|off)["']/.test(before[1])?`${start}${props}${end}<w:r><w:br w:type="page"/></w:r>`:whole;
 });
 const revised=withBreaks.replace(/<w:(ins|del)\b(?![^>]*\/>)([^>]*)>([\s\S]*?)<\/w:\1>/g,(whole:string,kind:string,attrs:string,body:string)=>{
  // Structural and nested revisions need their original Word representation.
  if(/<w:(?:p|tr|tc|ins|del)\b/.test(body)||!/<w:r\b/.test(body))return whole;
  const attr=(name:string)=>(attrs.match(new RegExp('w:'+name+'="([^"]*)"'))?.[1]??'').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  const index=revisions.length;if(index>=5000)throw new Error('This file has more than 5,000 text revisions. Split it before opening.');
  revisions.push({kind:kind==='ins'?'insert':'delete',author:attr('author').slice(0,200),date:attr('date'),id:String(index)});
  return body.replace(/<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g,(_match:string,rattrs:string,run:string)=>{
   const style=`<w:rStyle w:val="KWRevision${index}"/>`;
   const content=run.replace(/<w:rStyle\b[^>]*\/>/g,'').replace(/<(\/?)w:delText\b/g,'<$1w:t');
   return `<w:r${rattrs}>${/<w:rPr\b/.test(content)?content.replace(/(<w:rPr\b[^>]*>)/,`$1${style}`):`<w:rPr>${style}</w:rPr>${content}`}</w:r>`;
  });
 });
 if(!revisions.length&&withBreaks===xml)return {data,revisions,styleMap:[] as string[]};
 const zip=await openDocumentArchive(data);zip.file('word/document.xml',revised);
 return {data:await zip.generateAsync({type:'arraybuffer'}),revisions,styleMap:revisions.map((_,i)=>`r.KWRevision${i} => span.kw-revision-${i}:fresh`)};
}
export function applyWordReview(html:string,revisions:WordRevision[]){
 return html.replace(/<span class="kw-revision-(\d+)">/g,(match,index)=>{
  const revision=revisions[Number(index)];return revision?`<span data-kw-revision="${encodeURIComponent(JSON.stringify(revision))}">`:match;
 });
}
