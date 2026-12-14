import type { LexicalEditor } from 'lexical';
import { $generateHtmlFromNodes } from '@lexical/html';
import DOMPurify from 'dompurify';
import { downloadBlob, exportFilename } from './exportPlainText';
import { listComments } from './commentStore';
const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export async function exportReviewCopy(editor:LexicalEditor,title:string,documentId:string) {
 let html='';editor.getEditorState().read(()=>{html=$generateHtmlFromNodes(editor);});
 const clean=DOMPurify.sanitize(html,{FORBID_TAGS:['script','iframe','object','embed','form','svg','math'],FORBID_ATTR:['srcset']});
 const dom=new DOMParser().parseFromString(clean,'text/html');
 for(const img of dom.querySelectorAll('img'))if(!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(img.getAttribute('src')??''))img.replaceWith(dom.createTextNode('[External image omitted]'));
 const comments=(await listComments(documentId)).filter(c=>!c.resolved);
 const document=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${escape(title)}</title><style>body{font:16px/1.6 Arial,sans-serif;max-width:800px;margin:40px auto;padding:24px;color:#222}img{max-width:100%;height:auto}table{width:100%;border-collapse:collapse}td,th{border:1px solid #bbb;padding:8px}aside{border-top:1px solid #ddd;margin-top:32px;padding-top:20px}@media print{body{margin:0}}</style></head><body><h1>${escape(title)}</h1>${dom.body.innerHTML}<aside><h2>Review notes</h2>${comments.length?comments.map(c=>`<p><strong>${escape(c.authorName)}:</strong> ${escape(c.body)}</p>`).join(''):'<p>No open comments.</p>'}<p>Static review copy from KaiWriter. Reply to the sender with feedback; changes are not synchronized.</p></aside></body></html>`;
 await downloadBlob(new Blob([document],{type:'text/html;charset=utf-8'}),exportFilename(title+' — review','html'));
}
