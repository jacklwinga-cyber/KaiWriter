import {boundaryDesign,boundaryThickness} from './pageBoundary';
import type {LexicalEditor,EditorState} from 'lexical';
import type {PageLayout} from './pageLayout';
import {DEFAULT_PAGE_LAYOUT,pageDimensions} from './pageLayout';
/** Render a separate, inert document, leaving the live editor and its selection untouched. */
export async function htmlToPdfBlob(html:string,title:string,layout:PageLayout=DEFAULT_PAGE_LAYOUT,signal?:AbortSignal):Promise<Blob>{
 const [{default:html2canvas},{jsPDF}]=await Promise.all([import('html2canvas'),import('jspdf')]);
 const {width,height,margins}=pageDimensions(layout);const pageWidth=width/15,pageHeight=height/15,padding=`${margins.top/15}px ${margins.right/15}px ${margins.bottom/15}px ${margins.left/15}px`;
 const frame=document.createElement('div');frame.dataset.conversionStage='true';frame.setAttribute('aria-hidden','true');frame.style.cssText=`position:fixed;left:-20000px;top:0;width:${pageWidth}px;background:white;color:#172033;pointer-events:none;z-index:-1`;
 const shadow=frame.attachShadow({mode:'open'});const style=document.createElement('style');style.textContent=`*{box-sizing:border-box}article{font:16px Arial,sans-serif;line-height:1.5;width:${pageWidth}px;min-height:${pageHeight}px;padding:${padding};background:white;color:#172033;overflow-wrap:anywhere}p{margin:0 0 12px}h1{font-size:32px}h2{font-size:24px}h3{font-size:20px}h1,h2,h3{line-height:1.3}img{max-width:100%;vertical-align:middle}table{border-collapse:collapse;width:100%}td,th{border:1px solid #64748b;padding:6px}blockquote{border-left:3px solid #94a3b8;margin-left:0;padding-left:14px}`;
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
  paginate(clone,pageHeight,margins.top/15,margins.bottom/15);
  let canvas:HTMLCanvasElement;try{canvas=await html2canvas(clone,{scale,backgroundColor:'#ffffff',logging:false,useCORS:false,allowTaint:false,windowWidth:Math.ceil(pageWidth)});}finally{wrapper.remove();}
  if(signal?.aborted){canvas.width=canvas.height=0;throw new Error('Conversion cancelled.');}
  const pdf=new jsPDF({unit:'pt',format:[width/20,height/20],orientation:layout.orientation==='Landscape'?'landscape':'portrait',compress:true});pdf.setProperties({title,creator:'KaiWriter'});
  const sliceHeight=Math.round(pageHeight*scale);const page=document.createElement('canvas');page.width=canvas.width;
  for(let offset=0,index=0;offset<canvas.height;offset+=sliceHeight,index++){
   if(signal?.aborted)throw new Error('Conversion cancelled.');if(index)pdf.addPage();page.height=Math.min(sliceHeight,canvas.height-offset);
   const context=page.getContext('2d');if(!context)throw new Error('Could not render PDF.');context.drawImage(canvas,0,offset,canvas.width,page.height,0,0,page.width,page.height);
   pdf.addImage(page.toDataURL('image/png'),'PNG',0,0,width/20,page.height/(canvas.width/(width/20)));
   if(layout.printBoundary){const frame=boundaryDesign(layout.boundaryDesign);const weight=boundaryThickness(layout.boundaryThickness);pdf.setDrawColor(frame.color);pdf.setLineWidth(weight);pdf.setLineDashPattern(frame.style==='dashed'?[5,3]:[],0);const w=width/20,h=height/20;pdf.rect(14,14,w-28,h-28);if(frame.style==='double'||['artdeco','certificate','botanical'].includes(frame.id)){pdf.setLineWidth(Math.max(.5,weight/3));pdf.rect(20,20,w-40,h-40);}if(['artdeco','certificate','botanical'].includes(frame.id)){for(const x of [24,w-24])for(const y of [24,h-24]){pdf.circle(x,y,3,'S');}}pdf.setLineDashPattern([],0);}

  }
  canvas.width=canvas.height=page.width=page.height=0;return pdf.output('blob');
 }finally{frame.remove();}
}
export async function editorToPdfBlob(editor:LexicalEditor,title:string,layout:PageLayout=DEFAULT_PAGE_LAYOUT,state:EditorState=editor.getEditorState()){
 const {$generateHtmlFromNodes}=await import('@lexical/html');const {sanitizeDocumentHtml}=await import('./importDocument');
 const {withNotesHtml}=await import('../components/editor/references/notesHtml');
 const html=withNotesHtml(state.read(()=>sanitizeDocumentHtml($generateHtmlFromNodes(editor)),{editor}),editor);
 return htmlToPdfBlob(html,title,layout);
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
  if(page>0&&top<pageTop)spacer(child,pageTop-top);
  else if(bottom>limit&&bottom-top<=usable)spacer(child,(page+1)*pageHeight+marginTop-top);
 }
}
