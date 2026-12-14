import {parseDocumentXml} from './safeArchive';
/** Mammoth retains image pixels but omits Word's display dimensions. Restore them
 * before Lexical imports the HTML so a saved signature never grows to pixel size. */
export function restoreWordImageLayout(html:string,xml:string):string {
 const source=parseDocumentXml(xml);
 const drawings=Array.from(source.getElementsByTagNameNS('*','drawing')).map(drawing=>{
  const extent=drawing.getElementsByTagNameNS('*','extent')[0];
  const description=drawing.getElementsByTagNameNS('*','docPr')[0];
  return {width:Number(extent?.getAttribute('cx'))/9525,height:Number(extent?.getAttribute('cy'))/9525,
   name:description?.getAttribute('name')??'',alt:description?.getAttribute('descr')??description?.getAttribute('title')??''};
 });
 const dom=new DOMParser().parseFromString(html,'text/html');
 const images=Array.from(dom.querySelectorAll('img'));
 // Do not apply positional guesses if the converter omitted an unsupported drawing.
 if(images.length!==drawings.length)return html;
 images.forEach((image,index)=>{
  const drawing=drawings[index];
  if(drawing.name==='Layout spacer'){image.remove();return;}
  if(Number.isFinite(drawing.width)&&Number.isFinite(drawing.height)&&drawing.width>0&&drawing.height>0){
   image.setAttribute('width',String(Math.max(1,Math.round(drawing.width))));
   image.setAttribute('height',String(Math.max(1,Math.round(drawing.height))));
  }
  if(drawing.alt)image.alt=drawing.alt;
 });
 return dom.body.innerHTML;
}
