import {expect,it,vi} from 'vitest';
import {PDFDocument} from 'pdf-lib';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {exportReaderPage} from '../readerPageExport';
it('exports only the chosen PDF page and preserves its size and rotation',async()=>{
 const source=await PDFDocument.create();source.addPage([300,400]);source.addPage([500,600]);
 const bytes=await source.save();const file={name:'Report.pdf',arrayBuffer:async()=>bytes.buffer} as File;
 const output=await exportReaderPage(file,{} as PDFDocumentProxy,2,'pdf',90);
 const result=await PDFDocument.load(await new Promise<ArrayBuffer>(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result as ArrayBuffer);r.readAsArrayBuffer(output);}));
 expect(output.name).toBe('Report-page-2.pdf');expect(result.getPageCount()).toBe(1);expect(result.getPage(0).getWidth()).toBe(500);expect(result.getPage(0).getRotation().angle).toBe(90);
});
it('rejects empty text exports instead of silently saving a blank scanned page',async()=>{
 const pdf={getPage:vi.fn(async()=>({getTextContent:async()=>({items:[]})}))} as unknown as PDFDocumentProxy;
 await expect(exportReaderPage(new File([''],'Scan.pdf'),pdf,1,'txt')).rejects.toThrow('OCR');
});
it('exports selected-page text with line breaks',async()=>{
 const pdf={getPage:vi.fn(async()=>({getTextContent:async()=>({items:[{str:'First line',hasEOL:true},{str:'Second line',hasEOL:false}]})}))} as unknown as PDFDocumentProxy;
 const output=await exportReaderPage(new File([''],'Text.pdf'),pdf,2,'txt');
 const text=await new Promise<string>(resolve=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.readAsText(output);});expect(text).toBe('First line\nSecond line');expect(pdf.getPage).toHaveBeenCalledWith(2);
});
