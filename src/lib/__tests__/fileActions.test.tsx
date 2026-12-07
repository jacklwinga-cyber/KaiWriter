import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {describe,it,expect,vi} from 'vitest';
import {dispatchFileAction,useFileActions} from '../useFileActions';
vi.mock('@tauri-apps/api/core',()=>({isTauri:()=>false}));
function Harness({handler}:{handler:(action:string)=>void}){useFileActions(handler);return null;}
describe('file action routing',()=>{
 it('routes menu actions to the current document handler and removes listeners on close',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);const first=vi.fn();const next=vi.fn();
  await act(async()=>root.render(<Harness handler={first}/>));
  await act(async()=>dispatchFileAction('properties'));expect(first).toHaveBeenCalledWith('properties');
  await act(async()=>root.render(<Harness handler={next}/>));
  await act(async()=>dispatchFileAction('saveas'));expect(next).toHaveBeenCalledWith('saveas');expect(first).toHaveBeenCalledTimes(1);
  await act(async()=>root.unmount());dispatchFileAction('open');expect(next).toHaveBeenCalledTimes(1);host.remove();
 });
 it('reserves Command/Control S and Shift S for Save and Save As',async()=>{
  const host=document.createElement('div');const root=createRoot(host);const handler=vi.fn();
  await act(async()=>root.render(<Harness handler={handler}/>));
  await act(async()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'s',ctrlKey:true,cancelable:true})));
  await act(async()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'S',metaKey:true,shiftKey:true,cancelable:true})));
  expect(handler.mock.calls.map(c=>c[0])).toEqual(['save','saveas']);
  await act(async()=>root.unmount());
 });
});
