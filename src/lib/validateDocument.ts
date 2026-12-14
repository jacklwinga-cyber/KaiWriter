const allowed=new Set(['root','paragraph','heading','quote','text','linebreak','tab','list','listitem','table','tablerow','tablecell','link','autolink','image','pagebreak','sectionbreak','bookmark','note','caption-number','cross-ref','toc','tracked-insert','tracked-delete','tracked-format','para-mark','mark','horizontalrule','equation']);
export function validateDocumentContent(content:string):void {
 if(content.length>15_000_000)throw new Error('This document is larger than the 15 MB editing limit.');
 const state=JSON.parse(content);if(state?.root?.type!=='root'||!Array.isArray(state.root.children))throw new Error('Invalid document structure in backup.');
 let count=0;
 const walk=(node:Record<string,unknown>,depth:number)=>{
  if(++count>100_000||depth>100||!node||!allowed.has(String(node.type)))throw new Error('Unsupported document structure in backup.');
  if(node.type==='heading'&&!/^h[1-6]$/.test(String(node.tag)))throw new Error('Invalid heading level.');
  if((node.type==='link'||node.type==='autolink')&&(typeof node.url!=='string'||! /^(https?:|mailto:|tel:|#)/i.test(node.url)))throw new Error('Document contains an unsafe link.');
  if(node.style!==undefined&&(typeof node.style!=='string'||/url\s*\(|expression\s*\(|@import|[<>]/i.test(node.style)))throw new Error('Document contains unsafe styling.');
  if(node.type==='tracked-format'&&node.oldStyle!==undefined&&(typeof node.oldStyle!=='string'||/url\s*\(|expression\s*\(|@import|[<>]/i.test(node.oldStyle)))throw new Error('Document contains unsafe styling.');
  if(node.type==='equation'&&(typeof node.latex!=='string'||node.latex.length>4000||(node.display!==undefined&&typeof node.display!=='boolean')))throw new Error('Invalid equation.');
  if(node.type==='mark'&&(!Array.isArray(node.ids)||node.ids.some(id=>typeof id!=='string')))throw new Error('Invalid comment anchor.');
  if(node.type==='text'&&typeof node.text!=='string')throw new Error('Invalid document text.');
  if(node.type==='image'&&(typeof node.src!=='string'||!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(node.src)))throw new Error('Backup contains an external or unsupported image. Embed it in the original document before backing up.');
  if(node.children!==undefined){if(!Array.isArray(node.children))throw new Error('Invalid document children.');for(const child of node.children)walk(child,depth+1);}
 };
 walk(state.root,0);
}

export function validateDocumentBranding(value:unknown):void {
 if(value===undefined||value===null)return;
 if(typeof value!=='object'||Array.isArray(value))throw new Error('Invalid document branding.');
 const branding=value as Record<string,unknown>;
 for(const key of ['companyName','headerText','primaryColor','logoDataUrl'])if(branding[key]!==undefined&&typeof branding[key]!=='string')throw new Error('Invalid document branding.');
 if(branding.primaryColor&&!/^#[0-9a-f]{6}$/i.test(String(branding.primaryColor)))throw new Error('Invalid brand color.');
 if(branding.logoDataUrl&&!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(String(branding.logoDataUrl)))throw new Error('The document logo must be an embedded image.');
}
