import {boundaryDesign,boundaryThickness} from './pageBoundary';
import type {LexicalEditor,EditorState} from 'lexical';
import type {PageLayout} from './pageLayout';
import {DEFAULT_PAGE_LAYOUT,pageDimensions} from './pageLayout';
import {addHeadingBookmarks,addScriptFontIfNeeded,addUnicodeFontIfNeeded,collectTextLayer,drawTextLayerPage,type TextLayer} from './pdfTextLayer';
import {fillFields,formatPageNumber,pageHeaderFooter,splitParts,todayText} from './headerFooter';
import {normalizeSectionSettings,normalizeSectionStart,pageNumbers,sectionLayouts,type SectionBreakInfo} from './sections';
import {DEFAULT_BRAND_COLOR,brandNameToShow,hasBranding,type DocumentBranding} from './branding';
/** Render a separate, inert document, leaving the live editor and its selection untouched. */
export async function htmlToPdfBlob(html:string,title:string,layout:PageLayout=DEFAULT_PAGE_LAYOUT,signal?:AbortSignal):Promise<Blob>{
 const [{default:html2canvas},{jsPDF}]=await Promise.all([import('html2canvas'),import('jspdf')]);
 const {width,height,margins}=pageDimensions(layout);const pageWidth=width/15,pageHeight=height/15,padding=`${margins.top/15}px ${margins.right/15}px ${margins.bottom/15}px ${margins.left/15}px`;
 const frame=document.createElement('div');frame.dataset.conversionStage='true';frame.setAttribute('aria-hidden','true');frame.style.cssText=`position:fixed;left:-20000px;top:0;width:${pageWidth}px;background:white;color:#000;pointer-events:none;z-index:-1`;
 const shadow=frame.attachShadow({mode:'open'});const style=document.createElement('style');style.textContent=`*{box-sizing:border-box}article{font:16px Inter,Arial,sans-serif;line-height:1.5;width:${pageWidth}px;min-height:${pageHeight}px;padding:${padding};background:white;color:#000;overflow-wrap:anywhere}p{margin:0 0 12px}h1{font-size:32px}h2{font-size:24px}h3{font-size:20px}h1,h2,h3{line-height:1.3}img{max-width:100%;vertical-align:middle}table{border-collapse:collapse;width:100%}td,th{border:1px solid #64748b;padding:0 7px;vertical-align:top}td>p,th>p{margin:0}blockquote{border-left:3px solid #94a3b8;margin-left:0;padding-left:14px}`;
 const article=document.createElement('article');article.innerHTML=html;shadow.append(style,article);document.body.append(frame);
 try{
  await document.fonts.ready;await Promise.all(Array.from(article.querySelectorAll('img')).map(image=>image.decode()));
  if(signal?.aborted)throw new Error('Conversion cancelled.');
  const totalHeight=Math.max(pageHeight,article.scrollHeight);const scale=Math.min(1.5,Math.sqrt(60_000_000/(pageWidth*totalHeight)));
  if(scale<.5)throw new Error('This document is too long to convert in one operation. Convert it in smaller sections.');
  // html2canvas does not clone shadow roots consistently; render its inert article in a plain wrapper.
  const wrapper=document.createElement('div');wrapper.style.cssText=frame.style.cssText;const scopedStyle=style.cloneNode(true) as HTMLStyleElement;const clone=article.cloneNode(true) as HTMLElement;
  // Isolate rules under a unique class to avoid changing the application while rendering.
  const className='kw-pdf-render';wrapper.className=className;
  scopedStyle.textContent=style.textContent!.replace(/(^|\})([^{}]+)\{/g,(_all,prefix,selectors)=>`${prefix}${selectors.split(',').map((selector:string)=>`.${className} ${selector.trim()}`).join(',')}{`);
  wrapper.append(scopedStyle,clone);document.body.append(wrapper);
  if(clone.querySelector('[data-latex]')){const {renderEquationsIn}=await import('../components/editor/equations/katexLoader');await renderEquationsIn(clone);}
  paginate(clone,pageHeight,margins.top/15,margins.bottom/15);
  addPageHeadersFooters(clone,layout,title,pageHeight,{top:margins.top/15,right:margins.right/15,bottom:margins.bottom/15,left:margins.left/15});
  // Selectable text, links and bookmarks, read from the same layout as the page pictures.
  let textLayer:TextLayer={lines:[],links:[],headings:[]};try{textLayer=collectTextLayer(clone,pageHeight);}catch{/* the pictures alone still make a PDF */}
  let canvas:HTMLCanvasElement;try{canvas=await html2canvas(clone,{scale,backgroundColor:'#ffffff',logging:false,useCORS:false,allowTaint:false,windowWidth:Math.ceil(pageWidth)});}finally{wrapper.remove();}
  if(signal?.aborted){canvas.width=canvas.height=0;throw new Error('Conversion cancelled.');}
  const pdf=new jsPDF({unit:'pt',format:[width/20,height/20],orientation:layout.orientation==='Landscape'?'landscape':'portrait',compress:true});pdf.setProperties({title,creator:'KaiWriter'});const textFonts={unicode:await addUnicodeFontIfNeeded(pdf,textLayer),script:addScriptFontIfNeeded(pdf,textLayer)};
  const sliceHeight=Math.round(pageHeight*scale);const page=document.createElement('canvas');page.width=canvas.width;
  // A sliver of a few pixels left by rounding is not a page.
  for(let offset=0,index=0;offset<canvas.height-Math.max(2,Math.ceil(scale*2));offset+=sliceHeight,index++){
   if(signal?.aborted)throw new Error('Conversion cancelled.');if(index)pdf.addPage();page.height=Math.min(sliceHeight,canvas.height-offset);
   const context=page.getContext('2d');if(!context)throw new Error('Could not render PDF.');context.drawImage(canvas,0,offset,canvas.width,page.height,0,0,page.width,page.height);
   // FAST: a lighter deflate. The default level searched long runs of white for minutes on short, sparse documents.
   pdf.addImage(page.toDataURL('image/png'),'PNG',0,0,width/20,page.height/(canvas.width/(width/20)),undefined,'FAST');
   drawTextLayerPage(pdf,textLayer,index,(width/20)/pageWidth,textFonts);
   if(layout.printBoundary){const frame=boundaryDesign(layout.boundaryDesign);const weight=boundaryThickness(layout.boundaryThickness);pdf.setDrawColor(frame.color);pdf.setLineWidth(weight);pdf.setLineDashPattern(frame.style==='dashed'?[5,3]:[],0);const w=width/20,h=height/20;pdf.rect(14,14,w-28,h-28);if(frame.style==='double'||['artdeco','certificate','botanical'].includes(frame.id)){pdf.setLineWidth(Math.max(.5,weight/3));pdf.rect(20,20,w-40,h-40);}if(['artdeco','certificate','botanical'].includes(frame.id)){for(const x of [24,w-24])for(const y of [24,h-24]){pdf.circle(x,y,3,'S');}}pdf.setLineDashPattern([],0);}

  }
  addHeadingBookmarks(pdf,textLayer,pdf.getNumberOfPages());
  canvas.width=canvas.height=page.width=page.height=0;return pdf.output('blob');
 }finally{frame.remove();}
}
export async function editorToPdfBlob(editor:LexicalEditor,title:string,layout:PageLayout=DEFAULT_PAGE_LAYOUT,state:EditorState=editor.getEditorState(),branding?:DocumentBranding){
 const {$generateHtmlFromNodes}=await import('@lexical/html');const {sanitizeDocumentHtml}=await import('./importDocument');
 const {withNotesHtml}=await import('../components/editor/references/notesHtml');
 const html=withTableLooks(withNotesHtml(state.read(()=>sanitizeDocumentHtml($generateHtmlFromNodes(editor)),{editor}),editor),editor);
 return htmlToPdfBlob(brandHeaderHtml(branding)+html,title,layout);
}

const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
/** The document's branding at the top of the first page, as the editor shows it above the text and Word puts it in the header. */
export function brandHeaderHtml(branding?:DocumentBranding|null):string{
 if(!hasBranding(branding))return '';
 const colour=/^#[0-9a-f]{6}$/i.test(branding!.primaryColor??'')?branding!.primaryColor!:DEFAULT_BRAND_COLOR;
 const logo=branding!.logoDataUrl&&/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(branding!.logoDataUrl)?`<img src="${branding!.logoDataUrl}" alt="${branding!.logoIncludesName?escapeHtml(branding!.companyName?.trim()??''):''}" style="max-height:48px;max-width:180px;object-fit:contain">`:'';
 const shown=brandNameToShow(branding);const name=shown?`<div style="font-weight:700;font-size:18px;color:${colour}">${escapeHtml(shown)}</div>`:'';
 const line=branding!.headerText?.trim()?`<div style="font-size:12px;color:#43586c">${escapeHtml(branding!.headerText.trim())}</div>`:'';
 return `<div data-kw-brand="true" style="display:flex;align-items:center;gap:14px;padding:0 0 10px;margin:0 0 18px;border-bottom:2px solid ${colour}">${logo}<div>${name}${line}</div></div>`;
}

/** Cell styles the editor paints (table style, banding, borders, margins, text direction). */
const CELL_LOOK=['background-color','background-image','color','font-weight','border-top','border-right','border-bottom','border-left','padding','writing-mode','vertical-align'];

/**
 * The HTML export has only the cells' own settings; a table's style and the
 * cells' borders are painted in the editor. Copy that look across, table by
 * table and cell by cell, so the PDF shows the tables as they are on screen.
 */
export function withTableLooks(html:string,editor:LexicalEditor):string{
 const live=Array.from(editor.getRootElement()?.querySelectorAll('table')??[]);
 if(!live.length||!html.includes('<table'))return html;
 const doc=new DOMParser().parseFromString(`<body>${html}</body>`,'text/html');
 const out=Array.from(doc.querySelectorAll('table'));
 if(out.length!==live.length)return html;
 out.forEach((table,t)=>{
  const from=Array.from(live[t].rows),to=Array.from(table.rows);
  if(from.length!==to.length)return;
  to.forEach((row,r)=>{
   const a=Array.from(from[r].cells),b=Array.from(row.cells);
   if(a.length!==b.length)return;
   b.forEach((cell,c)=>{for(const prop of CELL_LOOK){const v=a[c].style.getPropertyValue(prop);if(v)cell.style.setProperty(prop,v);}});
  });
  const indent=live[t].style.marginLeft;if(indent)table.style.marginLeft=indent;
  if(live[t].hasAttribute('data-kw-repeat-header'))table.setAttribute('data-kw-repeat-header','true');
 });
 return doc.body.innerHTML;
}
/**
 * Lay the long page out as pages before it is cut into them: each page break
 * starts a new page, and a paragraph that would run over a page's bottom
 * margin moves to the next page, below its top margin (as in Word). Blocks
 * taller than a page are left to run on.
 */
export function paginate(article:HTMLElement,pageHeight:number,marginTop:number,marginBottom:number):void{
 if(!(pageHeight>0))return;
 const usable=pageHeight-marginTop-marginBottom;
 const spacer=(before:Element,height:number)=>{if(height<=0)return;const gap=document.createElement('div');gap.dataset.pdfGap='true';gap.style.cssText=`height:${height}px;margin:0;padding:0`;before.parentElement?.insertBefore(gap,before);};
 for(const child of Array.from(article.children)){
  const origin=article.getBoundingClientRect().top;
  const box=child.getBoundingClientRect();
  const top=box.top-origin,bottom=box.bottom-origin;
  const page=Math.floor(top/pageHeight);
  if(child.matches('[data-page-break], [style*="break-after: page"], [style*="break-after:page"]')){
   const next=(page+1)*pageHeight+marginTop;
   (child as HTMLElement).style.height=`${Math.max(0,next-top)}px`;
   continue;
  }
  const pageTop=page*pageHeight+marginTop,limit=(page+1)*pageHeight-marginBottom;
  const table=child.matches('table')?child as HTMLTableElement:child.querySelector('table');
  // A heading keeps with the start of what follows it (Word's "keep with next"): never last on a page.
  const next=/^H[1-6]$/.test(child.tagName)?child.nextElementSibling:null;
  if(next&&!(page>0&&top<pageTop)){
   const nextTable=next.matches('table')?next as HTMLTableElement:null;
   const lead=nextTable?Math.min(next.getBoundingClientRect().height,Array.from(nextTable.rows).slice(0,2).reduce((h,r)=>h+r.getBoundingClientRect().height,0)):Math.min(next.getBoundingClientRect().height,60);
   const gap=next.getBoundingClientRect().top-box.bottom;
   if(bottom<=limit&&bottom+gap+lead>limit&&bottom-top+gap+lead<=usable){spacer(child,(page+1)*pageHeight+marginTop-top);continue;}
  }
  if(page>0&&top<pageTop)spacer(child,pageTop-top);
  else if(bottom>limit&&bottom-top<=usable)spacer(child,(page+1)*pageHeight+marginTop-top);
  // A table taller than the room left breaks between its rows, inside the margins.
  else if(table&&bottom>limit)paginateRows(article,table,pageHeight,marginTop,marginBottom);
 }
}
/** Breaks a long table between rows: a row never runs into a margin, and the header row repeats when the table asks for it. */
function paginateRows(article:HTMLElement,table:HTMLTableElement,pageHeight:number,marginTop:number,marginBottom:number):void{
 const usable=pageHeight-marginTop-marginBottom;
 const rows=Array.from(table.rows);if(!rows.length)return;
 const columns=Math.max(1,...rows.map(r=>Array.from(r.cells).reduce((n,c)=>n+(c.colSpan||1),0)));
 const header=table.hasAttribute('data-kw-repeat-header')&&rows.length>1?rows[0]:null;
 // Cells carry the borders; a border on the table itself would run down the margins between pages.
 table.style.border='none';table.style.outline='none';table.style.boxShadow='none';
 const gapRow=(before:HTMLTableRowElement,height:number)=>{
  const tr=document.createElement('tr');tr.dataset.pdfGap='true';
  const td=document.createElement('td');td.colSpan=columns;td.style.cssText=`height:${height}px;padding:0;border-top:none;border-bottom:none;border-left:hidden;border-right:hidden;background:transparent`;
  tr.append(td);before.parentElement?.insertBefore(tr,before);return tr;
 };
 for(const row of rows.slice(header?1:0)){
  const origin=article.getBoundingClientRect().top;const box=row.getBoundingClientRect();
  const top=box.top-origin,bottom=box.bottom-origin;
  const page=Math.floor(top/pageHeight);const pageTop=page*pageHeight+marginTop,limit=(page+1)*pageHeight-marginBottom;
  let next:number|null=null;
  if(top<pageTop)next=pageTop;
  else if(bottom>limit+0.5&&bottom-top<=usable)next=(page+1)*pageHeight+marginTop;
  if(next===null)continue;
  gapRow(row,next-top);
  if(header){const copy=header.cloneNode(true) as HTMLTableRowElement;copy.dataset.pdfRepeat='true';row.parentElement?.insertBefore(copy,row);}
 }
}
/**
 * Each page's header, footer and page number, drawn on the laid-out page
 * (after paginate) so they print and appear in the PDF as on screen. Section
 * breaks in the page give later pages their own header, footer and numbering.
 */
export function addPageHeadersFooters(article:HTMLElement,layout:PageLayout,title:string,pageHeight:number,margins:{top:number;right:number;bottom:number;left:number}):number{
 if(!(pageHeight>0))return 0;
 const origin=article.getBoundingClientRect().top;
 const breakEls=Array.from(article.querySelectorAll<HTMLElement>(':scope > [data-section-break]'));
 const breaks:SectionBreakInfo[]=breakEls.map(el=>{let settings={};try{settings=JSON.parse(el.dataset.section||'{}');}catch{/* ignore */}return {start:normalizeSectionStart(el.dataset.sectionBreak),settings:normalizeSectionSettings(settings)};});
 const layouts=sectionLayouts(layout,breaks);
 const breakTops=breakEls.map(el=>el.getBoundingClientRect().top-origin);
 let bottom=0;for(const child of Array.from(article.children))bottom=Math.max(bottom,child.getBoundingClientRect().bottom-origin);
 const pages=Math.max(1,Math.ceil((bottom-0.5)/pageHeight));
 const pageSections=Array.from({length:pages},(_,k)=>breakTops.filter(t=>t<k*pageHeight+margins.top).length);
 const numbers=pageNumbers(pageSections,layouts);
 const date=todayText();
 const headerTop=Math.max(6,Math.min(48,margins.top-24)),footerBottom=Math.max(6,Math.min(48,margins.bottom-24));
 // Exactly the pages the text needs: the bottom padding alone must not start another page.
 article.style.position='relative';article.style.minHeight=article.style.height=`${pages*pageHeight}px`;article.style.overflow='hidden';
 const line=(text:string,ctx:Parameters<typeof fillFields>[1],pos:string)=>{
  if(!text)return null;
  const row=document.createElement('div');row.dataset.pdfHeaderFooter='true';
  row.style.cssText=`position:absolute;${pos};left:${margins.left}px;right:${margins.right}px;display:grid;grid-template-columns:1fr auto 1fr;gap:12px;font:12px/1.4 Arial,sans-serif;color:#43586c;white-space:pre-wrap;overflow:hidden;max-height:3em`;
  splitParts(fillFields(text,ctx)).forEach((part,i)=>{const span=document.createElement('span');span.textContent=part;span.style.textAlign=i===0?'left':i===1?'center':'right';row.append(span);});
  return row;
 };
 for(let k=0;k<pages;k++){
  const sec=layouts[pageSections[k]]??layout;
  const {header,footer}=pageHeaderFooter(sec,k===0||pageSections[k-1]!==pageSections[k],numbers[k]??k+1);
  if(!header&&!footer)continue;
  const ctx={page:formatPageNumber(numbers[k]??k+1,sec.pageNumberFormat),pages,title,date};
  const box=document.createElement('div');box.style.cssText=`position:absolute;top:${k*pageHeight}px;left:0;right:0;height:${pageHeight}px;pointer-events:none`;
  const h=line(header,ctx,`top:${headerTop}px`);const f=line(footer,ctx,`bottom:${footerBottom}px`);
  if(h)box.append(h);if(f)box.append(f);article.append(box);
 }
 return pages;
}
