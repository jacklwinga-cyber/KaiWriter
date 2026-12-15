import { useEffect, useRef } from 'react';
import { isTauri } from '@tauri-apps/api/core';

export function dispatchFileAction(action: string) {
  window.dispatchEvent(new CustomEvent('kaiwriter-file-action',{detail:action}));
}
export function useFileActions(handler: (action:string)=>void|Promise<void>) {
  const latest=useRef(handler);
  useEffect(()=>{latest.current=handler;});
  useEffect(()=>{
    const run=(action:string)=>{try{void Promise.resolve(latest.current(action)).catch(console.error);}catch(error){console.error(error);}};
    const local=(e:Event)=>run((e as CustomEvent<string>).detail);
    const keys=(e:KeyboardEvent)=>{
      if(isTauri()||!(e.metaKey||e.ctrlKey)||e.altKey||document.querySelector('[aria-modal="true"]'))return;
      // Ctrl+N, Ctrl+O and Ctrl+P only without Shift: Ctrl+Shift+N is Word's Normal style and Ctrl+Shift+P its font size.
      const action=({n:e.shiftKey?'':'new',o:e.shiftKey?'':'open',s:e.shiftKey?'saveas':'save',p:e.shiftKey?'':'print'} as Record<string,string>)[e.key.toLowerCase()];
      if(action){e.preventDefault();run(action);}
    };
    window.addEventListener('kaiwriter-file-action',local);window.addEventListener('keydown',keys);
    let disposed=false;let unlisten:(()=>void)|undefined;
    if(isTauri())void import('@tauri-apps/api/event').then(m=>m.listen<string>('file-menu',e=>run(e.payload))).then(fn=>{if(disposed)fn();else unlisten=fn;}).catch(console.error);
    return()=>{disposed=true;unlisten?.();window.removeEventListener('kaiwriter-file-action',local);window.removeEventListener('keydown',keys);};
  },[]);
}
