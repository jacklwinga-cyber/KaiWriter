import { describe, expect, it } from 'vitest';
import { PDFArray, PDFDocument, PDFName, degrees } from 'pdf-lib';
import { buildPdf } from '../../../src/lib/pdfOrganise';
import { cropVisual, visualPoint, visualSize } from '../src/page-production/geometry';
import { resolvePageSize, toPoints } from '../src/page-production/units';
import { validatePageLayout, type PageLayoutOptions } from '../src/page-production/layout';

async function makePdf(rotation=0,mutate?:(doc:PDFDocument)=>void){
  const doc=await PDFDocument.create();
  const page=doc.addPage([400,600]);page.setCropBox(25,35,300,500);page.setRotation(degrees(rotation));
  page.drawText('Original document',{x:80,y:200,size:16});
  mutate?.(doc);
  return doc.save({useObjectStreams:true});
}
const plan=[{source:0,index:0,rotation:0}];
const margin={top:10,right:20,bottom:30,left:40};
const box={x:25,y:35,width:300,height:500};
describe('KaiDocs page-production consolidation',()=>{
  it.each([[0,{x:65,y:65,width:240,height:460}],[90,{x:35,y:75,width:260,height:440}],[180,{x:45,y:45,width:240,height:460}],[270,{x:55,y:55,width:260,height:440}]] as const)('crops relative to the existing box with visual rotation %s',(rotation,expected)=>{
    expect(cropVisual(box,margin,rotation)).toEqual(expected);
  });
  it.each([0,90,180,270])('maps geometry to independent PDF.js display axes %s',async rotation=>{
    const bytes=await makePdf(rotation);
    const runtime=await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task=runtime.getDocument({data:bytes.slice(),useSystemFonts:true});const pdf=await task.promise;
    try{
      const page=await pdf.getPage(1),viewport=page.getViewport({scale:1});
      const raw=visualPoint(box,rotation,40,55);
      expect(viewport.convertToViewportPoint(raw.x,raw.y)[0]).toBeCloseTo(40);
      expect(viewport.convertToViewportPoint(raw.x,raw.y)[1]).toBeCloseTo(visualSize(box,rotation).height-55);
      const crop=cropVisual(box,margin,rotation);
      const corners=[viewport.convertToViewportPoint(crop.x,crop.y),viewport.convertToViewportPoint(crop.x+crop.width,crop.y+crop.height)];
      expect(Math.min(corners[0][0],corners[1][0])).toBeCloseTo(margin.left);
      expect(Math.min(corners[0][1],corners[1][1])).toBeCloseTo(margin.top);
    }finally{await task.destroy();}
  });
  it('retains nonzero CropBox origin and source bytes after crop',async()=>{
    const bytes=await makePdf(90),source=bytes.slice();
    const layout={crop:{top:5,right:3,bottom:7,left:2}};
    const output=await buildPdf([bytes],plan,undefined,layout);
    const doc=await PDFDocument.load(output);
    const expected=cropVisual(box,{top:toPoints(5,'mm'),right:toPoints(3,'mm'),bottom:toPoints(7,'mm'),left:toPoints(2,'mm')},90);
    const actual=doc.getPage(0).getCropBox();for(const k of ['x','y','width','height'] as const)expect(actual[k]).toBeCloseTo(expected[k]);
    expect(doc.getPage(0).getMediaBox()).toEqual({x:0,y:0,width:400,height:600});expect(bytes).toEqual(source);
  });
  it.each([0,90,180,270])('fits rotated/cropped content to A4 with independent original text extraction %s',async rotation=>{
    const bytes=await makePdf(rotation);
    const output=await buildPdf([bytes],plan,'Layout',{fit:{paper:'a4',orientation:'portrait',marginMm:10},watermark:{text:'DRAFT',opacity:0.25,size:28},header:'Prowire',pageNumbers:{start:4,total:true}});
    const doc=await PDFDocument.load(output);
    expect(doc.getPage(0).getRotation().angle).toBe(0);expect(doc.getPage(0).getSize()).toEqual(resolvePageSize('a4','portrait'));
    const runtime=await import('pdfjs-dist/legacy/build/pdf.mjs');const task=runtime.getDocument({data:output.slice(),useSystemFonts:true});const pdf=await task.promise;
    try {
      const page=await pdf.getPage(1),content=await page.getTextContent();const text=content.items.map(item=>'str' in item?item.str:'').join(' ');
      expect(text).toContain('Original document');expect(text).toContain('DRAFT');expect(text).toContain('Prowire');expect(text).toContain('Page 4 of 4');
      const original=content.items.find(item=>'str' in item&&item.str==='Original document');
      if(!original||!('transform' in original))throw new Error('Original text missing');
      expect(original.transform[4]).toBeGreaterThan(0);expect(original.transform[5]).toBeGreaterThan(0);expect(original.transform[4]).toBeLessThan(595.28);expect(original.transform[5]).toBeLessThan(841.89);
    }finally{await task.destroy();}
  });
  it('inserts, reorders and rotates blank A4 sheets with existing pages; fit also handles blank sheets',async()=>{
    const bytes=await makePdf();const size=resolvePageSize('a4','portrait');
    const pages=[{source:-1,index:0,rotation:90,blank:size},...plan,{source:-1,index:0,rotation:0,blank:size}];
    const out=await PDFDocument.load(await buildPdf([bytes],pages));
    expect(out.getPageCount()).toBe(3);expect(out.getPage(0).getRotation().angle).toBe(90);expect(out.getPage(2).getSize()).toEqual(size);
    const fitted=await PDFDocument.load(await buildPdf([bytes],pages,undefined,{fit:{paper:'letter',orientation:'landscape',marginMm:10}}));
    expect(fitted.getPages().map(p=>p.getSize())).toEqual(Array(3).fill({width:792,height:612}));
  });
  it.each([
    ['forms',(doc:PDFDocument)=>{doc.getForm().createTextField('test').addToPage(doc.getPage(0));}],
    ['bookmarks',(doc:PDFDocument)=>doc.catalog.set(PDFName.of('Outlines'),doc.context.obj({Type:'Outlines'}))],
    ['tagged',(doc:PDFDocument)=>doc.catalog.set(PDFName.of('StructTreeRoot'),doc.context.obj({Type:'StructTreeRoot'}))],
    ['annotation',(doc:PDFDocument)=>{const ref=doc.context.register(doc.context.obj({Type:'Annot',Subtype:'Text',Rect:[20,20,50,50]}));doc.getPage(0).node.set(PDFName.of('Annots'),doc.context.obj([ref]) as PDFArray);}],
    ['signature',(doc:PDFDocument)=>{doc.context.register(doc.context.obj({Type:'Sig',ByteRange:[0,1,2,3]}));}],
    ['script',(doc:PDFDocument)=>{doc.context.register(doc.context.obj({S:'JavaScript',JS:'x'}));}],
  ] as const)('blocks source %s before copying',async(_name,mutate)=>{
    const bytes=await makePdf(0,mutate);const snapshot=bytes.slice();
    await expect(buildPdf([bytes],plan,undefined,{pageNumbers:{start:1,total:true}})).rejects.toThrow(/blocked/);
    expect(bytes).toEqual(snapshot);
  });
  it('protects interactive forms and signature data even in basic page copying',async()=>{
    await expect(buildPdf([await makePdf(0,doc=>doc.getForm().createTextField('test').addToPage(doc.getPage(0)))],plan)).rejects.toThrow('Interactive PDFs');
    await expect(buildPdf([await makePdf(0,doc=>{doc.context.register(doc.context.obj({Type:'Sig',ByteRange:[0,1,2,3]}));})],plan)).rejects.toThrow('Digitally signed PDFs');
  });
  it('rejects too-small cropped page, nonstandard rotation, invalid source page/size, invalid input before export',async()=>{
    const bytes=await makePdf();
    await expect(buildPdf([bytes],plan,undefined,{crop:{top:100,right:100,bottom:100,left:100}})).rejects.toThrow('Crop must');
    await expect(buildPdf([bytes],[{source:0,index:10,rotation:0}])).rejects.toThrow('out of range');
    await expect(buildPdf([bytes],[{source:0,index:0,rotation:45}])).rejects.toThrow('quarter-turn');
    await expect(buildPdf([bytes],[{source:-1,index:0,rotation:0,blank:{width:0,height:10}}])).rejects.toThrow('geometry');
    const invalid:PageLayoutOptions[]=[{watermark:{text:'🙂',opacity:.5,size:20}},{header:'\n'},{pageNumbers:{start:0,total:true}},{fit:{paper:'a4',orientation:'portrait',marginMm:NaN}}];
    for(const options of invalid)expect(()=>validatePageLayout(options)).toThrow();
  });
});
