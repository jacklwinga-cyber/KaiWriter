import {it,expect,vi,afterEach} from 'vitest';
import JSZip from 'jszip';
const mock=vi.hoisted(()=>({page:vi.fn(),destroy:vi.fn(async()=>{}),importFile:vi.fn(async()=>({content:JSON.stringify({root:{children:[{type:'paragraph',children:[{type:'text',text:'Converted document'}]}]}})}))}));
vi.mock('../pdfRuntime',()=>({loadPdfRuntime:async()=>({getDocument:()=>({promise:Promise.resolve({numPages:2,getPage:mock.page}),destroy:mock.destroy})})}));
vi.mock('../importDocument',async original=>({...await original<typeof import('../importDocument')>(),importDocumentFile:mock.importFile}));
import {convertDocument,pdfToWordState,conversionFormats} from '../documentConversion';
import {extractDocumentText} from '../documentOcr';
const file={name:'sample.pdf',size:100,arrayBuffer:async()=>new TextEncoder().encode('%PDF-1.7\n1 0 obj<<>>endobj\n%%EOF\n').buffer} as File;
afterEach(()=>{vi.clearAllMocks();});
const read=(blob:Blob)=>new Promise<ArrayBuffer>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result as ArrayBuffer);reader.onerror=reject;reader.readAsArrayBuffer(blob);});
it('converts PDF text from every page into a Word package with page breaks',async()=>{
 mock.page.mockImplementation(async(number:number)=>({getTextContent:async()=>({items:[{str:`Page ${number} text`,hasEOL:true}]}),cleanup:vi.fn()}));
 const result=await convertDocument(file,'docx');expect(result.name).toBe('sample.docx');
 const zip=await JSZip.loadAsync(await read(result));const xml=await zip.file('word/document.xml')!.async('string');expect(xml).toContain('Page 1 text');expect(xml).toContain('Page 2 text');expect(xml).toContain('w:type="page"');expect(mock.destroy).toHaveBeenCalled();
});
it('does not pretend scanned PDF pages contain editable text',async()=>{mock.page.mockResolvedValue({getTextContent:async()=>({items:[]}),cleanup:vi.fn()});await expect(pdfToWordState(file,'editable')).rejects.toThrow('scanned');expect(mock.destroy).toHaveBeenCalled();});
it('converts other editable documents to plain text',async()=>{const result=await convertDocument({name:'report.odt',size:10} as File,'txt');expect(result.name).toBe('report.txt');const bytes=await read(result);expect(new TextDecoder().decode(bytes)).toBe('Converted document');});
it('provides supported target choices and respects cancellation',async()=>{expect(conversionFormats('file.pdf')).toEqual(['docx','rtf','html','md','txt']);expect(conversionFormats('file.docx')).toContain('pdf');const controller=new AbortController();controller.abort();await expect(convertDocument(file,'docx','editable',controller.signal)).rejects.toThrow('cancelled');});
vi.mock('../documentOcr',()=>({extractDocumentText:vi.fn(async()=> 'Recognized scan text')}));
it('creates a valid Word document from scanned PDF OCR text',async()=>{
 const result=await convertDocument(file,'docx','ocr');const zip=await JSZip.loadAsync(await read(result));
 expect(await zip.file('word/document.xml')!.async('string')).toContain('Recognized scan text');
 expect(extractDocumentText).toHaveBeenCalledWith(file,expect.objectContaining({requireCompletePdf:true}),expect.any(AbortSignal),expect.any(Function));
});
it('refuses to convert a program disguised as a document',async()=>{
 const program={name:'invoice.pdf',size:64,arrayBuffer:async()=>new Uint8Array([0x4d,0x5a,0x90,0,3,0,0,0]).buffer} as File;
 await expect(convertDocument(program,'docx')).rejects.toThrow("didn't convert invoice.pdf");
});
