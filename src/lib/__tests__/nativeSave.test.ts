import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest';
import {downloadBlob} from '../exportPlainText';
const native=vi.hoisted(()=>({save:vi.fn(),write:vi.fn(),invoke:vi.fn()}));
vi.mock('@tauri-apps/api/core',()=>({isTauri:()=>true,invoke:native.invoke}));
vi.mock('@tauri-apps/plugin-dialog',()=>({save:native.save}));
vi.mock('@tauri-apps/plugin-fs',()=>({writeFile:native.write}));
beforeEach(()=>{native.save.mockReset();native.write.mockReset();native.invoke.mockReset();});
describe('native document Save As',()=>{
 it('does not report success or write a file when the user cancels',async()=>{native.save.mockResolvedValue(null);expect(await downloadBlob(new Blob(['hello']),'report.docx')).toBe(false);expect(native.write).not.toHaveBeenCalled();});
 it('writes the bytes only to the path chosen in the save dialog',async()=>{native.save.mockResolvedValue('/selected/report.docx');native.write.mockResolvedValue(undefined);const data=new Uint8Array([1,2,3]);const blob={arrayBuffer:async()=>data.buffer} as Blob;expect(await downloadBlob(blob,'report.docx')).toBe(true);expect(native.write).toHaveBeenCalledWith('/selected/report.docx',data);});
 it('propagates a failed filesystem save instead of reporting export success',async()=>{native.save.mockResolvedValue('/selected/report.docx');native.write.mockRejectedValue(new Error('Disk full'));const blob={arrayBuffer:async()=>new Uint8Array([1]).buffer} as Blob;await expect(downloadBlob(blob,'report.docx')).rejects.toThrow('Disk full');});
});

afterEach(()=>vi.restoreAllMocks());
it('uses guarded macOS saving and reports a Downloads fallback',async()=>{
 vi.spyOn(navigator,'platform','get').mockReturnValue('MacIntel');
 native.invoke.mockResolvedValue({path:'/Downloads/report.docx',fallback:true});const notice=vi.fn();window.addEventListener('kaiwriter-save-fallback',notice);
 try{expect(await downloadBlob({arrayBuffer:async()=>new Uint8Array([1,2]).buffer} as Blob,'report.docx')).toBe(true);expect(native.invoke).toHaveBeenCalledWith('save_document_file',{name:'report.docx',bytes:[1,2]});expect(notice).toHaveBeenCalled();expect(native.save).not.toHaveBeenCalled();}
 finally{window.removeEventListener('kaiwriter-save-fallback',notice);}
});
it('keeps native cancellation distinct from a successful save',async()=>{vi.spyOn(navigator,'platform','get').mockReturnValue('MacIntel');native.invoke.mockResolvedValue(null);expect(await downloadBlob({arrayBuffer:async()=>new ArrayBuffer(0)} as Blob,'report.docx')).toBe(false);});
