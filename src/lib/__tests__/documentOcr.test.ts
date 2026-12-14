import {it,expect,vi,afterEach} from 'vitest';
const mocks=vi.hoisted(()=>({recognize:vi.fn(async()=>({data:{text:'Recognized text'}})),terminate:vi.fn(async()=>{}),create:vi.fn(),page:vi.fn(),destroy:vi.fn(async()=>{})}));
vi.mock('tesseract.js',()=>({createWorker:mocks.create}));
vi.mock('../pdfRuntime',()=>({loadPdfRuntime:async()=>({getDocument:()=>({promise:Promise.resolve({numPages:2,getPage:mocks.page}),destroy:mocks.destroy})})}));
import {extractDocumentText} from '../documentOcr';
afterEach(()=>{vi.clearAllMocks();vi.unstubAllGlobals();});
it('recognizes an image using bundled local assets and closes the worker',async()=>{
 vi.stubGlobal('createImageBitmap',async()=>({width:100,height:100,close:vi.fn()}));mocks.create.mockResolvedValue({recognize:mocks.recognize,terminate:mocks.terminate});
 const result=await extractDocumentText(new File(['image'],'scan.png'),{first:1,last:1,forceOcr:false},new AbortController().signal,vi.fn());
 expect(result).toBe('Recognized text');expect(mocks.create.mock.calls[0][2]).toMatchObject({workerBlobURL:false,cacheMethod:'none'});expect(mocks.create.mock.calls[0][2].workerPath).toContain('/ocr/worker.min.js');expect(mocks.terminate).toHaveBeenCalled();
});
it('extracts existing PDF text without initializing OCR and limits pages',async()=>{
 mocks.page.mockResolvedValue({getTextContent:async()=>({items:[{str:'Editable PDF',hasEOL:true}]}),cleanup:vi.fn()});
 const file={name:'sample.pdf',size:10,arrayBuffer:async()=>new ArrayBuffer(1)} as File;
 expect(await extractDocumentText(file,{first:1,last:2,forceOcr:false},new AbortController().signal,vi.fn())).toContain('Editable PDF');expect(mocks.create).not.toHaveBeenCalled();expect(mocks.destroy).toHaveBeenCalled();
 await expect(extractDocumentText(file,{first:1,last:21,forceOcr:false},new AbortController().signal,vi.fn())).rejects.toThrow('20 pages');
});
it('honours cancellation before reading a file',async()=>{const abort=new AbortController();abort.abort();await expect(extractDocumentText(new File(['x'],'scan.png'),{first:1,last:1,forceOcr:false},abort.signal,vi.fn())).rejects.toThrow('cancelled');expect(mocks.create).not.toHaveBeenCalled();});
it('clamps a conversion range to the actual PDF length',async()=>{
 mocks.page.mockResolvedValue({getTextContent:async()=>({items:[{str:'PDF text',hasEOL:true}]}),cleanup:vi.fn()});
 const file={name:'short.pdf',size:10,arrayBuffer:async()=>new ArrayBuffer(1)} as File;
 await extractDocumentText(file,{first:1,last:20,forceOcr:false,clampLast:true},new AbortController().signal,vi.fn());
 expect(mocks.page).toHaveBeenCalledTimes(2);
});
it('rejects fractional page ranges before loading the document',async()=>{
 await expect(extractDocumentText(new File(['x'],'scan.pdf'),{first:1.5,last:2,forceOcr:false},new AbortController().signal,vi.fn())).rejects.toThrow('20 pages');
});
