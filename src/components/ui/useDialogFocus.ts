import {useEffect,useEffectEvent} from 'react';
export function useDialogFocus(onClose:()=>void,active=true) {
 const close=useEffectEvent(onClose);
 useEffect(()=>{
  if(!active)return;
  const previous=document.activeElement as HTMLElement|null;
  const dialog=Array.from(document.querySelectorAll<HTMLElement>('.kw-dialog')).at(-1);
  const select=()=>Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea,select,a[href],[tabindex="0"]')??[]).filter(e=>!e.hasAttribute('hidden'));
  select()[0]?.focus({preventScroll:true});
  const listener=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();close();}
   if(event.key!=='Tab')return;
   const items=select();if(!items.length)return;
   if(event.shiftKey&&document.activeElement===items[0]){event.preventDefault();items.at(-1)?.focus({preventScroll:true});}
   else if(!event.shiftKey&&document.activeElement===items.at(-1)){event.preventDefault();items[0].focus();}
  };
  document.addEventListener('keydown',listener);
  return ()=>{document.removeEventListener('keydown',listener);previous?.focus({preventScroll:true});};
 },[active]);
}
