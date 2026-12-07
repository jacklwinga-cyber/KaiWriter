import {openDocumentArchive,parseDocumentXml} from './safeArchive';
export async function importOpenDocument(data: ArrayBuffer): Promise<string> {
 const zip=await openDocumentArchive(data);
 if(await zip.file('mimetype')?.async('string')!=='application/vnd.oasis.opendocument.text')throw new Error('This is not an OpenDocument text file.');
 const xml=await zip.file('content.xml')?.async('string');
 if(!xml)throw new Error('OpenDocument content is missing.');
 const doc=parseDocumentXml(xml); const output=document.createElement('div');
 const styles=new Map<string,string>();
 for(const style of Array.from(doc.getElementsByTagNameNS('*','style'))) {
  const props=style.getElementsByTagNameNS('*','text-properties')[0];let css='';
  if(props?.getAttribute('fo:font-weight')==='bold')css+='font-weight:bold;';
  if(props?.getAttribute('fo:font-style')==='italic')css+='font-style:italic;';
  if(props?.getAttribute('style:text-underline-style')==='solid')css+='text-decoration:underline;';
  styles.set(style.getAttribute('style:name')??'',css);
 }
 let nodes=0;
 const convert=async(source:Node,parent:HTMLElement,depth=0):Promise<void>=>{
  if(++nodes>100000||depth>80)throw new Error('OpenDocument structure is too complex.');
  if(source.nodeType===Node.TEXT_NODE){parent.append(document.createTextNode(source.textContent??''));return;}
  if(source.nodeType!==Node.ELEMENT_NODE)return;
  const el=source as Element;const name=el.tagName;
  if(name==='draw:image') {
   const path=el.getAttribute('xlink:href')??'';
   if(!/^Pictures\/[^.][^\\]*\.(png|jpe?g|gif|webp)$/i.test(path)||path.includes('..')){parent.append('[Unsupported image omitted]');return;}
   const image=zip.file(path);if(!image)return;
   const img=document.createElement('img');const ext=path.split('.').pop()!.toLowerCase();img.src=`data:image/${ext==='jpg'?'jpeg':ext};base64,${await image.async('base64')}`;img.alt='Imported image';parent.append(img);return;
  }
  if(['office:annotation','text:tracked-changes','text:note','office:scripts'].includes(name))return;
  if(name==='text:s'){parent.append(' '.repeat(Math.min(1000,Math.max(1,Number(el.getAttribute('text:c'))||1))));return;}
  if(name==='text:tab'){parent.append('\t');return;}
  const tags:Record<string,string>={'text:p':'p','text:span':'span','text:list':'ul','text:list-item':'li','text:line-break':'br','table:table':'table','table:table-row':'tr','table:table-cell':'td','text:a':'a','text:h':'h2'};
  let target=parent;
  if(tags[name]) {
   const tag=name==='text:h'?`h${Math.min(6,Math.max(1,Number(el.getAttribute('text:outline-level'))||2))}`:tags[name];
   target=document.createElement(tag);parent.append(target);
   const css=styles.get(el.getAttribute('text:style-name')??'');if(css)target.setAttribute('style',css);
   if(name==='text:a'){const href=el.getAttribute('xlink:href')??'';if(/^(https?:|mailto:|tel:|#)/i.test(href))target.setAttribute('href',href);}
   if(name==='table:table-cell'){const span=Number(el.getAttribute('table:number-columns-spanned'));if(span>1&&span<=100)target.setAttribute('colspan',String(span));}
  }
  for(const child of Array.from(el.childNodes))await convert(child,target,depth+1);
 };
 const body=doc.getElementsByTagNameNS('*','text')[0];if(!body)throw new Error('OpenDocument text body is missing.');
 for(const child of Array.from(body.childNodes))await convert(child,output);
 return output.innerHTML;
}
