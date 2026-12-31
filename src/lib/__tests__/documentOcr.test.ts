import {it,expect,vi,afterEach} from 'vitest';
const mocks=vi.hoisted(()=>({recognize:vi.fn(async()=>({data:{text:'Recognized text',confidence:85}})),terminate:vi.fn(async()=>{}),create:vi.fn(),page:vi.fn(),destroy:vi.fn(async()=>{}),pageCount:2}));
vi.mock('tesseract.js',()=>({createWorker:mocks.create}));
vi.mock('../pdfRuntime',()=>({loadPdfRuntime:async()=>({getDocument:()=>({promise:Promise.resolve({numPages:mocks.pageCount,getPage:mocks.page}),destroy:mocks.destroy})})}));
import {extractDocumentText,extractDocumentTextDetailed,extractScannedImages} from '../documentOcr';
afterEach(()=>{vi.clearAllMocks();vi.unstubAllGlobals();mocks.pageCount=2;vi.useRealTimers();});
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

it('reuses one worker across camera images and reports engine confidence',async()=>{
 vi.stubGlobal('createImageBitmap',async()=>({width:100,height:100,close:vi.fn()}));
 mocks.recognize.mockResolvedValueOnce({data:{text:'Page one',confidence:90}}).mockResolvedValueOnce({data:{text:'Page two',confidence:70}});
 mocks.create.mockResolvedValue({recognize:mocks.recognize,terminate:mocks.terminate});
 const r=await extractScannedImages(2,async i=>new File(['scan'],i+'.jpg'),new AbortController().signal,vi.fn());
 expect(r).toMatchObject({text:'Page one\n\nPage two',recognised:2,blank:0,kept:0,meanConfidence:80});
 expect(mocks.create).toHaveBeenCalledTimes(1);expect(mocks.terminate).toHaveBeenCalledTimes(1);
});
it('rejects incomplete full-document conversions before OCR',async()=>{
 mocks.pageCount=21;
 const file={name:'long.pdf',size:10,arrayBuffer:async()=>new ArrayBuffer(1)} as File;
 await expect(extractDocumentText(file,{first:1,last:20,forceOcr:true,clampLast:true,requireCompletePdf:true},new AbortController().signal,vi.fn())).rejects.toThrow('Complete OCR conversion');
 expect(mocks.page).not.toHaveBeenCalled();expect(mocks.create).not.toHaveBeenCalled();
});
it('rejects language packs that are not installed and oversized images',async()=>{
 const file=new File(['x'],'scan.png'), signal=new AbortController().signal;
 await expect(extractDocumentTextDetailed(file,{first:1,last:1,forceOcr:true,language:'fra'},signal,vi.fn())).rejects.toThrow('English');
 vi.stubGlobal('createImageBitmap',async()=>({width:5000,height:5000,close:vi.fn()}));
 await expect(extractDocumentText(file,{first:1,last:1,forceOcr:true},signal,vi.fn())).rejects.toThrow('raster is too large');
 expect(mocks.create).not.toHaveBeenCalled();
});
it('terminates a worker that initializes after cancellation exactly once',async()=>{
 vi.stubGlobal('createImageBitmap',async()=>({width:100,height:100,close:vi.fn()}));
 let resolve!: (worker:unknown)=>void;
 mocks.create.mockReturnValueOnce(new Promise(r=>{resolve=r;}));
 const abort=new AbortController();
 const running=extractDocumentText(new File(['x'],'scan.png'),{first:1,last:1,forceOcr:true},abort.signal,vi.fn());
 const rejected=expect(running).rejects.toThrow('cancelled');
 await vi.waitFor(()=>expect(mocks.create).toHaveBeenCalledTimes(1));
 abort.abort();await rejected;
 resolve({recognize:mocks.recognize,terminate:mocks.terminate});
 await vi.waitFor(()=>expect(mocks.terminate).toHaveBeenCalledTimes(1));
 expect(mocks.recognize).not.toHaveBeenCalled();
});
it('cancels a blocked recognition without waiting for its result',async()=>{
 vi.stubGlobal('createImageBitmap',async()=>({width:100,height:100,close:vi.fn()}));
 mocks.create.mockResolvedValue({recognize:mocks.recognize,terminate:mocks.terminate});
 mocks.recognize.mockReturnValueOnce(new Promise(()=>{}));
 const abort=new AbortController();
 const running=extractDocumentText(new File(['x'],'scan.png'),{first:1,last:1,forceOcr:true},abort.signal,vi.fn());
 const rejected=expect(running).rejects.toThrow('cancelled');
 await vi.waitFor(()=>expect(mocks.recognize).toHaveBeenCalledTimes(1));
 abort.abort();await rejected;expect(mocks.terminate).toHaveBeenCalledTimes(1);
});
