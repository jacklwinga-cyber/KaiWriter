import {it,expect,vi,afterEach} from 'vitest';
import {renderHook,act,cleanup} from '@testing-library/react';
import {useOpenDocument} from '../useOpenDocument';
vi.mock('@tauri-apps/api/core',()=>({isTauri:()=>false}));
vi.mock('react-router-dom',()=>({useNavigate:()=>vi.fn()}));
vi.mock('../openingTools',()=>({preloadOpeningTools:vi.fn(),loadLocalReader:vi.fn(),loadEmailReader:vi.fn(),loadWorkbookReader:vi.fn()}));
import {preloadOpeningTools} from '../openingTools';
afterEach(()=>{cleanup();vi.restoreAllMocks();});
it('opens the file chooser in the click task without loading converters or readers',()=>{
 const click=vi.spyOn(HTMLInputElement.prototype,'click').mockImplementation(()=>{});
 const {result}=renderHook(()=>useOpenDocument());
 act(()=>{result.current.open();expect(click).toHaveBeenCalledTimes(1);expect(preloadOpeningTools).not.toHaveBeenCalled();});
 const picker=document.querySelector<HTMLInputElement>('body > input[type="file"]');expect(picker?.accept).toContain('.docx');
 act(()=>{picker?.dispatchEvent(new Event('cancel'));});expect(document.querySelector('body > input[type="file"]')).toBeNull();
});

it('uses the native showPicker API immediately when available',()=>{
 const show=vi.fn();
 Object.defineProperty(HTMLInputElement.prototype,'showPicker',{configurable:true,value:show});
 const click=vi.spyOn(HTMLInputElement.prototype,'click').mockImplementation(()=>{});
 try{const {result}=renderHook(()=>useOpenDocument());act(()=>result.current.open());expect(show).toHaveBeenCalledTimes(1);expect(click).not.toHaveBeenCalled();expect(preloadOpeningTools).not.toHaveBeenCalled();}
 finally{delete (HTMLInputElement.prototype as Partial<HTMLInputElement>).showPicker;}
});
it('falls back immediately if showPicker is rejected',()=>{
 Object.defineProperty(HTMLInputElement.prototype,'showPicker',{configurable:true,value:()=>{throw new DOMException('Unsupported','NotSupportedError');}});
 const click=vi.spyOn(HTMLInputElement.prototype,'click').mockImplementation(()=>{});
 try{const {result}=renderHook(()=>useOpenDocument());act(()=>result.current.open());expect(click).toHaveBeenCalledTimes(1);}
 finally{delete (HTMLInputElement.prototype as Partial<HTMLInputElement>).showPicker;}
});
