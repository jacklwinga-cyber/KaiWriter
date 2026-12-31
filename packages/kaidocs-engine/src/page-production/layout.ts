/**
 * Bounded page-production slice adapted from KaiDocs Pro apply/plan/units/geometry.
 * No server, no destructive edits. The original PDF is never written.
 */
import { degrees, PDFArray, PDFDict, PDFDocument, PDFName, StandardFonts, rgb, type PDFPage, type PDFFont } from 'pdf-lib';
import { inspectParsedForm, inspectPdfForFormFill } from '../forms/preflight';
import { assertWinAnsiText } from '../forms/text';
import { cropVisual, fitPlacement, rotationOf, validateRect, visualPoint, visualSize, type Margins } from './geometry';
import { PAGE_SIZE_PRESETS, resolvePageSize, toPoints, type PageSizePreset } from './units';

export const PRODUCTION_MAX_BYTES=25*1024*1024;
export const PRODUCTION_MAX_AGGREGATE_BYTES=75*1024*1024;
export const PRODUCTION_MAX_PAGES=100;
export const PRODUCTION_MAX_SOURCES=10;
export type Paper=Exclude<PageSizePreset,'custom'>;
export type PageLayoutOptions={
  crop?: Margins; // visual mm, relative to current visible box
  fit?: {paper:Paper;orientation:'portrait'|'landscape';marginMm:number};
  watermark?: {text:string;opacity:number;size:number};
  header?: string;
  pageNumbers?: {start:number;total:boolean};
};
export function hasPageLayout(options:PageLayoutOptions){return Boolean(options.crop||options.fit||options.watermark||options.header||options.pageNumbers);}
export function validatePageLayout(options:PageLayoutOptions){
  if(options.crop&&![options.crop.top,options.crop.right,options.crop.bottom,options.crop.left].every(n=>Number.isFinite(n)&&n>=0&&n<=1000))throw new Error('Crop margins must be 0–1000 mm.');
  if(options.fit){
    const {paper,orientation,marginMm}=options.fit;
    if(!Object.hasOwn(PAGE_SIZE_PRESETS,paper)||!['portrait','landscape'].includes(orientation)||!Number.isFinite(marginMm)||marginMm<0||marginMm>50)throw new Error('Choose valid paper, orientation and a 0–50 mm margin.');
    const size=resolvePageSize(paper,orientation);fitPlacement(100,100,size.width,size.height,toPoints(marginMm,'mm'));
  }
  if(options.watermark){
    const {text,opacity,size}=options.watermark;checkText(text,'Watermark',100);
    if(!Number.isFinite(opacity)||opacity<0.05||opacity>1||!Number.isFinite(size)||size<8||size>96)throw new Error('Watermark opacity must be 5–100% and font size 8–96 pt.');
  }
  if(options.header!==undefined)checkText(options.header,'Header',100);
  if(options.pageNumbers&&(!Number.isInteger(options.pageNumbers.start)||options.pageNumbers.start<1||options.pageNumbers.start>9999||typeof options.pageNumbers.total!=='boolean'))throw new Error('Page numbers must start at an integer from 1 to 9999.');
}
function checkText(value:string,label:string,max:number){
  if(typeof value!=='string'||!value.trim())throw new Error(label+' cannot be empty.');
  const result=assertWinAnsiText(value,label,max);
  if(!result.ok)throw new Error(result.message);
  return result.text;
}
/** Strict source checks BEFORE copying any pages; copyPages does not preserve document-level semantics. */
export function inspectProductionSource(bytes:Uint8Array,doc:PDFDocument){
  const raw=inspectPdfForFormFill(bytes,{maxBytes:PRODUCTION_MAX_BYTES,maxPages:PRODUCTION_MAX_PAGES});
  if(!raw.ok)throw new Error('Page layout blocked: '+raw.message.replace(/form-fill/g,'page-layout').replace(/cannot be filled/g,'cannot be processed'));
  const checked=inspectParsedForm(doc,'create');
  if(!checked.ok)throw new Error('Page layout blocked: '+(checked.reason==='existing_form'?'Interactive forms must use the Fill PDF form tool. Layout copies would lose form behavior.':checked.message.replace(/form-fill/g,'page-layout').replace(/cannot be filled/g,'cannot be processed')));
  const catalogKeys=['Outlines','StructTreeRoot','MarkInfo','PageLabels','Dests','Names','OCProperties','Threads','Collection','OutputIntents','Metadata','PieceInfo','SpiderInfo','AF','AcroForm','Perms'];
  if(catalogKeys.some(key=>doc.catalog.has(PDFName.of(key))))throw new Error('Page layout blocked: the PDF contains document-level navigation, tags, metadata or other structures that page copies may not preserve.');
  for(const page of doc.getPages()){
    const annotations=page.node.Annots();
    if(annotations&&annotations.size())throw new Error('Page layout blocked: the PDF contains annotations or links. Preserve the original.');
    const media=page.getMediaBox(),box=page.getCropBox();validateRect(media);validateRect(box);rotationOf(page.getRotation().angle);
    if(box.x<media.x||box.y<media.y||box.x+box.width>media.x+media.width||box.y+box.height>media.y+media.height)throw new Error('Page layout blocked: unsupported crop geometry.');
    // Additional page-level structures that cannot be faithfully retained by resizing.
    if(['StructParents','AA','AF','Metadata','PieceInfo','Trans','VP','PresSteps'].some(key=>page.node.has(PDFName.of(key))))throw new Error('Page layout blocked: the PDF contains unsupported page structures.');
  }
  // Reject orphan annotations/field structures and tagged artifacts in indirect objects as well.
  for(const [,object] of doc.context.enumerateIndirectObjects()){
    if(!(object instanceof PDFDict))continue;
    if(object.has(PDFName.of('StructParent'))||object.has(PDFName.of('StructParents')))throw new Error('Page layout blocked: the PDF contains tagged or structured content.');
    const annots=object.lookupMaybe(PDFName.of('Annots'),PDFArray);
    if(annots?.size())throw new Error('Page layout blocked: the PDF contains annotations or links.');
  }
}
function pageBox(page:PDFPage){const box=page.getCropBox();validateRect(box);return box;}
async function fitPage(doc:PDFDocument,index:number,settings:NonNullable<PageLayoutOptions['fit']>){
  const source=doc.getPage(index),box=pageBox(source),rotation=rotationOf(source.getRotation().angle);
  const visual=visualSize(box,rotation),target=resolvePageSize(settings.paper,settings.orientation);
  const p=fitPlacement(visual.width,visual.height,target.width,target.height,toPoints(settings.marginMm,'mm'));
  const contents=source.node.Contents();
  const embedded=contents?await doc.embedPage(source,{left:box.x,bottom:box.y,right:box.x+box.width,top:box.y+box.height}):null;
  doc.removePage(index);const page=doc.insertPage(index,[target.width,target.height]);
  if(embedded){
    // Viewer rotation is clockwise; drawPage's PDF rotation is counterclockwise.
    const w=box.width*p.scale,h=box.height*p.scale;
    const offset=rotation===90?{x:0,y:w}:rotation===180?{x:w,y:h}:rotation===270?{x:h,y:0}:{x:0,y:0};
    page.drawPage(embedded,{x:p.x+offset.x,y:p.y+offset.y,width:w,height:h,rotate:degrees(-rotation)});
  }
}
function drawCentered(page:PDFPage,font:PDFFont,text:string,size:number,y:number,opacity=1){
  const box=pageBox(page),rotation=rotationOf(page.getRotation().angle),visual=visualSize(box,rotation);
  const width=font.widthOfTextAtSize(text,size);
  if(width>visual.width-24||y<0||y+font.heightAtSize(size)>visual.height)throw new Error('Header, watermark or page number does not fit a page. Use shorter text, smaller text or more space.');
  const point=visualPoint(box,rotation,(visual.width-width)/2,y);
  page.drawText(text,{...point,size,font,opacity,rotate:degrees(rotation),color:rgb(0.18,0.22,0.27)});
}
/** Applies crop → paper fit → visible overlays to the assembled copy in output order. */
export async function applyPageLayout(doc:PDFDocument,options:PageLayoutOptions){
  validatePageLayout(options);
  const count=doc.getPageCount();if(count<1||count>PRODUCTION_MAX_PAGES)throw new Error('Page layout supports 1–100 output pages.');
  if(options.crop){
    const m=options.crop,margins={top:toPoints(m.top,'mm'),right:toPoints(m.right,'mm'),bottom:toPoints(m.bottom,'mm'),left:toPoints(m.left,'mm')};
    for(const page of doc.getPages()){const next=cropVisual(pageBox(page),margins,page.getRotation().angle);page.setCropBox(next.x,next.y,next.width,next.height);}
  }
  if(options.fit)for(let i=0;i<count;i++)await fitPage(doc,i,options.fit);
  if(options.watermark||options.header||options.pageNumbers){
    const font=await doc.embedFont(StandardFonts.Helvetica);
    for(const [index,page] of doc.getPages().entries()){
      const visible=visualSize(pageBox(page),page.getRotation().angle);
      if(options.watermark){const w=options.watermark;drawCentered(page,font,checkText(w.text,'Watermark',100),w.size,(visible.height-font.heightAtSize(w.size))/2,w.opacity);}
      if(options.header)drawCentered(page,font,checkText(options.header,'Header',100),11,visible.height-27);
      if(options.pageNumbers){const n=options.pageNumbers.start+index;drawCentered(page,font,options.pageNumbers.total?`Page ${n} of ${options.pageNumbers.start+count-1}`:`Page ${n}`,10,16);}
    }
  }
}
/** Reopen and verify page count and geometry; independent viewer fidelity is tested separately. */
export async function verifyProductionOutput(bytes:Uint8Array,expected: {box:ReturnType<PDFPage['getCropBox']>;rotation:number}[]){
  if(!bytes.length||bytes.length>PRODUCTION_MAX_BYTES)throw new Error('The page layout output exceeds 25 MiB.');
  const opened=await PDFDocument.load(bytes,{updateMetadata:false,throwOnInvalidObject:true});
  if(opened.getPageCount()!==expected.length)throw new Error('Generated page count differs from the requested plan.');
  for(const [i,page] of opened.getPages().entries()){
    const b=page.getCropBox(),e=expected[i]!;validateRect(b);
    if((['x','y','width','height'] as const).some(key=>Math.abs(b[key]-e.box[key])>0.000001)||rotationOf(page.getRotation().angle)!==e.rotation)throw new Error('Generated page geometry differs from the requested plan.');
  }
}
