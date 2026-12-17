/**
 * Turns files that are not word-processing documents — emails, presentations, spreadsheets,
 * ebooks and plain-text formats — into HTML that the document importer understands. Everything
 * runs on this device; the HTML is sanitized by the importer before it becomes a document.
 */
import {openDocumentArchive,parseDocumentXml} from './safeArchive';

import {TEXT_EXTENSIONS,WORD_PACKAGE_EXTENSIONS,PRESENTATION_EXTENSIONS,EMAIL_EXTENSIONS,EBOOK_EXTENSIONS,WORKBOOK_DOCUMENT_EXTENSIONS} from './fileFormats';
export {TEXT_EXTENSIONS,WORD_PACKAGE_EXTENSIONS,PRESENTATION_EXTENSIONS,EMAIL_EXTENSIONS,EBOOK_EXTENSIONS,WORKBOOK_DOCUMENT_EXTENSIONS};

const escape=(text:string)=>text.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]!);
const extension=(name:string)=>name.split('.').pop()?.toLowerCase()??'';
const MAX_HTML=20*1024*1024;

/** One heading per slide, then each text paragraph; speaker notes are not included. */
export async function presentationToHtml(file:File):Promise<string>{
 const ext=extension(file.name);
 const zip=await openDocumentArchive(await file.arrayBuffer());
 const slides:{title:string;paragraphs:string[]}[]=[];
 if(ext==='odp'){
  const content=zip.file('content.xml');if(!content)throw new Error('This presentation is damaged: content.xml is missing.');
  const doc=parseDocumentXml(await content.async('string'));
  for(const page of Array.from(doc.getElementsByTagName('draw:page'))){
   const paragraphs=Array.from(page.getElementsByTagName('text:p')).filter(p=>!hasAncestor(p,'presentation:notes')).map(p=>p.textContent?.trim()??'').filter(Boolean);
   slides.push({title:page.getAttribute('draw:name')??'',paragraphs});
  }
 }else{
  const names=Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>Number(/(\d+)\.xml$/.exec(a)![1])-Number(/(\d+)\.xml$/.exec(b)![1]));
  if(!names.length)throw new Error('This presentation has no slides KaiWriter can read.');
  for(const name of names){
   const doc=parseDocumentXml(await zip.file(name)!.async('string'));
   const paragraphs:string[]=[];let title='';
   for(const shape of Array.from(doc.getElementsByTagName('p:sp'))){
    const placeholder=shape.getElementsByTagName('p:ph')[0]?.getAttribute('type')??'';
    const lines=Array.from(shape.getElementsByTagName('a:p')).map(p=>Array.from(p.getElementsByTagName('a:t')).map(t=>t.textContent??'').join('').trim()).filter(Boolean);
    if(!title&&(placeholder==='title'||placeholder==='ctrTitle')&&lines.length){title=lines.join(' ');continue;}
    paragraphs.push(...lines);
   }
   // Text in tables on the slide.
   for(const cell of Array.from(doc.getElementsByTagName('a:tc'))){const text=Array.from(cell.getElementsByTagName('a:t')).map(t=>t.textContent??'').join(' ').trim();if(text)paragraphs.push(text);}
   slides.push({title,paragraphs});
  }
 }
 if(slides.length>2000)throw new Error('This presentation has too many slides.');
 const html=slides.map((slide,i)=>`<h2>${escape(slide.title?`Slide ${i+1}: ${slide.title}`:`Slide ${i+1}`)}</h2>${slide.paragraphs.map(p=>`<p>${escape(p)}</p>`).join('')||'<p><em>(No text on this slide)</em></p>'}`).join('');
 if(html.length>MAX_HTML)throw new Error('The presentation text exceeds the reading limit.');
 return html;
}
function hasAncestor(node:Element,tag:string):boolean{for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName===tag)return true;return false;}

/** Header block (subject, from, to, date), the message body and a list of attachment names. */
export async function emailToHtml(file:File):Promise<string>{
 const {parseEmailFile,emailAddress,attachmentName}=await import('./emailFile');
 const {safeEmailHtml}=await import('./emailHtml');
 const email=await parseEmailFile(await file.arrayBuffer());
 const rows:[string,string][]=[['From',emailAddress(email.from)],['To',(email.to??[]).map(emailAddress).join(', ')],['Cc',(email.cc??[]).map(emailAddress).join(', ')],['Date',email.date?new Date(email.date).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'']];
 const header=`<h1>${escape(email.subject||'(No subject)')}</h1><table><tbody>${rows.filter(([,v])=>v).map(([k,v])=>`<tr><td><strong>${k}</strong></td><td>${escape(v)}</td></tr>`).join('')}</tbody></table>`;
 const body=email.html?safeEmailHtml(email.html):(email.text??'').split(/\r?\n/).map(line=>`<p>${escape(line)}</p>`).join('');
 const files=email.attachments.filter(a=>a.disposition!=='inline').map((a,i)=>attachmentName(a.filename,i));
 const list=files.length?`<h2>Attachments</h2><ul>${files.map(n=>`<li>${escape(n)}</li>`).join('')}</ul>`:'';
 return `${header}<hr>${body}${list}`;
}

/** Each sheet as a heading and a table (the reader's limits apply: 2,000 rows per sheet). */
export async function workbookToHtml(file:File):Promise<string>{
 const {parseWorkbook}=await import('./workbookFile');
 const sheets=await parseWorkbook(await file.arrayBuffer(),file.name);
 const html=sheets.map(sheet=>`<h2>${escape(sheet.name)}</h2>${sheet.truncated?'<p><em>Only the first rows and columns are included.</em></p>':''}<table><tbody>${sheet.rows.map(row=>`<tr>${row.map(cell=>`<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('');
 if(html.length>MAX_HTML)throw new Error('The workbook exceeds the document size limit.');
 return html;
}

/** Ebook chapters in reading order, each starting with its title. */
export async function ebookToHtml(file:File):Promise<string>{
 const {readEbook}=await import('./readerFormats');
 const sections=await readEbook(file);
 return sections.map(s=>/^\s*<h[1-3]/i.test(s.html)?s.html:`<h2>${escape(s.title)}</h2>${s.html}`).join('');
}

/** The HTML for a non-document file, or null when the importer handles the format itself. */
export async function extraFormatHtml(file:File):Promise<{html:string;warning:string}|null>{
 const ext=extension(file.name);
 if(PRESENTATION_EXTENSIONS.includes(ext))return {html:await presentationToHtml(file),warning:'Imported the text of each slide. Pictures, layout, animations and speaker notes are not included.'};
 if(EMAIL_EXTENSIONS.includes(ext))return {html:await emailToHtml(file),warning:'Imported the email message. Attachments are listed by name; open them from the email reader.'};
 if(WORKBOOK_DOCUMENT_EXTENSIONS.includes(ext))return {html:await workbookToHtml(file),warning:'Imported each sheet as a table of values. Formulas, charts and formatting are not included.'};
 if(EBOOK_EXTENSIONS.includes(ext))return {html:await ebookToHtml(file),warning:'Imported the ebook text. Its styling and pictures are not included.'};
 return null;
}
