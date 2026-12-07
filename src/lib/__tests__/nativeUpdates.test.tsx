import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,cleanup,render,screen} from '@testing-library/react';
import {NativeUpdates} from '../../components/ui/NativeUpdates';
const mocks=vi.hoisted(()=>({invoke:vi.fn(),check:vi.fn(),relaunch:vi.fn(),download:vi.fn(),install:vi.fn(),close:vi.fn()}));
vi.mock('@tauri-apps/api/core',()=>({isTauri:()=>true,invoke:mocks.invoke}));
vi.mock('@tauri-apps/plugin-updater',()=>({check:mocks.check}));
vi.mock('@tauri-apps/plugin-process',()=>({relaunch:mocks.relaunch}));
beforeEach(()=>{
 vi.useFakeTimers();vi.resetAllMocks();window.history.replaceState({},'', '/app');
 Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});
 mocks.invoke.mockResolvedValue({enabled:true,singleWindow:true});mocks.download.mockResolvedValue(undefined);mocks.install.mockResolvedValue(undefined);mocks.close.mockResolvedValue(undefined);
 mocks.check.mockResolvedValue({version:'0.2.34',download:mocks.download,install:mocks.install,close:mocks.close});
});
afterEach(()=>{cleanup();vi.useRealTimers();});
it('does not contact the update feed before the signed release gate is enabled',async()=>{
 mocks.invoke.mockResolvedValue({enabled:false,singleWindow:true});render(<NativeUpdates/>);
 await act(async()=>{window.dispatchEvent(new Event('kaiwriter-check-native-update'));await vi.advanceTimersByTimeAsync(1000);});
 expect(mocks.check).not.toHaveBeenCalled();expect(mocks.install).not.toHaveBeenCalled();
});
it('downloads a verified update but waits for idle Home before installation and restart',async()=>{
 window.history.replaceState({},'', '/doc/test');render(<NativeUpdates/>);
 await act(async()=>{await vi.advanceTimersByTimeAsync(60000);});
 expect(mocks.download).toHaveBeenCalledOnce();expect(mocks.install).not.toHaveBeenCalled();
 window.history.replaceState({},'', '/app');
 await act(async()=>{await vi.advanceTimersByTimeAsync(15000);});
 expect(mocks.install).toHaveBeenCalledOnce();expect(mocks.relaunch).toHaveBeenCalledOnce();
});
it('never installs after a rejected download or signature verification',async()=>{
 mocks.download.mockRejectedValue(new Error('signature mismatch'));render(<NativeUpdates/>);
 await act(async()=>{await vi.advanceTimersByTimeAsync(60000);});
 expect(mocks.install).not.toHaveBeenCalled();expect(mocks.relaunch).not.toHaveBeenCalled();expect(screen.getByRole('status').textContent).toContain('Could not verify');
});
it('does not replace the app with another native window or Settings open',async()=>{
 mocks.invoke.mockResolvedValue({enabled:true,singleWindow:false});render(<NativeUpdates/>);
 await act(async()=>{await vi.advanceTimersByTimeAsync(45000);});expect(mocks.install).not.toHaveBeenCalled();
 mocks.invoke.mockResolvedValue({enabled:true,singleWindow:true});const settings=document.createElement('dl');settings.setAttribute('aria-label','Installed version');document.body.append(settings);
 await act(async()=>{await vi.advanceTimersByTimeAsync(30000);});expect(mocks.install).not.toHaveBeenCalled();settings.remove();
});
it('preserves the running app when installation fails',async()=>{
 mocks.install.mockRejectedValue(new Error('permission denied'));render(<NativeUpdates/>);
 await act(async()=>{await vi.advanceTimersByTimeAsync(45000);});
 expect(mocks.relaunch).not.toHaveBeenCalled();expect(screen.getByRole('status').textContent).toContain('could not be installed');
});
