import {it,expect,vi,afterEach} from 'vitest';
import {renderHook,act,cleanup} from '@testing-library/react';
import {createEditor,$getRoot,$createParagraphNode,$createTextNode} from 'lexical';
import {useDocumentShare} from '../useDocumentShare';
import {DEFAULT_PAGE_LAYOUT} from '../pageLayout';
vi.mock('../documentPdf',()=>({editorToPdfBlob:vi.fn(async()=>new Blob(['finished docx'],{type:'application/pdf'}))}));
afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals();});
it('opens the device menu synchronously from Share without saving or showing a dialog',async()=>{
 vi.useFakeTimers();const share=vi.fn(async(data:ShareData)=>{void data;});vi.stubGlobal('navigator',{canShare:()=>true,share});
 const editor=createEditor({onError:e=>{throw e;}});editor.update(()=>{$getRoot().append($createParagraphNode().append($createTextNode('Finished')));},{discrete:true});
 const {result}=renderHook(()=>useDocumentShare(editor,'Report',undefined,DEFAULT_PAGE_LAYOUT));
 expect(result.current.ready).toBe(false);expect(share).not.toHaveBeenCalled();
 await act(async()=>{await vi.advanceTimersByTimeAsync(3100);});
 expect(result.current.ready).toBe(true);
 let promise:Promise<unknown>|undefined;
 act(()=>{promise=result.current.share();expect(share).toHaveBeenCalledTimes(1);});
 await promise;expect(share.mock.calls[0]![0].files![0].name).toBe('Report.pdf');
 expect(document.querySelector('[role="dialog"]')).toBeNull();
});
it('rejects stale prepared content rather than sharing an older copy',async()=>{
 vi.useFakeTimers();const share=vi.fn(async(data:ShareData)=>{void data;});vi.stubGlobal('navigator',{canShare:()=>true,share});
 const editor=createEditor({onError:e=>{throw e;}});
 const {result}=renderHook(()=>useDocumentShare(editor,'Report',undefined,DEFAULT_PAGE_LAYOUT));
 await act(async()=>{await vi.advanceTimersByTimeAsync(3100);});
 act(()=>editor.update(()=>{$getRoot().append($createParagraphNode().append($createTextNode('Latest change')));},{discrete:true}));
 await expect(result.current.share()).rejects.toThrow('Preparing');expect(share).not.toHaveBeenCalled();
});
it('does not render a PDF in the background when the device cannot share files',async()=>{
 vi.useFakeTimers();vi.stubGlobal('navigator',{});
 const {editorToPdfBlob}=await import('../documentPdf');vi.mocked(editorToPdfBlob).mockClear();
 const editor=createEditor({onError:e=>{throw e;}});
 const {result}=renderHook(()=>useDocumentShare(editor,'Report',undefined,DEFAULT_PAGE_LAYOUT));
 expect(result.current.ready).toBe(true);
 act(()=>editor.update(()=>{$getRoot().append($createParagraphNode().append($createTextNode('Typing')));},{discrete:true}));
 await act(async()=>{await vi.advanceTimersByTimeAsync(5000);});
 expect(editorToPdfBlob).not.toHaveBeenCalled();
 await expect(result.current.share()).resolves.toBe('unavailable');
});
