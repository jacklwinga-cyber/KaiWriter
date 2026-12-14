import { normalizeHeaderFooterExtras, type PageNumberFormat } from './headerFooter';
import {FONT_CATALOG} from './fonts';
import {boundaryDesign,boundaryThickness} from './pageBoundary';
import type {CitationSource} from './documentTools';
export interface PageLayout { pageSize: string; orientation: string; margins: string; columns?:number;headerText?:string;footerText?:string;showPageNumbers?:boolean;/** First page number (Word's "Start at"); 1 when absent. */pageNumberStart?:number;differentFirstPage?:boolean;firstHeaderText?:string;firstFooterText?:string;pageNumberFormat?:PageNumberFormat;differentOddEven?:boolean;evenHeaderText?:string;evenFooterText?:string; designFont?:string;accentColor?:string;pageColor?:string;pageBorder?:boolean;pageBorderStyle?:PageBorderStyle;pageBorderWidth?:number;pageBorderColor?:string;printBoundary?:boolean;boundaryDesign?:string;boundaryThickness?:number;watermark?:string;watermarkLayout?:'diagonal'|'horizontal';watermarkColor?:string;customMargins?:PageMargins;lineNumbers?:LineNumbering;hyphenation?:boolean;citationStyle?:string;sources?:CitationSource[];indexEntries?:string[]; }
export type PageBorderStyle='single'|'double'|'dashed'|'dotted';
/** Page border widths offered, in points (as Word's Borders and Shading box). */
export const PAGE_BORDER_WIDTHS=[0.5,0.75,1,1.5,2.25,3,4.5,6];
/** The page border to draw, or undefined when it is off. Older documents only stored on/off and used the accent colour. */
export function pageBorderOf(layout:Pick<PageLayout,'pageBorder'|'pageBorderStyle'|'pageBorderWidth'|'pageBorderColor'|'accentColor'>):{style:PageBorderStyle;width:number;color:string}|undefined{
 if(!layout.pageBorder)return undefined;
 return {style:layout.pageBorderStyle??'single',width:layout.pageBorderWidth??1.5,color:layout.pageBorderColor??layout.accentColor??'#164e63'};
}
export const DEFAULT_PAGE_LAYOUT: PageLayout = {pageSize: 'A4', orientation: 'Portrait', margins: 'Normal'};
/** Page margins in twips (1/1440 inch). */
export interface PageMargins { top:number; right:number; bottom:number; left:number }
export type LineNumbering = 'continuous' | 'page';
/** Paper sizes in twips (portrait). */
export const PAGE_SIZES:Record<string,{width:number;height:number;hint:string}> = {
  A4:{width:11906,height:16838,hint:'21 × 29.7 cm'},
  A5:{width:8391,height:11906,hint:'14.8 × 21 cm'},
  Letter:{width:12240,height:15840,hint:'21.59 × 27.94 cm (8.5 × 11 in)'},
  Legal:{width:12240,height:20160,hint:'21.59 × 35.56 cm (8.5 × 14 in)'},
  Executive:{width:10440,height:15120,hint:'18.42 × 26.67 cm (7.25 × 10.5 in)'},
};
const all=(n:number):PageMargins=>({top:n,right:n,bottom:n,left:n});
/** Margin presets, as in Word (Wide keeps KaiWriter's 3.81 cm on every side). */
export const MARGIN_PRESETS:Record<string,{margins:PageMargins;hint:string}> = {
  Normal:{margins:all(1440),hint:'All sides: 2.54 cm'},
  Narrow:{margins:all(720),hint:'All sides: 1.27 cm'},
  Moderate:{margins:{top:1440,right:1080,bottom:1440,left:1080},hint:'Top, bottom: 2.54 cm · left, right: 1.91 cm'},
  Wide:{margins:all(2160),hint:'All sides: 3.81 cm'},
};
export function pageMargins(layout:Pick<PageLayout,'margins'|'customMargins'>):PageMargins {
  if(layout.margins==='Custom'&&layout.customMargins)return layout.customMargins;
  return (Object.hasOwn(MARGIN_PRESETS,layout.margins)?MARGIN_PRESETS[layout.margins]:MARGIN_PRESETS.Normal).margins;
}
export function pageDimensions(layout:Pick<PageLayout,'pageSize'|'orientation'|'margins'|'customMargins'> = DEFAULT_PAGE_LAYOUT) {
  const size = Object.hasOwn(PAGE_SIZES,layout.pageSize)?PAGE_SIZES[layout.pageSize]:PAGE_SIZES.Letter;
  const [width,height] = layout.orientation === 'Landscape' ? [size.height,size.width] : [size.width,size.height];
  const margins = pageMargins(layout);
  return {width,height,margin:margins.left,margins};
}
function validMargins(v:unknown):PageMargins|undefined {
  if(!v||typeof v!=='object')return undefined;const m=v as Record<string,unknown>;
  const sides=(['top','right','bottom','left'] as const).map(k=>Number(m[k]));
  if(sides.some(n=>!Number.isFinite(n)||n<0||n>5760))return undefined;
  const [top,right,bottom,left]=sides.map(Math.round);return {top,right,bottom,left};
}

export function normalizePageLayout(value:unknown):PageLayout {
 const v=(value&&typeof value==='object'?value:{}) as Record<string,unknown>;
 const extra:Partial<PageLayout>={};
 if(typeof v.designFont==='string'&&FONT_CATALOG.some(f=>f.label===v.designFont))extra.designFont=String(v.designFont);
 for(const key of ['accentColor','pageColor','pageBorderColor','watermarkColor'] as const)if(typeof v[key]==='string'&&/^#[a-f0-9]{6}$/i.test(v[key]))extra[key]=v[key] as string;
 if(typeof v.printBoundary==='boolean')extra.printBoundary=v.printBoundary;
 if(v.boundaryDesign!==undefined)extra.boundaryDesign=boundaryDesign(v.boundaryDesign).id;
 if(v.boundaryThickness!==undefined)extra.boundaryThickness=boundaryThickness(v.boundaryThickness);
 if(typeof v.pageBorder==='boolean')extra.pageBorder=v.pageBorder;
 if(['single','double','dashed','dotted'].includes(String(v.pageBorderStyle)))extra.pageBorderStyle=v.pageBorderStyle as PageBorderStyle;
 if(PAGE_BORDER_WIDTHS.includes(Number(v.pageBorderWidth)))extra.pageBorderWidth=Number(v.pageBorderWidth);
 if(v.watermarkLayout==='diagonal'||v.watermarkLayout==='horizontal')extra.watermarkLayout=v.watermarkLayout;
 const custom=validMargins(v.customMargins);if(custom)extra.customMargins=custom;
 if(v.lineNumbers==='continuous'||v.lineNumbers==='page')extra.lineNumbers=v.lineNumbers;
 if(typeof v.hyphenation==='boolean')extra.hyphenation=v.hyphenation;
 if(v.pageNumberStart!==undefined&&Number.isInteger(Number(v.pageNumberStart))&&Number(v.pageNumberStart)>=0&&Number(v.pageNumberStart)<=9999)extra.pageNumberStart=Number(v.pageNumberStart);
 if(typeof v.watermark==='string')extra.watermark=v.watermark.slice(0,80);
 if(['author-date','numeric'].includes(String(v.citationStyle)))extra.citationStyle=String(v.citationStyle);
 if(Array.isArray(v.sources))extra.sources=v.sources.slice(0,300).filter(s=>s&&typeof s==='object'&&['id','author','year','title','publisher','url'].every(k=>typeof s[k]==='string')).map(s=>Object.fromEntries(Object.entries(s).map(([k,val])=>[k,String(val).slice(0,2000)])) as unknown as CitationSource);
 if(Array.isArray(v.indexEntries))extra.indexEntries=v.indexEntries.filter(s=>typeof s==='string').slice(0,500).map(s=>s.slice(0,100));
 Object.assign(extra,normalizeHeaderFooterExtras(v));
 return {...extra,pageSize:Object.hasOwn(PAGE_SIZES,String(v.pageSize))?String(v.pageSize):'A4',orientation:v.orientation==='Landscape'?'Landscape':'Portrait',margins:Object.hasOwn(MARGIN_PRESETS,String(v.margins))||(v.margins==='Custom'&&custom)?String(v.margins):'Normal',...(v.columns!==undefined?{columns:[1,2,3].includes(Number(v.columns))?Number(v.columns):1}:{}),...(typeof v.headerText==='string'?{headerText:v.headerText.slice(0,2000)}:{}),...(typeof v.footerText==='string'?{footerText:v.footerText.slice(0,2000)}:{}),...(typeof v.showPageNumbers==='boolean'?{showPageNumbers:v.showPageNumbers}:{})};
}

/** A Word section's page size, orientation and margins (twips) as a page layout. */
export function wordPageLayout(width:number,height:number,margin:Element|undefined):PageLayout {
 const [short,long]=[Math.min(width,height),Math.max(width,height)];
 const size=Object.entries(PAGE_SIZES).find(([,p])=>Math.abs(p.width-short)<100&&Math.abs(p.height-long)<100)?.[0]??(Math.abs(short-11906)<Math.abs(short-12240)?'A4':'Letter');
 const side=(name:string,fallback:number)=>{const v=Number(margin?.getAttribute(`w:${name}`));return Number.isFinite(v)&&v>=0&&v<=5760&&margin?.hasAttribute(`w:${name}`)?Math.round(v):fallback;};
 const m={top:side('top',1440),right:side('right',1440),bottom:side('bottom',1440),left:side('left',1440)};
 const close=(a:number,b:number)=>Math.abs(a-b)<20;
 const preset=Object.entries(MARGIN_PRESETS).find(([,p])=>close(p.margins.top,m.top)&&close(p.margins.right,m.right)&&close(p.margins.bottom,m.bottom)&&close(p.margins.left,m.left))?.[0];
 return {pageSize:size,orientation:width>height?'Landscape':'Portrait',margins:preset??'Custom',...(preset?{}:{customMargins:m})};
}
