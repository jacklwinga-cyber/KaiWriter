import {wordFidelityNotes,remainingConverterMessages} from './wordFidelityReport';
import {restoreWordImageLayout} from './wordImageLayout';
import {revisionState,parseRevision} from './revisionState';
import { validateDocumentContent,validateDocumentBranding } from './validateDocument';
import { createEditor, $getRoot,TextNode,$isTextNode,$setState,$isParagraphNode,$createParagraphNode,$isElementNode,$isDecoratorNode,type LexicalNode } from 'lexical';
import { $dfs } from '@lexical/utils';
import { $isHeadingNode, $isQuoteNode } from '@lexical/rich-text';
import { headingAnchorState } from '../components/editor/links/linkUtils';
import { blockStyleState, documentStylesState } from '../components/editor/styles/styleState';
import type { SavedStyles } from './documentStyles';
import { finishDocx, markDocxHtml, prepareDocx, type ImportedComment } from './docxFidelity';
import { applyCommentMarkers } from './docxCommentImport';
import { applyDrawingMarkers } from './docxDrawingImport';
export { freshCommentIds } from './docxFidelity';
const IMG_SPACER='\uFEFF';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { ListNode, ListItemNode } from '@lexical/list';
import { TableNode, TableRowNode, TableCellNode } from '@lexical/table';
import { LinkNode, AutoLinkNode } from '@lexical/link';
import { $generateNodesFromDOM } from '@lexical/html';
import { HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import {sanitizedDocumentDom,sanitizeDocumentHtml} from './sanitizeDocumentHtml';
import {parseDocumentXml} from './safeArchive';
import { PageBreakNode } from '../components/editor/nodes/PageBreakNode';
import { SectionBreakNode } from '../components/editor/nodes/SectionBreakNode';
import { ImageNode } from '../components/editor/nodes/ImageNode';
import { DEFAULT_PAGE_LAYOUT, PAGE_BORDER_WIDTHS, normalizePageLayout,type PageLayout } from './pageLayout';
import { lexicalBuilder as b } from './lexicalBuilder';
export const IMPORT_NODES=[HeadingNode,QuoteNode,ListNode,ListItemNode,TableNode,TableRowNode,TableCellNode,LinkNode,AutoLinkNode,ImageNode,PageBreakNode,SectionBreakNode,BookmarkNode,NoteNode,CaptionNumberNode,CrossRefNode,TocNode,TrackedInsertNode,TrackedDeleteNode,TrackedFormatNode,ParagraphMarkNode,MarkNode,HorizontalRuleNode];
import {MarkNode} from '@lexical/mark';
import {ParagraphMarkNode,TrackedDeleteNode,TrackedFormatNode,TrackedInsertNode} from '../components/editor/nodes/TrackedChangeNodes';
import { BookmarkNode, CaptionNumberNode, CrossRefNode, NoteNode, TocNode } from '../components/editor/references/ReferenceNodes';
export {sanitizeDocumentHtml};
function typographicSpan(element:HTMLElement){
 const base=TextNode.importDOM()?.span?.(element);if(!base)return null;
 return {priority:1 as const,conversion:(dom:HTMLElement)=>{
  const output=base.conversion(dom);if(!output)return output;
  const size=dom.style.fontSize;const match=size.match(/^(\d+(?:\.\d+)?)(px|pt)$/);if(match)dom.style.fontSize=`${Math.max(4,Math.min(match[2]==='pt'?240:320,Number(match[1])))}${match[2]}`;else dom.style.removeProperty('font-size');
  const typography=['font-family','font-size','color','background-color'].map(key=>dom.style.getPropertyValue(key)?`${key}: ${dom.style.getPropertyValue(key)}`:'').filter(Boolean).join('; ');
  return {...output,forChild:(node:import('lexical').LexicalNode,parent:import('lexical').LexicalNode|null|undefined)=>{
   const child=output.forChild?output.forChild(node,parent):node;
   if($isTextNode(child)&&dom.dataset.kwRevision){try{$setState(child,revisionState,parseRevision(JSON.parse(decodeURIComponent(dom.dataset.kwRevision))));}catch{/* Invalid review metadata is ignored. */}}
   if($isTextNode(child)&&typography)child.setStyle([typography,child.getStyle()].filter(Boolean).join('; '));return child;
  }};
 }};
}
/** Loose text and inline elements at the top level (decorators such as page breaks may stay at the root) (for example the note left by a picture from another website that was outside any paragraph) go into a paragraph: the document root holds only blocks. */
function $blocksOnly(nodes:LexicalNode[]):LexicalNode[]{
 const out:LexicalNode[]=[];let para:ReturnType<typeof $createParagraphNode>|null=null;
 for(const n of nodes){if(($isElementNode(n)&&!n.isInline())||$isDecoratorNode(n)){para=null;out.push(n);continue;}if(!para){para=$createParagraphNode();out.push(para);}para.append(n);}
 return out;
}
export function htmlToEditorState(html:string,savedStyles:SavedStyles|null=null):string {
 const editor=createEditor({namespace:'KaiWriterImport',nodes:IMPORT_NODES,html:{import:{span:typographicSpan}},onError:error=>{throw error;}});
 editor.update(()=>{
  // Bookmark ids move to a data attribute first: the sanitizer drops ids that clash with browser names ("target", "name"…).
  const dom=sanitizedDocumentDom(html.replace(/<a id="([A-Za-z][\w-]{0,39})">/g,'<a data-kw-anchor="$1">'));
  // KaiWriter's HTML export lists note text after the body; the notes themselves come back from their marks.
  if(dom.querySelector('sup[data-note]'))for(const s of Array.from(dom.querySelectorAll('section[data-notes]')))s.remove();
  if(dom.body.querySelectorAll('*').length>50000)throw new Error('This document contains too many elements. Split it into smaller files.');
  // Word bookmarks (<a id> with no address) in headings become heading anchors, so links to them keep working.
  const headingAnchors:Array<{text:string;anchor:string}>=[];
  for(const a of Array.from(dom.querySelectorAll('a[data-kw-anchor]:not([href]),a[id]:not([href]),a[name]:not([href])'))){
   const id=(a.getAttribute('data-kw-anchor')||a.getAttribute('id')||a.getAttribute('name')||'').trim();const heading=a.closest('h1,h2,h3,h4,h5,h6');
   if(heading&&/^[A-Za-z][\w-]{0,39}$/.test(id))headingAnchors.push({text:(heading.textContent??'').trim(),anchor:id});
   a.replaceWith(...Array.from(a.childNodes));
  }
  // Word paragraph styles ("kwstyle-<id>" classes), in document order.
  const blockStyles:Array<{text:string;style:string}>=[];
  for(const el of Array.from(dom.querySelectorAll('[class*="kwstyle-"]'))){const style=/(?:^|\s)kwstyle-([A-Za-z][A-Za-z0-9_-]{0,63})(?:\s|$)/.exec(el.className)?.[1];if(style)blockStyles.push({text:(el.textContent??'').trim(),style});}
  // The importer drops a space next to a picture; a zero-width placeholder each side keeps it, then goes.
  for(const img of Array.from(dom.querySelectorAll('img'))){img.before(IMG_SPACER);img.after(IMG_SPACER);}
  for(const marker of Array.from(dom.querySelectorAll('.kw-word-pagebreak'))){
   const block=marker.closest('p,h1,h2,h3,h4,h5,h6');const page=dom.createElement('div');page.setAttribute('data-page-break','true');
   if(block){const range=dom.createRange();range.setStartAfter(marker);range.setEnd(block,block.childNodes.length);const tail=block.cloneNode(false) as HTMLElement;tail.append(range.extractContents());marker.remove();block.after(page,tail);}else marker.replaceWith(page);
  }
  const nodes=$blocksOnly($generateNodesFromDOM(editor,dom));$getRoot().clear();$getRoot().select();$getRoot().append(...nodes);
  for(const {node} of $dfs()){if(!$isTextNode(node)||!node.getTextContent().includes(IMG_SPACER))continue;const text=node.getTextContent().split(IMG_SPACER).join('');if(text)node.setTextContent(text);else node.remove();}
  const used=new Set<string>();
  for(const {node} of $dfs()){if(!$isHeadingNode(node))continue;const text=node.getTextContent().trim();const match=headingAnchors.find(h=>h.text===text&&!used.has(h.anchor));if(match){used.add(match.anchor);$setState(node,headingAnchorState,match.anchor);}}
  let next=0;
  for(const {node} of $dfs()){
   if(next>=blockStyles.length)break;
   if(!$isParagraphNode(node)&&!$isHeadingNode(node)&&!$isQuoteNode(node))continue;
   const text=node.getTextContent().trim();const at=blockStyles.findIndex((b,i)=>i>=next&&b.text===text);if(at<0)continue;
   $setState(node,blockStyleState,blockStyles[at].style);next=at+1;
  }
  if(savedStyles)$setState($getRoot(),documentStylesState,savedStyles);
 },{discrete:true});
 return JSON.stringify(editor.getEditorState().toJSON());
}
export async function readDocumentText(file:File):Promise<string> {
 if(typeof file.arrayBuffer!=='function')return file.text();
 const bytes=new Uint8Array(await file.arrayBuffer());
 const encoding=bytes[0]===0xff&&bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe&&bytes[1]===0xff?'utf-16be':'utf-8';
 try{return new TextDecoder(encoding,{fatal:true}).decode(bytes);}catch{throw new Error('This text file uses an unsupported or damaged encoding. Save it as UTF-8 or UTF-16 and try again.');}
}
export interface ImportedDocument {branding?:import('./branding').DocumentBranding;content:string;name:string;warnings:string[];pageLayout:PageLayout;
 /** Word files: comment threads (their text is marked in `content`); saved once the document has an id. */
 comments?:ImportedComment[];}
async function importDocumentFileUncached(file:File,signal?:AbortSignal,onProgress?:(message:string)=>void):Promise<ImportedDocument> {
 if(file.size>25*1024*1024) throw new Error('Choose a document smaller than 25 MB.');
 const {TEXT_EXTENSIONS,WORD_PACKAGE_EXTENSIONS,extraFormatHtml}=await import('./extraFormats');
 const rawExt=file.name.split('.').pop()?.toLowerCase()??'';const warnings:string[]=[];
 // Word templates and macro-enabled files are .docx packages; macros are never run or kept.
 const ext=WORD_PACKAGE_EXTENSIONS.includes(rawExt)?'docx':rawExt;
 if(WORD_PACKAGE_EXTENSIONS.includes(rawExt))warnings.push(rawExt.startsWith('dot')?'Opened the template as a new document.':'Macros in this file were not opened or kept.');
 if(ext==='kaiwriter'){
  const data=JSON.parse(await file.text());
  if(data.format!=='kaiwriter-document'||data.version!==1||typeof data.content!=='string'||typeof data.name!=='string')throw new Error('Not a valid KaiWriter document.');
  validateDocumentContent(data.content);
  const pageLayout=normalizePageLayout(data.pageLayout);
  const branding=data.branding;validateDocumentBranding(branding);
  if(branding&&(typeof branding!=='object'||['companyName','headerText','primaryColor','logoDataUrl'].some(key=>branding[key]!==undefined&&typeof branding[key]!=='string')))throw new Error('Invalid document branding.');
  if(branding?.logoDataUrl&&!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(branding.logoDataUrl))throw new Error('The document logo must be an embedded image.');
  return {name:data.name,content:data.content,pageLayout,branding,warnings:['Opened a copy of your KaiWriter document. The original file is unchanged.']};
 }

 if(ext==='json'&&file.size<500_000){
  // A KaiInvoice quotation (KaiQuote) becomes a proposal; its figures are copied exactly.
  // Any other JSON file opens as text, as before.
  const text=await file.text();const {looksLikeQuote,proposalFromQuote}=await import('./proposalFromQuote');
  if(looksLikeQuote(text)){const p=proposalFromQuote(text);validateDocumentContent(p.content);return {name:p.name,content:p.content,pageLayout:{...DEFAULT_PAGE_LAYOUT},warnings:p.warnings};}
 }
 let content:string;let pageLayout={...DEFAULT_PAGE_LAYOUT};let comments:ImportedComment[]|undefined;
 if(ext==='docx') {
  const arrayBuffer=await file.arrayBuffer();
  if(new TextDecoder().decode(arrayBuffer.slice(0,5))==='%PDF-')throw new Error('This is a PDF file with a Word filename. Renaming a PDF to .docx does not convert it. Export a genuine DOCX file from the original application.');
  onProgress?.('Reading Word styles, notes and comments…');
  const prepared=await prepareDocx(arrayBuffer);
  if(signal?.aborted)throw new Error('Opening cancelled.');
  const {convertWordFile}=await import('./convertWordFile');
  const result=await convertWordFile(prepared.bytes===arrayBuffer?arrayBuffer:prepared.bytes,signal,onProgress,prepared.styleMap);
  const xml=result.xml;
  const doc=parseDocumentXml(xml);
  onProgress?.('Preparing the editable document…');
  // Give progress and Cancel a chance to paint before building the editor tree.
  await new Promise<void>(resolve=>setTimeout(resolve,0));
  if(signal?.aborted)throw new Error('Opening cancelled.');
  const finished=finishDocx(htmlToEditorState(markDocxHtml(restoreWordImageLayout(result.value,xml)),prepared.savedStyles),prepared);
  content=finished.content;if(finished.comments.length)comments=finished.comments;
  // Word text boxes, shapes and charts became drawings: draw them now (the editor draws any left).
  try{const {drawImportedDrawings}=await import('./docxDrawingImport');const {drawingPng}=await import('./rasterize');content=await drawImportedDrawings(content,drawingPng);}catch{/* placeholders stay until the editor draws them */}
  warnings.push('Imported text, headings, lists, links, images and tables. Review page breaks, fonts and complex layouts before sending.');
  const archive=await wordArchiveParts(arrayBuffer);
  // KWRevisionN are KaiWriter's own temporary marks for tracked changes (wordReview.ts), not styles from the file.
  const converterMessages=result.messages.map(m=>m.message).filter(m=>!/\bKWRevision\d+\b/.test(m));
  warnings.push(...wordFidelityNotes(archive.names,prepared.sourceXml??xml,converterMessages),...remainingConverterMessages(converterMessages));
  if(comments?.length)warnings.push(`Imported ${comments.length} comment${comments.length===1?'':'s'} from Word.`);
  if(/<w:fldChar\b/.test(xml)) warnings.push('This file contains Word fields. Tables of contents, notes and cross-references are kept; other fields are kept as their last shown text. Keep the original Word file.');
  if(/<w:(ins|del)\b/.test(xml))warnings.push('Text revisions are preserved. Use Review → Word changes to accept or reject them. Structural revisions such as deleted rows require checking against the original.');
  const size=doc.getElementsByTagName('w:pgSz')[0];const margin=doc.getElementsByTagName('w:pgMar')[0];
  const width=Number(size?.getAttribute('w:w'));const height=Number(size?.getAttribute('w:h'));
  if(width&&height){pageLayout=wordPageLayout(width,height,margin);const lines=doc.getElementsByTagName('w:lnNumType')[0];if(lines)pageLayout.lineNumbers=lines.getAttribute('w:restart')==='continuous'?'continuous':'page';}
  Object.assign(pageLayout,wordPageBackground(xml,archive.headers));
  // The first section's header, footer, numbering and columns are the document's.
  const first=prepared.sections[0]?.settings;
  if(first){if(first.headerText)pageLayout.headerText=first.headerText;if(first.footerText)pageLayout.footerText=first.footerText;if(first.pageNumberStart!==undefined)pageLayout.pageNumberStart=first.pageNumberStart;if(first.columns&&first.columns>1)pageLayout.columns=first.columns;if(first.differentFirstPage){pageLayout.differentFirstPage=true;pageLayout.firstHeaderText=first.firstHeaderText??'';pageLayout.firstFooterText=first.firstFooterText??'';}if(first.pageNumberFormat)pageLayout.pageNumberFormat=first.pageNumberFormat;if(prepared.evenAndOdd){pageLayout.differentOddEven=true;pageLayout.evenHeaderText=first.evenHeaderText??'';pageLayout.evenFooterText=first.evenFooterText??'';}}
  if(prepared.breaks.length)warnings.push(`Imported ${prepared.breaks.length+1} sections. Their headers, footers and page numbers show in Print Layout; orientation and columns per section are kept for Word export.`);
 } else if(ext==='odt') {
  const {importOpenDocument}=await import('./openDocument');
  content=htmlToEditorState(await importOpenDocument(await file.arrayBuffer()));
  warnings.push('Imported OpenDocument text, headings, lists, tables and embedded images. Review styles, page layout, comments and fields against your original.');
 } else if(ext==='doc') {
  const {wordBinaryToHtml}=await import('./wordBinary');
  const {html,warnings:docWarnings,pageLayout:docLayout,comments:docComments,sections:docSections}=await wordBinaryToHtml(new Uint8Array(await file.arrayBuffer()));
  content=htmlToEditorState(html);
  if(docSections?.length&&content.includes('KW-SECT:')){const {applySectionMarkers,sectionBreaks}=await import('./docxSectionImport');content=applySectionMarkers(content,sectionBreaks(docSections));}
  if(docComments?.length){const r=applyCommentMarkers(content,docComments);content=r.content;comments=r.comments;warnings.push(`Imported ${comments.length} comment${comments.length===1?'':'s'} from Word.`);}
  if(content.includes('KWD|')){content=applyDrawingMarkers(content);try{const {drawImportedDrawings}=await import('./docxDrawingImport');const {drawingPng}=await import('./rasterize');content=await drawImportedDrawings(content,drawingPng);}catch{/* placeholders stay until the editor draws them */}}
  if(docLayout)pageLayout={...pageLayout,...docLayout};
  warnings.push(...docWarnings);
 } else if(ext==='rtf') {
  const {rtfToHtml}=await import('./rtfDocument');
  // RTF is 7-bit text; read it byte for byte so \'hh escapes and any stray 8-bit bytes survive.
  const bytes=new Uint8Array(await file.arrayBuffer());let raw='';for(let k=0;k<bytes.length;k+=0x8000)raw+=String.fromCharCode(...bytes.subarray(k,k+0x8000));
  const {html,unsupportedPictures}=rtfToHtml(raw);
  content=htmlToEditorState(html);
  warnings.push('Imported Rich Text paragraphs, headings, formatting, lists, tables, links, footnotes and PNG or JPEG pictures. Fonts, colours, page layout and comments are not imported.');
  if(unsupportedPictures)warnings.push(`${unsupportedPictures} picture${unsupportedPictures===1?' is':'s are'} in a format KaiWriter cannot read (such as EMF or WMF) and ${unsupportedPictures===1?'was':'were'} left out.`);
 } else if(ext==='txt'||TEXT_EXTENSIONS.includes(ext)) content=b.buildEditorState(...(await readDocumentText(file)).split(/\r\n?|\n/).map(t=>b.paragraph(b.text(t))));
 else if(ext==='md'||ext==='markdown') {
  const {markdownToEditorState}=await import('./markdownDocument');
  content=markdownToEditorState(await readDocumentText(file));
 } else if(ext==='html'||ext==='htm') {content=htmlToEditorState(await readDocumentText(file));warnings.push('External images and unsafe HTML were removed.');}
 else {
  const extra=await extraFormatHtml(file);
  if(!extra)throw new Error(`KaiWriter cannot open .${ext||'(no extension)'} files as documents. It opens Word (DOCX, DOC, DOTX, DOCM), ODT, RTF, text, Markdown, HTML, PDF, emails (EML, MSG), presentations (PPTX, ODP), spreadsheets, ebooks and pictures.`);
  if(signal?.aborted)throw new Error('Opening cancelled.');
  content=htmlToEditorState(extra.html);warnings.push(extra.warning);
 }
 validateDocumentContent(content);
 return {content,name:file.name.replace(/\.[^.]+$/,''),warnings,pageLayout,...(comments?.length?{comments}:{})};
}

/** Cache only completed, validated conversions; never trust filename or modification time alone. */
export async function importDocumentFile(file:File,signal?:AbortSignal,onProgress?:(message:string)=>void):Promise<ImportedDocument>{
 if(signal?.aborted)throw new Error('Opening cancelled.');
 if(file.size>25*1024*1024)throw new Error('Choose a document smaller than 25 MB.');
 if(!/\.(docx|dotx|docm|dotm|doc|odt|rtf)$/i.test(file.name)||!crypto.subtle)return importDocumentFileUncached(file,signal,onProgress);
 const {importCacheKey,cachedImport,cacheImport}=await import('./importCache');
 onProgress?.('Reading and identifying this document…');const bytes=await file.arrayBuffer();const key=await importCacheKey(bytes,file.name);const cached=await cachedImport(key);
 if(signal?.aborted)throw new Error('Opening cancelled.');
 if(cached){try{validateDocumentContent(cached.content);validateDocumentBranding(cached.branding);if(typeof cached.name!=='string'||!Array.isArray(cached.warnings))throw new Error('Invalid cached conversion.');onProgress?.('Opening the previously checked local conversion…');return {...cached,pageLayout:normalizePageLayout(cached.pageLayout)};}catch{/* Rebuild an invalid cache entry from the original. */}}
 const source={name:file.name,size:file.size,arrayBuffer:async()=>bytes,text:async()=>new TextDecoder().decode(bytes)} as File;
 const result=await importDocumentFileUncached(source,signal,onProgress);if(signal?.aborted)throw new Error('Opening cancelled.');void cacheImport(key,result);return result;
}

/** The header parts of a .docx, where Word keeps its watermark. Unreadable packages give none. */
async function wordArchiveParts(data:ArrayBuffer):Promise<{headers:string[];names:string[]}> {
 try{const JSZip=(await import('jszip')).default;const zip=await JSZip.loadAsync(data);const all=Object.keys(zip.files);const names=all.filter(n=>/^word\/header\d+\.xml$/.test(n)).slice(0,12);return {headers:await Promise.all(names.map(n=>zip.file(n)!.async('string'))),names:all};}catch{return {headers:[],names:[]};}
}
const WORD_BORDER_STYLES:Record<string,'single'|'double'|'dashed'|'dotted'>={single:'single',thick:'single',double:'double',dashed:'dashed',dashSmallGap:'dashed',dotted:'dotted',dotDash:'dashed'};
/** Page colour, page border and a text watermark from Word's document and header XML. */
export function wordPageBackground(documentXml:string,headerXml:string[]=[]):Partial<PageLayout> {
 const out:Partial<PageLayout>={};
 const bg=documentXml.match(/<w:background\b[^>]*\bw:color="([0-9A-Fa-f]{6})"/);
 if(bg&&bg[1].toUpperCase()!=='FFFFFF')out.pageColor='#'+bg[1].toLowerCase();
 const borders=documentXml.match(/<w:pgBorders\b[\s\S]*?<\/w:pgBorders>/)?.[0];
 const side=borders?.match(/<w:(?:top|left)\b[^>]*>/)?.[0];
 if(side){
  const style=side.match(/w:val="([^"]+)"/)?.[1]??'';
  if(style&&style!=='none'&&style!=='nil'){
   out.pageBorder=true;out.pageBorderStyle=WORD_BORDER_STYLES[style]??'single';
   const size=Number(side.match(/w:sz="(\d+)"/)?.[1]);
   if(size){const pt=size/8;out.pageBorderWidth=PAGE_BORDER_WIDTHS.reduce((a,b)=>Math.abs(b-pt)<Math.abs(a-pt)?b:a);}
   const color=side.match(/w:color="([0-9A-Fa-f]{6})"/)?.[1];
   out.pageBorderColor=color?'#'+color.toLowerCase():'#000000';
  }
 }
 for(const xml of headerXml){
  const shape=xml.match(/<v:shape\b[^>]*id="PowerPlusWaterMarkObject[^"]*"[^>]*>[\s\S]*?<\/v:shape>/)?.[0];
  const text=shape?.match(/<v:textpath\b[^>]*\bstring="([^"]*)"/)?.[1];
  if(!shape||!text)continue;
  out.watermark=text.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').slice(0,80);
  out.watermarkLayout=/rotation:\s*(315|-45)/.test(shape)?'diagonal':'horizontal';
  const fill=shape.match(/fillcolor="#?([0-9A-Fa-f]{6})"/)?.[1];
  if(fill)out.watermarkColor='#'+fill.toLowerCase();
  break;
 }
 return out;
}

/** A Word page (w:pgSz, w:pgMar in twips) as KaiWriter's page layout: nearest paper size, a margin preset when it matches, else custom margins. */
import { wordPageLayout } from './pageLayout';
export { wordPageLayout };
