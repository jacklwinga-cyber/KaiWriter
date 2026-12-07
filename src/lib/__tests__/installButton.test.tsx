import {afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup,act} from '@testing-library/react';
import {PwaProvider} from '../../contexts/PwaProvider';
import {InstallAppButton} from '../../components/ui/InstallAppButton';
vi.mock('@tauri-apps/api/core',()=>({isTauri:()=>false}));
function setup(installed=false){vi.stubGlobal('matchMedia',()=>({matches:installed,addEventListener:vi.fn(),removeEventListener:vi.fn()}));render(<PwaProvider><InstallAppButton/></PwaProvider>);}
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
describe('installation controls',()=>{
 it('explains manual installation when the browser does not expose a prompt',()=>{setup();fireEvent.click(screen.getByRole('button',{name:'Install app'}));expect(screen.getByRole('dialog',{name:'Install KaiWriter'})).toBeTruthy();expect(screen.getByText('Mac — Safari')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Done'}));expect(screen.queryByRole('dialog')).toBeNull();});
 it('uses the browser prompt when it is available',async()=>{setup();const prompt=vi.fn(async()=>{});const event=new Event('beforeinstallprompt',{cancelable:true});Object.assign(event,{prompt,userChoice:Promise.resolve({outcome:'accepted'})});act(()=>window.dispatchEvent(event));expect(event.defaultPrevented).toBe(true);await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Install app'})));expect(prompt).toHaveBeenCalledOnce();});
 it('hides installation controls inside an installed app window',()=>{setup(true);expect(screen.queryByRole('button',{name:'Install app'})).toBeNull();});
});
