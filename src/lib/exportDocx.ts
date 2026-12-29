import { normalizeFormulaField, wordFormulaInstruction } from '../components/editor/table/tableFormula';
import {boundaryDesign,boundaryThickness} from './pageBoundary';
import {indentOfJson} from '../components/editor/table/tableIndent';
import {cellBordersFromJson,cellLook,cellTextDirFromJson,contrastText,designFromJson,marginsFromJson,rowCantSplitFromJson,type BorderSide as CellBorderSide} from '../components/editor/table/tableDesign';
import {pageHeaderFooter,todayText} from './headerFooter';
import {
 InsertedTextRun,DeletedTextRun, FootnoteReferenceRun, EndnoteIdReference, Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
 WidthType, LevelFormat, Header, Footer, SectionType, ImageRun, ExternalHyperlink, InternalHyperlink, TableLayoutType,
 HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom, BorderStyle, PageNumber, PageOrientation, ShadingType, PageBreak, type ParagraphChild, type IParagraphOptions,
  LineNumberRestartFormat, SimpleField, TextDirection, VerticalAlignTable, HorizontalPositionAlign, TextWrappingType, TextWrappingSide, ColumnBreak, Tab, TabStopType, LeaderType, CommentRangeStart, CommentRangeEnd, CommentReference,
} from 'docx';
import type { DocumentComment } from './commentStore';
import { buildThreads } from './commentThreads';
import { parseTabs } from './paragraphFormat';
import { mathmlToOmml } from './equations';
import type { DocumentBranding } from './branding';
import { brandNameToShow, hasBranding } from './branding';
import { captionWrapped, finishReferences, headingWrapped, referenceRuns, wordBookmarkName, startReferenceExport, tocParagraphs, type RefNode, type ReferenceExport } from './docxReferences';
import { listLevels, type SavedList } from '../components/editor/lists/listStyles';
import { docxStyles, parseSavedStyles } from './documentStyles';
import { DEFAULT_PAGE_LAYOUT, pageBorderOf, pageDimensions, type PageBorderStyle, type PageLayout } from './pageLayout';
import { normalizeSectionSettings, normalizeSectionStart, sectionLayouts, type SectionBreakInfo, type SectionLayout } from './sections';
import { fitLogo, imageSize } from './brand/documentBranding';
export interface SerializedNode {
 $?:{kwFormula?:unknown;kwStyle?:string;kwStyles?:unknown;paragraphStyle?:string;generatedReference?:string;wordRevision?:import('./wordReview').WordRevision};
 offsetX?:number;offsetY?:number;
 type:string; children?:SerializedNode[]; text?:string; format?:number|string; tag?:string;
 listType?:string; direction?:string|null; indent?:number; src?:string;altText?:string;
 headerState?:number;style?:string;url?:string; width?:number;height?:number;
 colSpan?:number;rowSpan?:number;backgroundColor?:string; colWidths?:number[];checked?:boolean;
 /** Track changes (tracked-insert/delete/format) and comment marks. */
 author?:string;date?:number;oldFormat?:number;oldStyle?:string;ids?:string[];
 /** Pictures: text wrapping, rotation, flips, border, caption and decorative flag. */
 layout?:{wrap?:string;align?:string;z?:number};link?:string;shape?:unknown;rotation?:number;flipH?:boolean;flipV?:boolean;
 border?:{width:number;color:string}|null;caption?:string;decorative?:boolean;alignment?:string;
}
function css(style=''): Record<string,string> {
 return Object.fromEntries(style.split(';').map(p=>{const i=p.indexOf(':');return [p.slice(0,i).trim(),p.slice(i+1).trim()];}).filter(([k])=>k));
}
function color(value?:string) {return value && /^#[a-f\d]{6}$/i.test(value)?value.slice(1):undefined;}
function alignmentFromFormat(format?:string|number) {
 if(format==='center') return AlignmentType.CENTER;
 if(format==='right'||format==='end') return AlignmentType.RIGHT;
 if(format==='justify') return AlignmentType.JUSTIFIED;
 return AlignmentType.LEFT;
}
async function imageRun(node:SerializedNode):Promise<ImageRun> {
 const src=node.src ?? '';
 const match=src.match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,(.+)$/s);
 if(!match) throw new Error('This image cannot be exported yet. Use an embedded PNG, JPEG or GIF image.');
 let bytes=dataUrlToUint8Array(src);
 let type: 'png'|'jpg'|'gif' = match[1]==='png'?'png':match[1]==='gif'?'gif':'jpg';
 if(match[1]==='webp') {
  const image = new Image(); image.src=src; await image.decode();
  const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
  const context=canvas.getContext('2d');if(!context) throw new Error('Image conversion unavailable.');
  context.drawImage(image,0,0);bytes=dataUrlToUint8Array(canvas.toDataURL('image/png'));type='png';
 }
 let naturalWidth=400,naturalHeight=240;
 if (type==='png' && bytes.length>=24) {const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);naturalWidth=data.getUint32(16)||400;naturalHeight=data.getUint32(20)||240;}
 else if(typeof Image!=='undefined' && typeof Image.prototype.decode==='function'){const img=new Image();img.src=src;await img.decode();naturalWidth=img.naturalWidth;naturalHeight=img.naturalHeight;}
 const width=node.width || Math.min(naturalWidth,620); const height=node.height || width*naturalHeight/naturalWidth;
 const scale=Math.min(1,620/width);
 const rotation=typeof node.rotation==='number'?node.rotation:0;
 const description=node.decorative?'':(node.altText??'Image');
 const base={type,data:bytes,
  transformation:{width:Math.round(width*scale),height:Math.round(height*scale),...(rotation?{rotation}:{}),...(node.flipH||node.flipV?{flip:{horizontal:Boolean(node.flipH),vertical:Boolean(node.flipV)}}:{})},
  altText:{title:description,description,name:'Image'},
  ...(node.border&&node.border.width>0&&!node.shape?{outline:{type:'solidFill' as const,solidFillType:'rgb' as const,value:node.border.color.replace('#','').toUpperCase(),width:Math.round(node.border.width*9525)}}:{})};
 const wrap=pictureWrap(node);
 const align=node.layout?.align??(node.alignment==='right'?'right':node.alignment==='center'?'center':'left');
 const horizontalAlign=align==='right'?HorizontalPositionAlign.RIGHT:align==='center'?HorizontalPositionAlign.CENTER:HorizontalPositionAlign.LEFT;
 const gap=Math.round(0.125*914400); // 1/8 inch between the picture and the text
 const ox=Math.round((node.offsetX??0)*9525),oy=Math.round((node.offsetY??0)*9525);
 if(wrap==='square'||wrap==='topBottom') return new ImageRun({...base,floating:{
  horizontalPosition:{relative:HorizontalPositionRelativeFrom.COLUMN,align:horizontalAlign},
  verticalPosition:{relative:VerticalPositionRelativeFrom.PARAGRAPH,offset:oy},
  wrap:wrap==='square'?{type:TextWrappingType.SQUARE,side:TextWrappingSide.BOTH_SIDES}:{type:TextWrappingType.TOP_AND_BOTTOM},
  allowOverlap:false,margins:wrap==='square'?{left:gap,right:gap,top:0,bottom:gap}:{top:0,bottom:gap}}});
 if(wrap==='behind'||wrap==='front') return new ImageRun({...base,floating:{
  horizontalPosition:{relative:HorizontalPositionRelativeFrom.CHARACTER,offset:ox},
  verticalPosition:{relative:VerticalPositionRelativeFrom.LINE,offset:oy},
  wrap:{type:TextWrappingType.NONE},behindDocument:wrap==='behind',allowOverlap:true,...(node.layout?.z?{zIndex:node.layout.z}:{})}});
 return new ImageRun({...base,...(node.offsetX||node.offsetY?{floating:{horizontalPosition:{relative:HorizontalPositionRelativeFrom.CHARACTER,offset:ox},verticalPosition:{relative:VerticalPositionRelativeFrom.LINE,offset:oy},allowOverlap:true}}:{})});
}
/** Word text wrapping for a picture; older documents only stored left/right/centre. */
function pictureWrap(node:SerializedNode):string{
 if(node.layout?.wrap)return node.layout.wrap;
 return node.alignment==='left'||node.alignment==='right'?'square':node.alignment==='center'?'topBottom':'inline';
}
/** Figure numbers for picture captions in the export in progress. */
let figureNumber=0;
/** "Figure N: caption" paragraphs for the captioned pictures in a block, in order. */
function captionParagraphs(children:SerializedNode[]|undefined):Paragraph[]{
 const out:Paragraph[]=[];
 const walk=(nodes:SerializedNode[]|undefined)=>{for(const child of nodes??[]){
  if(child.type==='image'&&child.caption){
   figureNumber+=1;
   out.push(new Paragraph({alignment:AlignmentType.CENTER,children:[
    new TextRun({text:'Figure ',italics:true,size:18}),
    // A real SEQ field (Word renumbers it), showing this number until fields update.
    new SimpleField('SEQ Figure \\* ARABIC',String(figureNumber)),
    new TextRun({text:`: ${child.caption}`,italics:true,size:18})]}));
  } else if(child.type!=='image'&&child.children) walk(child.children);
 }};
 walk(children);
 return out;
}
/** CSS relative positioning keeps the original inline box in the text flow.
 * Word floating drawings do not; reserve that same box so following dates stay put. */
async function imageRuns(node:SerializedNode):Promise<ImageRun[]> {
 const drawing=await imageRun(node);
 if((!node.offsetX&&!node.offsetY)||pictureWrap(node)!=='inline')return [drawing];
 const transparent=dataUrlToUint8Array('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=');
 // Use the source dimensions, including the export width cap, for an invisible inline box.
 let naturalWidth=400,naturalHeight=240;
 if(/^data:image\/png;base64,/i.test(node.src??'')){
  const bytes=dataUrlToUint8Array(node.src!);if(bytes.length>=24){const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);naturalWidth=view.getUint32(16)||400;naturalHeight=view.getUint32(20)||240;}
 }
 const width=node.width||Math.min(naturalWidth,620),height=node.height||width*naturalHeight/naturalWidth,scale=Math.min(1,620/width);
 const spacer=new ImageRun({type:'png',data:transparent,transformation:{width:Math.round(width*scale),height:Math.round(height*scale)},altText:{title:'',description:'',name:'Layout spacer'}});
 return [drawing,spacer];
}
/** A picture with a hyperlink is wrapped in the link, so it is clickable in Word too. */
async function linkedImageRuns(node:SerializedNode):Promise<ParagraphChild[]> {
 const runs=await imageRuns(node);
 return node.link&&/^(https?:|mailto:|tel:)/i.test(node.link)?[new ExternalHyperlink({link:node.link,children:runs})]:runs;
}
type NoteMap=Map<string,{id:number;type:string}>;
/** References tab state for the export in progress (notes, captions, cross-references, contents). */
let refExport:ReferenceExport=startReferenceExport(undefined,{},{},1,9360);
// ── Review: tracked changes and comments ──
type Revision={kind:'insert'|'delete';author:string;date:string};
/** Ids for revisions made in KaiWriter, above the ones derived from imported Word revisions' ids. */
let revisionId=2_100_000_000;
const trackedRevision=(n:SerializedNode):Revision=>({kind:n.type==='tracked-insert'?'insert':'delete',author:n.author||'Unknown',date:new Date(Number.isFinite(n.date)?n.date!:Date.now()).toISOString()});
/** A paragraph break added or removed while tracking: Word marks the paragraph mark itself. */
function paragraphMarkRevision(node:SerializedNode):Pick<IParagraphOptions,'run'>{
 const last=node.children?.[node.children.length-1];
 if(!last||(last.type!=='tracked-insert'&&last.type!=='tracked-delete')||!last.children?.some(c=>c.type==='para-mark'))return {};
 const {kind,...change}=trackedRevision(last);const mark={id:++revisionId,...change};
 return {run:kind==='insert'?{insertion:mark}:{deletion:mark}};
}
interface ExportComments{threads:Map<string,number[]>;remaining:Map<string,number>;started:Set<string>;unplaced:string[];
 options:Array<{id:number;author:string;initials:string;date:Date;children:Paragraph[];parentId?:number;resolved?:boolean}>}
let exportComments:ExportComments|null=null;
/** Comment threads as Word comments: replies and resolved state included. */
function prepareComments(root:SerializedNode|undefined,comments:DocumentComment[]):ExportComments|null{
 if(!comments.length)return null;
 const remaining=new Map<string,number>();
 const walk=(n:SerializedNode)=>{if(n.type==='mark')for(const id of n.ids??[])remaining.set(id,(remaining.get(id)??0)+1);n.children?.forEach(walk);};
 if(root)walk(root);
 const out:ExportComments={threads:new Map(),remaining,started:new Set(),unplaced:[],options:[]};let next=0;
 for(const t of buildThreads(comments)){
  const ids:number[]=[];
  for(const c of [t.root,...t.replies]){
   const id=next++;ids.push(id);const name=c.authorName||'KaiWriter';
   out.options.push({id,author:name,initials:name.split(/\s+/).map(w=>w[0]??'').join('').slice(0,3).toUpperCase()||'K',date:new Date(c.createdAt),
    children:(c.body||' ').split('\n').map(line=>new Paragraph({children:[new TextRun(line)]})),
    ...(c===t.root?(t.root.resolved?{resolved:true}:{}):{parentId:ids[0],...(t.root.resolved?{resolved:true}:{})})});
  }
  out.threads.set(t.root.id,ids);if(!remaining.has(t.root.id))out.unplaced.push(t.root.id);
 }
 return out;
}
const commentEnd=(ids:number[]):ParagraphChild[]=>[...ids.map(id=>new CommentRangeEnd(id)),...ids.map(id=>new TextRun({children:[new CommentReference(id)]}))];
/** A commented span: the comment's range starts at its first mark and ends after its last. */
function commentRuns(child:SerializedNode,inner:ParagraphChild[]):ParagraphChild[]{
 const c=exportComments;if(!c)return inner;
 const before:ParagraphChild[]=[],after:ParagraphChild[]=[];
 for(const id of (child.ids??[]).filter(id=>c.threads.has(id))){
  const wordIds=c.threads.get(id)!;
  if(!c.started.has(id)){c.started.add(id);before.push(...wordIds.map(w=>new CommentRangeStart(w)));}
  const left=(c.remaining.get(id)??1)-1;c.remaining.set(id,left);if(left===0)after.push(...commentEnd(wordIds));
 }
 return [...before,...inner,...after];
}
/** Comments on the whole document (no text left to anchor to): at the start of the first paragraph. */
function unplacedCommentRuns():ParagraphChild[]{
 const c=exportComments;if(!c?.unplaced.length)return [];
 const out=c.unplaced.flatMap(id=>{const w=c.threads.get(id)!;return [...w.map(x=>new CommentRangeStart(x)),...commentEnd(w)];});
 c.unplaced=[];return out;
}
/** While writing a link's text: Word's Hyperlink character style gives it the blue underline. */
let inLink=0;
/** Word equations (OMML) for this export: by LaTeX, and in the order they are written. */
let equationOmml=new Map<string,string>();
let equationXml:string[]=[];
const EQUATION_MARK='KWMATH';
const equationKey=(latex:string,display:boolean)=>`${display?'d':'i'}:${latex}`;
/** Converts every equation to Word's equation XML (KaTeX is loaded only when there are some). */
async function prepareEquations(root:SerializedNode|undefined):Promise<Map<string,string>>{
 const found:{latex:string;display:boolean}[]=[];
 const walk=(n:SerializedNode|undefined)=>{if(!n)return;const e=n as SerializedNode&{latex?:unknown;display?:unknown};if(n.type==='equation'&&typeof e.latex==='string'&&e.latex.trim())found.push({latex:e.latex,display:e.display===true});n.children?.forEach(walk);};
 walk(root);
 const out=new Map<string,string>();
 if(!found.length)return out;
 const katex=(await import('katex')).default;
 for(const {latex,display} of found){const key=equationKey(latex,display);if(out.has(key))continue;
  try{out.set(key,mathmlToOmml(katex.renderToString(latex,{output:'mathml',throwOnError:false,strict:'ignore',maxExpand:1000}),display));}catch{/* written as text */}}
 return out;
}
/** Swaps equation markers for Word equations. */
function applyEquations(xml:string,equations:string[]):string{
 if(!equations.length)return xml;
 return xml.replace(new RegExp(`<w:r>(?:(?!<w:r>)[\\s\\S])*?<w:t[^>]*>${EQUATION_MARK}(\\d+)</w:t></w:r>`,'g'),(whole,n:string)=>equations[Number(n)]??whole);
}
function textOptions(child:SerializedNode){
 const f=typeof child.format==='number'?child.format:0;const style=css(child.style);
 const fontSize=parseFloat(style['font-size']);
 return {...(inLink?{style:'Hyperlink'}:{}),text:child.text??'',bold:f&1?true:undefined,italics:f&2?true:undefined,strike:f&4?true:undefined,underline:f&8?{}:undefined,
  subScript:!!(f&32),superScript:!!(f&64),font:style['font-family']?.split(',')[0].replace(/["']/g,''),
  size:Number.isFinite(fontSize)?fontSize*(style['font-size'].endsWith('pt')?2:1.5):undefined,
  smallCaps:/small-caps/.test(style['font-variant']??'')||undefined,allCaps:/uppercase/.test(style['text-transform']??'')||undefined,
  characterSpacing:letterSpacingTwips(style['letter-spacing']),
  color:color(style.color),shading:color(style['background-color'])?{type:ShadingType.CLEAR,fill:color(style['background-color'])}:undefined};
}
async function inline(children:SerializedNode[]=[],notes:NoteMap=new Map(),tracked?:Revision):Promise<ParagraphChild[]> {
 const runs:ParagraphChild[]=[...unplacedCommentRuns()];
 for(const child of children) {
  if(child.type==='text') {
   const note=notes.get((child.$?.generatedReference??'').replace(/-ref$/,''));
   if(note&&child.$?.generatedReference?.endsWith('-ref')){runs.push(note.type==='footnote'?new FootnoteReferenceRun(note.id):new TextRun({children:[new EndnoteIdReference(note.id)]}));continue;}
   // A table formula: a real Word = field showing the current result (F9 in Word recalculates it).
   const formulaField=!tracked?normalizeFormulaField(child.$?.kwFormula):null;
   if(formulaField){runs.push(new SimpleField(wordFormulaInstruction(formulaField),child.text??''));continue;}
   if(tracked){const o={...textOptions(child),id:++revisionId,author:tracked.author,date:tracked.date};runs.push(tracked.kind==='insert'?new InsertedTextRun(o):new DeletedTextRun(o));continue;}
   const f=typeof child.format==='number'?child.format:0;const style=css(child.style);
   const fontSize=parseFloat(style['font-size']);
   const revision=child.$?.wordRevision;
   const options={...(inLink?{style:'Hyperlink'}:{}),text:child.text??'',bold:f&1?true:undefined,italics:f&2?true:undefined,strike:f&4?true:undefined,underline:f&8?{}:undefined,
    subScript:!!(f&32),superScript:!!(f&64),font:style['font-family']?.split(',')[0].replace(/["']/g,''),
    size:Number.isFinite(fontSize)?fontSize*(style['font-size'].endsWith('pt')?2:1.5):undefined,
    smallCaps:/small-caps/.test(style['font-variant']??'')||undefined,allCaps:/uppercase/.test(style['text-transform']??'')||undefined,
    characterSpacing:letterSpacingTwips(style['letter-spacing']),
    color:color(style.color),shading:color(style['background-color'])?{type:ShadingType.CLEAR,fill:color(style['background-color'])}:undefined};
   const attributes=revision?{id:Array.from(revision.id).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0)%2147483647,author:revision.author,date:Number.isNaN(Date.parse(revision.date))?'1970-01-01T00:00:00Z':revision.date}:null;
   runs.push(revision&&attributes?(revision.kind==='insert'?new InsertedTextRun({...options,...attributes}):new DeletedTextRun({...options,...attributes})):new TextRun(options));
  } else if(['bookmark','note','caption-number','cross-ref'].includes(child.type)) runs.push(...referenceRuns(refExport,child as RefNode)??[]);
  else if(child.type==='tracked-insert'||child.type==='tracked-delete') runs.push(...await inline(child.children,notes,trackedRevision(child)));
  else if(child.type==='tracked-format') {
   // Word records the old formatting on each run (a formatting revision).
   const change={author:child.author||'Unknown',date:new Date(Number.isFinite(child.date)?child.date!:Date.now()).toISOString()};
   for(const inner of child.children??[]){
    if(inner.type!=='text'||tracked){runs.push(...await inline([inner],notes,tracked));continue;}
    const {text:_old,...before}=textOptions({...inner,format:child.oldFormat??0,style:child.oldStyle??''});void _old;
    runs.push(new TextRun({...textOptions(inner),revision:{id:++revisionId,...change,...before}}));
   }
  }
  else if(child.type==='mark') runs.push(...commentRuns(child,await inline(child.children,notes,tracked)));
  else if(child.type==='equation'){
   const e=child as SerializedNode&{latex?:unknown;display?:unknown};const latex=typeof e.latex==='string'?e.latex:'';
   const omml=equationOmml.get(equationKey(latex,e.display===true));
   if(omml){equationXml.push(omml);runs.push(new TextRun(`${EQUATION_MARK}${equationXml.length-1}`));}
   else if(latex)runs.push(new TextRun({text:latex,font:'Cambria Math'}));
  }
  else if(child.type==='para-mark') continue;
  else if(child.type==='tab') runs.push(new TextRun({...textOptions(child),text:undefined,children:[new Tab()]}));
  else if(child.type==='linebreak') runs.push(tracked?(tracked.kind==='insert'?new InsertedTextRun({break:1,id:++revisionId,author:tracked.author,date:tracked.date}):new DeletedTextRun({break:1,id:++revisionId,author:tracked.author,date:tracked.date})):new TextRun({break:1}));
  else if(child.type==='image') runs.push(...(inLink?await imageRuns(child):await linkedImageRuns(child)));
  else if(child.type==='link'||child.type==='autolink') {
   const linked=/^(https?:|mailto:|tel:)/i.test(child.url??'')||/^#[A-Za-z][\w-]{0,39}$/.test(child.url??'');
   if(linked)inLink++;
   let content:ParagraphChild[];
   try{content=await inline(child.children,notes,tracked);}finally{if(linked)inLink--;}
   if(/^(https?:|mailto:|tel:)/i.test(child.url??'')) runs.push(new ExternalHyperlink({link:child.url!,children:content}));
   // A link to a heading in this document jumps to that heading's bookmark in Word.
   else if(/^#[A-Za-z][\w-]{0,39}$/.test(child.url??'')) runs.push(new InternalHyperlink({anchor:wordBookmarkName(child.url!.slice(1)),children:content}));
   else runs.push(...content);
  } else runs.push(...await inline(child.children,notes,tracked));
 }
 return runs;
}
/** Layout ▸ Breaks ▸ Column: the paragraph starts at the top of the next column. */
function columnBreakRun(node:SerializedNode):TextRun[]{return css(node.$?.paragraphStyle??node.style)['--kw-column-break']?[new TextRun({children:[new ColumnBreak()]})]:[];}
/** A paragraph in a named style: only its own direct formatting, so the style's spacing and alignment show. */
function styledParagraphOptions(node:SerializedNode,style:string):IParagraphOptions {
 const own=paragraphOptions(node);
 const keys=Object.keys(css(node.$?.paragraphStyle||node.style||''));
 const has=(...names:string[])=>names.some(k=>keys.includes(k));
 return {style,bidirectional:own.bidirectional,
  ...(node.format?{alignment:own.alignment}:{}),
  ...(has('margin-left','margin-right','text-indent')||node.indent?{indent:own.indent}:{}),
  ...(has('margin-top','margin-bottom','line-height')?{spacing:own.spacing}:{}),
  ...(own.tabStops?{tabStops:own.tabStops}:{})};
}
function paragraphOptions(node:SerializedNode):IParagraphOptions {
 const style=css(node.$?.paragraphStyle??node.style);const px=(key:string)=>Math.round((parseFloat(style[key])||0)*15);
 const line=parseFloat(style['line-height']);
 return {alignment:alignmentFromFormat(node.format),bidirectional:node.direction==='rtl',
 indent:{left:px('margin-left')+(node.indent??0)*720,right:px('margin-right'),firstLine:Math.max(0,px('text-indent')),hanging:Math.max(0,-px('text-indent'))},
 spacing:{before:px('margin-top'),after:px('margin-bottom'),line:Number.isFinite(line)?Math.round(line*240):undefined},
 ...tabStopsOf(style['--kw-tabs'])};
}
/** Ruler tab stops (px from the left margin) as Word tab stops (twips, also from the margin). */
function tabStopsOf(value:string|undefined):Pick<IParagraphOptions,'tabStops'>{
 const tabs=parseTabs(value);
 return tabs.length?{tabStops:tabs.map(t=>({type:TAB_TYPES[t.align],position:Math.round(t.position*15),...(t.leader&&t.leader!=='none'?{leader:TAB_LEADERS[t.leader]}:{})}))}:{};
}
const TAB_TYPES={left:TabStopType.LEFT,center:TabStopType.CENTER,right:TabStopType.RIGHT,decimal:TabStopType.DECIMAL} as const;
const TAB_LEADERS={dot:LeaderType.DOT,hyphen:LeaderType.HYPHEN,underscore:LeaderType.UNDERSCORE} as const;
/** Letter spacing as Word twips (1/20 pt). */
function letterSpacingTwips(v:string|undefined):number|undefined{if(!v||v==='normal')return undefined;const n=parseFloat(v);if(!Number.isFinite(n)||n===0)return undefined;return Math.round((v.endsWith('pt')?n:v.endsWith('em')?n*12:n*.75)*20);}
const DOCX_FORMATS={decimal:LevelFormat.DECIMAL,lowerLetter:LevelFormat.LOWER_LETTER,upperLetter:LevelFormat.UPPER_LETTER,lowerRoman:LevelFormat.LOWER_ROMAN,upperRoman:LevelFormat.UPPER_ROMAN,bullet:LevelFormat.BULLET} as const;
/** Word numbering for each list in the export: its own format per level, starting where it starts. */
let listConfigs:{reference:string;levels:{level:number;format:(typeof LevelFormat)[keyof typeof LevelFormat];text:string;start:number;alignment:typeof AlignmentType.START;style:{paragraph:{indent:{left:number;hanging:number}}}}[]}[]=[];
function listReference(top:SerializedNode):string{
 const reference=`kw-list-${listConfigs.length+1}`;
 listConfigs.push({reference,levels:listLevels(top as unknown as SavedList).map(({level,style,start})=>({level,format:DOCX_FORMATS[style.docxFormat],text:style.docxText(level),start,alignment:AlignmentType.START,style:{paragraph:{indent:{left:720*(level+1),hanging:360}}}}))});
 return reference;
}
/** Where each cell sits in the table grid, allowing for merged cells. */
function tableGrid(table:SerializedNode):Array<{cell:SerializedNode;row:number;col:number;colSpan:number}> {
 const taken=new Set<string>();
 const out:Array<{cell:SerializedNode;row:number;col:number;colSpan:number}>=[];
 (table.children??[]).forEach((row,r)=>{
  let c=0;
  for(const cell of row.children??[]) {
   while(taken.has(`${r},${c}`))c++;
   const cs=cell.colSpan??1, rs=cell.rowSpan??1;
   for(let i=0;i<rs;i++)for(let j=0;j<cs;j++)taken.add(`${r+i},${c+j}`);
   out.push({cell,row:r,col:c,colSpan:cs});
   c+=cs;
  }
 });
 return out;
}

/** Word border for a cell side (size in eighths of a point). */
function wordBorder(b:CellBorderSide|null) {
 if(!b||b.width<=0||b.style==='none')return {style:BorderStyle.NONE,size:0,color:'auto'};
 const style=b.style==='dashed'?BorderStyle.DASHED:b.style==='dotted'?BorderStyle.DOTTED:b.style==='double'?BorderStyle.DOUBLE:BorderStyle.SINGLE;
 return {style,size:Math.max(2,Math.min(96,Math.round(b.width*6))),color:/^#[0-9a-f]{6}$/i.test(b.color)?b.color.slice(1).toUpperCase():'auto'};
}

/** A table style's bold or coloured text (a header row, say), written onto the cell's text. */
function styleCellText(nodes:SerializedNode[],bold:boolean,colour:string|null):SerializedNode[] {
 if(!bold&&!colour)return nodes;
 return nodes.map(n=>{
  if(n.type==='text'){
   const format=typeof n.format==='number'?n.format:0;
   const style=n.style??'';
   return {...n,format:bold?format|1:format,style:colour&&!/(^|;)\s*color\s*:/.test(style)?`${style}${style&&!style.trim().endsWith(';')?';':''}color: ${colour};`:style};
  }
  return n.children?{...n,children:styleCellText(n.children,bold,colour)}:n;
 });
}

/** Each body table cell's diagonal lines, in the order Word's XML lists the cells (null = none). */
function cellDiagonals(root:SerializedNode|undefined,notes:NoteMap):Array<string|null> {
 const out:Array<string|null>=[];
 const walk=(n:SerializedNode)=>{
  if(n.type==='tablecell'){
   const b=cellBordersFromJson(n as {$?:Record<string,unknown>});
   const xml=(['diagDown','diagUp'] as const).map(k=>{const w=wordBorder(b[k]??null);return b[k]&&w.style!==BorderStyle.NONE?`<w:${k==='diagDown'?'tl2br':'tr2bl'} w:val="${w.style}" w:color="${w.color}" w:sz="${w.size}"/>`:'';}).join('');
   out.push(xml||null);
  }
  for(const c of n.children??[])walk(c);
 };
 for(const n of root?.children??[]) if(!notes.has(n.$?.generatedReference??''))walk(n);
 return out;
}

/** Word's diagonal cell borders (w:tl2br, w:tr2bl), which the docx library can't write, added to each cell's w:tcBorders. */
export function applyDiagonals(xml:string,diagonals:Array<string|null>):string {
 const all=[...xml.matchAll(/<w:tc>|<w:tc\s[^>]*>/g)].map(m=>m.index??0);
 // A vertically merged cell is written as a first cell plus a "continue" cell in each row below;
 // only the first one is a cell of the editor's table, so the continue cells are skipped.
 const starts=all.filter(i=>{const pr=xml.indexOf('</w:tcPr>',i);return !/<w:vMerge w:val="continue"\/>/.test(xml.slice(i,pr<0?i:pr));});
 if(starts.length!==diagonals.length)return xml;
 let out='';let from=0;
 starts.forEach((start,i)=>{
  const extra=diagonals[i];
  if(!extra)return;
  const end=xml.indexOf('</w:tcBorders>',start);
  const next=all.find(j=>j>start)??xml.length;
  if(end<0||end>next)return;
  out+=xml.slice(from,end)+extra;from=end;
 });
 return out+xml.slice(from);
}

async function blocks(nodes:SerializedNode[],level=0,notes:NoteMap=new Map(),listRef?:string):Promise<(Paragraph|Table)[]> {
 const result:(Paragraph|Table)[]=[];
 for(const node of nodes) {
  if(notes.has(node.$?.generatedReference??''))continue;
  if(['paragraph','heading','quote','listitem'].includes(node.type)) {
   const heading=node.type==='heading'?({h1:HeadingLevel.HEADING_1,h2:HeadingLevel.HEADING_2,h3:HeadingLevel.HEADING_3,h4:HeadingLevel.HEADING_4,h5:HeadingLevel.HEADING_5,h6:HeadingLevel.HEADING_6}[node.tag??'h1']):undefined;
   const named=typeof node.$?.kwStyle==='string'?node.$.kwStyle:node.type==='quote'?'Quote':undefined;
   result.push(new Paragraph({...(named?styledParagraphOptions(node,named):{...paragraphOptions(node),heading}),...paragraphMarkRevision(node),children:[...columnBreakRun(node),...(node.type==='heading'?headingWrapped:captionWrapped)(node as RefNode,await inline(node.children,notes))]}));
   result.push(...captionParagraphs(node.children));
  } else if(node.type==='toc') {
   result.push(...tocParagraphs(refExport,node as RefNode));
  } else if(node.type==='list') {
   const ref=listRef??(node.listType==='check'?'':listReference(node));
   for(const item of node.children??[]) {
    const content=(item.children??[]).filter(c=>c.type!=='list');
    const checked=node.listType==='check'?[new TextRun(item.checked?'☑ ':'☐ ')]:[];
    result.push(new Paragraph({...paragraphOptions(item),...paragraphMarkRevision(item),children:[...checked,...await inline(content,notes)],
      ...(node.listType==='check'||!ref?{}:{numbering:{reference:ref,level:Math.min(level,8)}})}));
    result.push(...await blocks((item.children??[]).filter(c=>c.type==='list'),level+1,notes,ref||undefined));
   }
  } else if(node.type==='table') {
   const rows:TableRow[]=[];
   // The same look as on screen: table style, banding, the cells' own shading and borders.
   const design=designFromJson(node as {$?:Record<string,unknown>});
   const positions=tableGrid(node);
   const rowCount=(node.children??[]).length;
   const colCount=Math.max(1,...positions.map(p=>p.col+p.colSpan));
   for(const [r,row] of (node.children??[]).entries()) {
    const cells:TableCell[]=[];
    for(const cell of row.children??[]) {
     const pos=positions.find(p=>p.cell===cell);
     const look=cellLook(design,{row:pos?.row??r,col:pos?.col??0,rowSpan:cell.rowSpan??1,colSpan:cell.colSpan??1,rows:rowCount,cols:colCount},
      {backgroundColor:cell.backgroundColor,borders:cellBordersFromJson(cell as {$?:Record<string,unknown>}),isHeader:!!cell.headerState});
     const fill=color(look.fill??undefined);
     const textColour=look.color??(fill?contrastText(`#${fill}`):null);
     const content=await blocks(styleCellText(cell.children??[],look.bold,textColour&&textColour!=='#000000'?textColour:null),0,notes);
     const dir=cellTextDirFromJson(cell as {$?:Record<string,unknown>});
     const valign=(cell as {verticalAlign?:string}).verticalAlign;
     cells.push(new TableCell({children:content.length?content:[new Paragraph('')],columnSpan:cell.colSpan,rowSpan:cell.rowSpan,
      shading:fill?{type:ShadingType.CLEAR,fill,color:'auto'}:undefined,
      borders:{top:wordBorder(look.borders.top),bottom:wordBorder(look.borders.bottom),left:wordBorder(look.borders.left),right:wordBorder(look.borders.right)},
      ...(valign==='middle'?{verticalAlign:VerticalAlignTable.CENTER}:valign==='bottom'?{verticalAlign:VerticalAlignTable.BOTTOM}:{}),
      ...(dir?{textDirection:dir==='tbrl'?TextDirection.TOP_TO_BOTTOM_RIGHT_TO_LEFT:TextDirection.BOTTOM_TO_TOP_LEFT_TO_RIGHT}:{})}));
    }
    const header=design?design.headerRow&&design.repeatHeader&&r===0:(row.children??[]).every(c=>!!c.headerState);
    rows.push(new TableRow({children:cells,tableHeader:header,cantSplit:rowCantSplitFromJson(row as {$?:Record<string,unknown>})||undefined}));
   }
   const cellMargins=marginsFromJson(node as {$?:Record<string,unknown>});
   // A table moved to the centre or right keeps its own width there, as in Word.
   const tableAlign=node.format==='center'?AlignmentType.CENTER:node.format==='right'?AlignmentType.RIGHT:undefined;
   const ownWidth=tableAlign&&node.colWidths?.length?Math.round(node.colWidths.reduce((a,b)=>a+b,0)*15):0;
   // An indent from the left (dragging the table's left edge) also keeps the table's own width.
   const indent=tableAlign?0:indentOfJson(node as {$?:Record<string,unknown>});
   const fixedWidth=(tableAlign||indent)&&node.colWidths?.length?Math.round(node.colWidths.reduce((a,b)=>a+b,0)*15):ownWidth;
   result.push(new Table({rows,width:fixedWidth?{size:fixedWidth,type:WidthType.DXA}:{size:100,type:WidthType.PERCENTAGE},layout:TableLayoutType.FIXED,columnWidths:node.colWidths?.map(w=>Math.round(w*15)),...(tableAlign?{alignment:tableAlign}:{}),...(indent?{indent:{size:indent*15,type:WidthType.DXA}}:{}),...(cellMargins?{margins:{marginUnitType:WidthType.DXA,top:Math.round(cellMargins.top*15),bottom:Math.round(cellMargins.bottom*15),left:Math.round(cellMargins.left*15),right:Math.round(cellMargins.right*15)}}:{})}));
  } else if(node.type==='pagebreak') result.push(new Paragraph({children:[new PageBreak()]}));
  // Word's border line: an empty paragraph with a bottom border.
  else if(node.type==='horizontalrule') result.push(new Paragraph({children:[],border:{bottom:{style:BorderStyle.SINGLE,size:6,color:'auto',space:1}}}));
  else if(node.type==='image') result.push(new Paragraph({children:await linkedImageRuns(node)}),...captionParagraphs([node]));
  else result.push(...await blocks(node.children??[],level,notes));
 }
 return result;
}
function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function hexColor(color?: string): string | undefined {
  if (!color) return undefined;
  return color.replace('#', '').toUpperCase();
}

/**
 * The picture type Word should be told for a header logo, from the data itself. Word cannot show
 * WebP or SVG, so those are converted to PNG before export (see `wordReadyLogo`); anything else
 * that is not PNG, JPEG or GIF is left out rather than written as a broken picture.
 */
export function logoPictureType(dataUrl: string): 'png' | 'jpg' | 'gif' | null {
  const m = /^data:image\/(png|jpe?g|gif);base64,/i.exec(dataUrl);
  if (!m) return null;
  const t = m[1].toLowerCase();
  return t === 'png' ? 'png' : t === 'gif' ? 'gif' : 'jpg';
}

/** A WebP or SVG logo redrawn as PNG in the browser, so Word shows it; other logos unchanged. */
async function wordReadyLogo(branding: DocumentBranding): Promise<DocumentBranding> {
  const src = branding.logoDataUrl;
  if (!src || logoPictureType(src) || !/^data:image\/(webp|svg\+xml)[;,]/i.test(src) || typeof Image === 'undefined' || typeof document === 'undefined') return branding;
  try {
    const image = new Image(); image.src = src; await image.decode();
    const w = image.naturalWidth || 600, h = image.naturalHeight || 200;
    const scale = Math.min(1, 900 / w);
    const canvas = document.createElement('canvas'); canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    const context = canvas.getContext('2d'); if (!context) return branding;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { ...branding, logoDataUrl: canvas.toDataURL('image/png') };
  } catch { return branding; }
}

export function buildBrandingHeader(branding: DocumentBranding): Header {
  const runs: (TextRun | ImageRun)[] = [];
  const logoType = branding.logoDataUrl ? logoPictureType(branding.logoDataUrl) : null;
  if (branding.logoDataUrl && logoType) {
    try {
      const data = dataUrlToUint8Array(branding.logoDataUrl);
      runs.push(
        new ImageRun({
          type: logoType,
          data,
          // Keeps the logo's own shape: a wide logo stays wide, a square one square.
          transformation: fitLogo(imageSize(data)),
          ...(branding.logoIncludesName && branding.companyName ? { altText: { title: branding.companyName, description: branding.companyName, name: 'Logo' } } : {}),
        }),
      );
    } catch {
      // skip invalid logo data
    }
  }
  const name = logoType ? brandNameToShow(branding) : branding.companyName?.trim() ?? '';
  if (name) {
    runs.push(
      new TextRun({
        text: runs.length ? `  ${name}` : name,
        bold: true,
        size: 28,
        color: hexColor(branding.primaryColor),
      }),
    );
  }
  return new Header({
    children: [new Paragraph({ children: runs.length ? runs : [new TextRun('')] })],
  });
}

function buildBrandingFooter(branding: DocumentBranding): Footer | undefined {
  if (!branding.headerText?.trim()) return undefined;
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: branding.headerText,
            size: 18,
            color: hexColor(branding.primaryColor),
          }),
        ],
      }),
    ],
  });
}


const PAGE_BORDER_STYLES:Record<PageBorderStyle,(typeof BorderStyle)[keyof typeof BorderStyle]>={single:BorderStyle.SINGLE,double:BorderStyle.DOUBLE,dashed:BorderStyle.DASHED,dotted:BorderStyle.DOTTED};
const xmlEscape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export interface TextWatermark {text:string;layout?:'diagonal'|'horizontal';color?:string}
/** Word's own VML for a text watermark ("PowerPlusWaterMarkObject"), sized to the text width. */
export function textWatermarkVml(watermark:TextWatermark,contentWidthPt:number,index:number):string {
 const text=watermark.text.trim();
 const diagonal=watermark.layout!=='horizontal';
 const width=Math.round(contentWidthPt);
 const height=Math.round(width/Math.max(2.5,text.length*0.62));
 const color=xmlEscape(watermark.color??'#c0c0c0');
 return '<w:r><w:rPr><w:noProof/></w:rPr><w:pict>'
  +'<v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e">'
  +'<v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/><v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/><v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/><v:f eqn="mid @5 @6"/><v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/><v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/></v:formulas>'
  +'<v:path textpathok="t" o:connecttype="custom" o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/>'
  +'<v:textpath on="t" fitshape="t"/><v:handles><v:h position="#0,bottomRight" xrange="6629,14971"/></v:handles><o:lock v:ext="edit" text="t" shapetype="t"/></v:shapetype>'
  +`<v:shape id="PowerPlusWaterMarkObject${index}" o:spid="_x0000_s${2049+index}" type="#_x0000_t136" `
  +`style="position:absolute;margin-left:0;margin-top:0;width:${width}pt;height:${height}pt;${diagonal?'rotation:315;':''}z-index:-251657216;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin" `
  +`o:allowincell="f" fillcolor="${color}" stroked="f"><v:fill opacity=".5"/><v:textpath style="font-family:&quot;Calibri&quot;;font-size:1pt" string="${xmlEscape(text)}"/></v:shape>`
  +'</w:pict></w:r>';
}
const VML_NAMESPACES:Record<string,string>={'xmlns:v':'urn:schemas-microsoft-com:vml','xmlns:o':'urn:schemas-microsoft-com:office:office'};
/** Put a text watermark into every header part of a finished .docx. */
export async function addTextWatermark(blob:Blob,watermark:TextWatermark,contentWidthPt:number):Promise<Blob> {
 const JSZip=(await import('jszip')).default;
 const zip=await JSZip.loadAsync(blob);
 const headers=Object.keys(zip.files).filter(name=>/^word\/header\d+\.xml$/.test(name)).sort();
 let index=0;
 for(const name of headers){
  let xml=await zip.file(name)!.async('string');
  const rootMatch=xml.match(/<w:hdr\b[^>]*>/);
  if(!rootMatch)continue;
  let rootTag=rootMatch[0];
  for(const [ns,uri] of Object.entries(VML_NAMESPACES))if(!rootTag.includes(`${ns}=`))rootTag=rootTag.replace(/>$/,` ${ns}="${uri}">`);
  xml=xml.replace(rootMatch[0],rootTag);
  index+=1;
  const run=textWatermarkVml(watermark,contentWidthPt,index);
  const lastP=xml.lastIndexOf('</w:p>');
  xml=lastP>=0?xml.slice(0,lastP)+run+xml.slice(lastP):xml.replace('</w:hdr>',`<w:p>${run}</w:p></w:hdr>`);
  zip.file(name,xml);
 }
 return zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}

/** Word styles: the app's default look, plus the document's changed and custom styles. */
function documentStylesFor(root:SerializedNode|undefined,layout:PageLayout){
 const base={run:{font:layout.designFont??'Arial',size:22},paragraph:{spacing:{after:120}}};
 const saved=parseSavedStyles(root?.$?.kwStyles);
 // Always write the styles Word's blank document lacks (Quote, Caption…), so a quote or
 // caption keeps its style when the file is opened again, even with no saved styles.
 const own=docxStyles(saved??null) as {default:Record<string,{run?:object;paragraph?:object}>;paragraphStyles:unknown[]};
 const doc=own.default.document;
 return {...own,default:{...own.default,document:{run:{...base.run,...doc?.run},paragraph:{...base.paragraph,...doc?.paragraph}}}} as unknown as import('docx').IStylesOptions;
}
/** Header and footer text as runs: {page} and {pages} become Word page-number fields. */
/** Header and footer text as Word runs: {page}, {pages}, {title} and {date} become fields, tabs become tab characters. */
function fieldRuns(text:string,title=''):ParagraphChild[]{
 return text.split(/(\{pages?\}|\{title\}|\{date\}|\t)/).filter(Boolean).map(part=>part==='{page}'?new TextRun({children:[PageNumber.CURRENT]}):part==='{pages}'?new TextRun({children:[PageNumber.TOTAL_PAGES]}):part==='{title}'?new SimpleField('TITLE',title):part==='{date}'?new SimpleField('DATE \\@ "dd/MM/yyyy"',todayText()):part==='\t'?new TextRun({children:[new Tab()]}):new TextRun(part));
}
/** A header or footer line, with Word's centre and right tab stops for the centre and right parts. */
function headerFooterParagraph(text:string,title:string,widthTwips:number):Paragraph{
 return new Paragraph({tabStops:[{type:TabStopType.CENTER,position:Math.round(widthTwips/2)},{type:TabStopType.RIGHT,position:Math.round(widthTwips)}],children:fieldRuns(text,title)});
}
/** One Word section: its page size, margins, columns, header, footer and numbering. */
function sectionOptions(l:SectionLayout,start:'nextPage'|'continuous'|undefined,children:Awaited<ReturnType<typeof blocks>>,{border,branding,watermarkText,title}:{border:import('docx').IBorderOptions|undefined;branding:DocumentBranding|null|undefined;watermarkText:string|undefined;title:string}){
 const {width,height,margins}=pageDimensions(l);
 const textWidth=Math.max(720,(l.orientation==='Landscape'?height:width)-margins.left-margins.right);
 const main=pageHeaderFooter(l,false);
 const first=l.differentFirstPage?pageHeaderFooter(l,true):null;
 const even=l.differentOddEven?pageHeaderFooter(l,false,2):null;
 const para=(t:string)=>headerFooterParagraph(t,title,textWidth);
 return {properties:{...(start?{type:start==='continuous'?SectionType.CONTINUOUS:SectionType.NEXT_PAGE}:{}),column:{count:Math.min(3,Math.max(1,l.columns??1)),space:720},page:{borders:border?{pageBorderTop:border,pageBorderRight:border,pageBorderBottom:border,pageBorderLeft:border}:undefined,size:l.orientation==='Landscape'?{width:height,height:width,orientation:PageOrientation.LANDSCAPE}:{width,height,orientation:PageOrientation.PORTRAIT},margin:{top:margins.top,bottom:margins.bottom,left:margins.left,right:margins.right},...(l.pageNumberStart!==undefined?{pageNumbers:{start:l.pageNumberStart,...(l.pageNumberFormat&&l.pageNumberFormat!=='decimal'?{formatType:l.pageNumberFormat}:{})}}:{})},
   ...(l.lineNumbers?{lineNumbers:{countBy:1,restart:l.lineNumbers==='page'?LineNumberRestartFormat.NEW_PAGE:LineNumberRestartFormat.CONTINUOUS}}:{}),...(first?{titlePage:true}:{})},
   headers:(()=>{const def=main.header?new Header({children:[para(main.header)]}):branding&&hasBranding(branding)?buildBrandingHeader(branding):watermarkText||first?new Header({children:[new Paragraph('')]}):undefined;return def||first||even?{...(def?{default:def}:{}),...(first?{first:new Header({children:[first.header?para(first.header):new Paragraph('')]})}:{}),...(even?{even:new Header({children:[even.header?para(even.header):new Paragraph('')]})}:{})}:undefined;})(),
   footers:(()=>{const def=main.footer?new Footer({children:[para(main.footer)]}):branding&&hasBranding(branding)?buildBrandingFooter(branding):first?new Footer({children:[new Paragraph('')]}):undefined;return def||first||even?{...(def?{default:def}:{}),...(first?{first:new Footer({children:[first.footer?para(first.footer):new Paragraph('')]})}:{}),...(even?{even:new Footer({children:[even.footer?para(even.footer):new Paragraph('')]})}:{})}:undefined;})(),
   children:children.length?children:[new Paragraph('')]};
}
export async function lexicalToDocxBlob(editorStateJson: unknown, title='Document', branding?:DocumentBranding|null, layout:PageLayout=DEFAULT_PAGE_LAYOUT, extras:{comments?:DocumentComment[]}={}):Promise<Blob> {
 if(branding)branding=await wordReadyLogo(branding);
 const root=(editorStateJson as {root?:SerializedNode}).root;
 exportComments=prepareComments(root,extras.comments??[]);
 const refs=new Set<string>();const collect=(n:SerializedNode)=>{if(n.$?.generatedReference?.endsWith('-ref'))refs.add(n.$.generatedReference.replace(/-ref$/,''));for(const c of n.children??[])collect(c);};if(root)collect(root);
 const notes:NoteMap=new Map();const footnotes:Record<string,{children:Paragraph[]}>={};const endnotes:Record<string,{children:Paragraph[]}>={};
 const plain=(n:SerializedNode):string=>(n.text??'')+(n.children??[]).map(plain).join('');
 for(const node of root?.children??[]){const key=node.$?.generatedReference??'';const m=key.match(/^(footnote|endnote)-(\d+)$/);if(m&&refs.has(key)){const id=Number(m[2]);notes.set(key,{id,type:m[1]});(m[1]==='footnote'?footnotes:endnotes)[String(id)]={children:[new Paragraph(plain(node).replace(/^(Footnote|Endnote) \d+:\s*/,''))]};}}
 listConfigs=[];figureNumber=0;
 equationOmml=await prepareEquations(root);equationXml=[];
 const firstFree=Math.max(0,...Array.from(notes.values(),n=>n.id))+1;
 const {width,margins}=pageDimensions(layout);
 const columnCount=Math.min(3,Math.max(1,layout.columns??1));
 refExport=startReferenceExport(root as RefNode|undefined,footnotes,endnotes,firstFree,Math.round((width-margins.left-margins.right-(columnCount-1)*720)/columnCount));
 // Sections: the blocks between section breaks, each with its own page setup.
 const groups:SerializedNode[][]=[[]];const breaks:SectionBreakInfo[]=[];
 for(const node of root?.children??[]){if(node.type==='sectionbreak'){const n=node as SerializedNode&{start?:unknown;settings?:unknown};breaks.push({start:normalizeSectionStart(n.start),settings:normalizeSectionSettings(n.settings)});groups.push([]);}else groups[groups.length-1].push(node);}
 const layouts=sectionLayouts(layout,breaks);
 const sectionChildren:Awaited<ReturnType<typeof blocks>>[]=[];
 for(const group of groups)sectionChildren.push(await blocks(group,0,notes));
 const frame=boundaryDesign(layout.boundaryDesign);
 const pageBorder=pageBorderOf(layout);
 const watermarkText=layout.watermark?.trim();
 const border=layout.printBoundary?{style:frame.style==='double'?BorderStyle.DOUBLE:frame.style==='dashed'?BorderStyle.DASHED:BorderStyle.SINGLE,color:frame.color.slice(1),size:Math.round(boundaryThickness(layout.boundaryThickness)*8),space:20}:pageBorder?{style:PAGE_BORDER_STYLES[pageBorder.style],color:pageBorder.color.slice(1).toUpperCase(),size:Math.max(2,Math.min(96,Math.round(pageBorder.width*8))),space:20}:undefined;
 const doc=new Document({title,creator:'KaiWriter',...(layout.differentOddEven?{evenAndOddHeaderAndFooters:true}:{}),...(refExport.hasFields?{features:{updateFields:true}}:{}),...(layout.hyphenation?{hyphenation:{autoHyphenation:true}}:{}),footnotes,endnotes,...(exportComments?{comments:{children:exportComments.options}}:{}),background:layout.pageColor?{color:layout.pageColor.slice(1)}:undefined,
  styles:documentStylesFor(root,layout),
  numbering:{config:[{reference:'kw-numbered',levels:Array.from({length:9},(_,level)=>({level,format:LevelFormat.DECIMAL,text:`%${level+1}.`,alignment:AlignmentType.START}))},...listConfigs]},
  sections:layouts.map((l,k)=>sectionOptions(l,k===0?undefined:breaks[k-1].start,sectionChildren[k],{border,branding,watermarkText,title}))});
 let blob=await Packer.toBlob(doc);
 const diagonals=cellDiagonals(root,notes);
 if(diagonals.some(Boolean)){const JSZip=(await import('jszip')).default;const zip=await JSZip.loadAsync(blob);const f=zip.file('word/document.xml');if(f){zip.file('word/document.xml',applyDiagonals(await f.async('string'),diagonals));blob=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});}}
 if(equationXml.length){const JSZip=(await import('jszip')).default;const zip=await JSZip.loadAsync(blob);const f=zip.file('word/document.xml');if(f){let xml=applyEquations(await f.async('string'),equationXml);const open=xml.match(/<w:document\b[^>]*>/);if(open&&!open[0].includes('xmlns:m='))xml=xml.replace(open[0],open[0].replace(/>$/,' xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">'));zip.file('word/document.xml',xml);blob=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});}}
 // Bookmarks need their own ids, and the contents a real Word field.
 if(/"type":"(toc|bookmark|note|caption-number|cross-ref)"|"kwAnchor"/.test(JSON.stringify(root??{})))blob=await finishReferences(blob);
 // Word keeps its watermark as a shape in the page header.
 if(watermarkText)blob=await addTextWatermark(blob,{text:watermarkText,layout:layout.watermarkLayout,color:layout.watermarkColor},(width-margins.left-margins.right)/20);
 return blob;
}
