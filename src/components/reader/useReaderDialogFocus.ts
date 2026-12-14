import {useEffect,useEffectEvent,useRef} from 'react';
export function useReaderDialogFocus(onClose:()=>void,active=true){
 const root=useRef<HTMLDivElement>(null);const close=useEffectEvent(onClose);
 useEffect(()=>{if(!active)return;const previous=document.activeElement as HTMLElement|null;const controls=()=>Array.from(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,a[href]')??[]);controls()[0]?.focus({preventScroll:true});const handler=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();close();}if(e.key==='Tab'){const list=controls();if(e.shiftKey&&document.activeElement===list[0]){e.preventDefault();list.at(-1)?.focus({preventScroll:true});}else if(!e.shiftKey&&document.activeElement===list.at(-1)){e.preventDefault();list[0]?.focus({preventScroll:true});}}};document.addEventListener('keydown',handler);return()=>{document.removeEventListener('keydown',handler);previous?.focus({preventScroll:true});};},[active]);return root;
}
