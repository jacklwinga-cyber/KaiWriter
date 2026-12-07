import {boundaryDesign,boundaryThickness} from './pageBoundary';
import type {CitationSource} from './documentTools';
export interface PageLayout { pageSize: string; orientation: string; margins: string; columns?:number;headerText?:string;footerText?:string;showPageNumbers?:boolean; designFont?:string;accentColor?:string;pageColor?:string;pageBorder?:boolean;printBoundary?:boolean;boundaryDesign?:string;boundaryThickness?:number;watermark?:string;citationStyle?:string;sources?:CitationSource[];indexEntries?:string[]; }
export const DEFAULT_PAGE_LAYOUT: PageLayout = {pageSize: 'A4', orientation: 'Portrait', margins: 'Normal'};
export function pageDimensions(layout = DEFAULT_PAGE_LAYOUT) {
  const size = layout.pageSize === 'A4' ? [11906,16838] : [12240,15840];
  const [width,height] = layout.orientation === 'Landscape' ? [size[1],size[0]] : size;
  const margin = layout.margins === 'Narrow' ? 720 : layout.margins === 'Wide' ? 2160 : 1440;
  return {width,height,margin};
}

export function normalizePageLayout(value:unknown):PageLayout {
 const v=(value&&typeof value==='object'?value:{}) as Record<string,unknown>;
 const extra:Partial<PageLayout>={};
 if(['Arial','Georgia','Times New Roman','Verdana'].includes(String(v.designFont)))extra.designFont=String(v.designFont);
 for(const key of ['accentColor','pageColor'] as const)if(typeof v[key]==='string'&&/^#[a-f0-9]{6}$/i.test(v[key]))extra[key]=v[key] as string;
 if(typeof v.printBoundary==='boolean')extra.printBoundary=v.printBoundary;
 if(v.boundaryDesign!==undefined)extra.boundaryDesign=boundaryDesign(v.boundaryDesign).id;
 if(v.boundaryThickness!==undefined)extra.boundaryThickness=boundaryThickness(v.boundaryThickness);
 if(typeof v.pageBorder==='boolean')extra.pageBorder=v.pageBorder;
 if(typeof v.watermark==='string')extra.watermark=v.watermark.slice(0,80);
 if(['author-date','numeric'].includes(String(v.citationStyle)))extra.citationStyle=String(v.citationStyle);
 if(Array.isArray(v.sources))extra.sources=v.sources.slice(0,300).filter(s=>s&&typeof s==='object'&&['id','author','year','title','publisher','url'].every(k=>typeof s[k]==='string')).map(s=>Object.fromEntries(Object.entries(s).map(([k,val])=>[k,String(val).slice(0,2000)])) as unknown as CitationSource);
 if(Array.isArray(v.indexEntries))extra.indexEntries=v.indexEntries.filter(s=>typeof s==='string').slice(0,500).map(s=>s.slice(0,100));
 return {...extra,pageSize:v.pageSize==='Letter'?'Letter':'A4',orientation:v.orientation==='Landscape'?'Landscape':'Portrait',margins:['Normal','Narrow','Wide'].includes(String(v.margins))?String(v.margins):'Normal',...(v.columns!==undefined?{columns:[1,2,3].includes(Number(v.columns))?Number(v.columns):1}:{}),...(typeof v.headerText==='string'?{headerText:v.headerText.slice(0,2000)}:{}),...(typeof v.footerText==='string'?{footerText:v.footerText.slice(0,2000)}:{}),...(typeof v.showPageNumbers==='boolean'?{showPageNumbers:v.showPageNumbers}:{})};
}
