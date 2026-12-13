/** Clean pasted or imported HTML: no scripts, external images, unsafe links or style tricks. */
import DOMPurify from 'dompurify';
export function sanitizedDocumentDom(html:string):Document {
 const clean=DOMPurify.sanitize(html,{FORBID_TAGS:['style','iframe','object','embed','form','input','svg','math','link','meta','base','video','audio','source'],FORBID_ATTR:['srcset']});
 const doc=new DOMParser().parseFromString(clean,'text/html');
 for(const styled of doc.querySelectorAll('[style]')) if(/url\s*\(|expression\s*\(|@import/i.test(styled.getAttribute('style')??''))styled.removeAttribute('style');
 for(const image of doc.querySelectorAll('img')) if(!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(image.getAttribute('src')??'')) image.replaceWith(doc.createTextNode('[External image omitted]'));
 for(const link of doc.querySelectorAll('a')) if(!/^(https?:|mailto:|tel:|#)/i.test(link.getAttribute('href')??'')) link.removeAttribute('href');
 return doc;
}
export function sanitizeDocumentHtml(html:string):string{return sanitizedDocumentDom(html).body.innerHTML;}
