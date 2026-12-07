const native=vi.hoisted(()=>({active:false,invoke:vi.fn(async()=>{})}));
vi.mock('@tauri-apps/api/core',()=>({isTauri:()=>native.active,invoke:native.invoke}));
import {it,expect,vi,afterEach} from 'vitest';
import {shareFile} from '../shareFile';
afterEach(()=>{native.active=false;vi.clearAllMocks();vi.unstubAllGlobals();});
it('passes the actual finished attachment to the device chooser',async()=>{const share=vi.fn(async()=>{});vi.stubGlobal('navigator',{canShare:()=>true,share});const file=new File(['finished'],'Signed.docx');expect(await shareFile(file)).toBe('shared');expect(share).toHaveBeenCalledWith({files:[file],title:'Signed.docx'});});
it('treats cancellation as cancellation rather than success or failure',async()=>{vi.stubGlobal('navigator',{canShare:()=>true,share:async()=>{throw new DOMException('Cancelled','AbortError');}});expect(await shareFile(new File(['x'],'x.pdf'))).toBe('cancelled');});
it('returns an explicit fallback when attachment sharing is unavailable',async()=>{vi.stubGlobal('navigator',{});expect(await shareFile(new File(['x'],'x.pdf'))).toBe('unavailable');});

it('uses the native macOS attachment command without browser sharing',async()=>{
 native.active=true;const browserShare=vi.fn();vi.stubGlobal('navigator',{share:browserShare});
 const file={name:'Signed.pdf',arrayBuffer:async()=>new Uint8Array([37,80,68,70]).buffer} as File;
 expect(await shareFile(file)).toBe('shared');expect(native.invoke).toHaveBeenCalledWith('share_document',{name:'Signed.pdf',bytes:[37,80,68,70]});expect(browserShare).not.toHaveBeenCalled();
});
