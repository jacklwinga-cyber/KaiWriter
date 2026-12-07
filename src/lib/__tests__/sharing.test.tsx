import {afterEach,expect,it,vi} from 'vitest';
import {shareFile} from '../shareFile';
const mocks=vi.hoisted(()=>({native:false,invoke:vi.fn()}));
vi.mock('@tauri-apps/api/core',()=>({isTauri:()=>mocks.native,invoke:mocks.invoke}));
afterEach(()=>{mocks.native=false;vi.clearAllMocks();vi.unstubAllGlobals();});
it('opens system sharing immediately with the original file attachment',async()=>{
 const share=vi.fn(async()=>{});vi.stubGlobal('navigator',{canShare:()=>true,share});const file=new File(['content'],'Report.pdf',{type:'application/pdf'});
 const promise=shareFile(file);expect(share).toHaveBeenCalledWith({files:[file],title:'Report.pdf'});await expect(promise).resolves.toBe('shared');
});
it('treats cancellation separately from failure and never falls back to a download',async()=>{
 vi.stubGlobal('navigator',{canShare:()=>true,share:vi.fn().mockRejectedValue(new DOMException('Cancelled','AbortError'))});await expect(shareFile(new File([''],'x.pdf'))).resolves.toBe('cancelled');
});
it('reports unsupported attachment sharing instead of sharing a link or opening a custom dialog',async()=>{
 vi.stubGlobal('navigator',{canShare:()=>false,share:vi.fn()});await expect(shareFile(new File([''],'x.pdf'))).resolves.toBe('unavailable');expect(navigator.share).not.toHaveBeenCalled();
});
