import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import './ResizablePanel.css';
export function ResizablePanel({side,children,readOnly=false}:{side:'left'|'right';children:ReactNode;readOnly?:boolean}){
 const storage=`kaiwriter-panel-width-${side}`;
 const [width,setWidth]=useState(()=>{try{const n=Number(localStorage.getItem(storage));return n>=200&&n<=560?n:side==='left'?280:260;}catch{return 280;}});
 const toggle=useRef<HTMLButtonElement>(null);const [collapsed,setCollapsed]=useState(()=>window.innerWidth<=700);
 useEffect(()=>{if(typeof window.matchMedia!=='function')return;const narrow=window.matchMedia('(max-width:700px)');const update=()=>{if(narrow.matches)setCollapsed(true);};narrow.addEventListener('change',update);return()=>narrow.removeEventListener('change',update);},[]);
 useEffect(()=>{if(collapsed)toggle.current?.focus();},[collapsed]);const drag=useRef<{x:number;width:number}|null>(null);
 useEffect(()=>{try{localStorage.setItem(storage,String(width));}catch{/* Resizing still works for this session. */}},[storage,width]);
 const maximum=()=>Math.max(200,Math.min(560,window.innerWidth-180));
 const resize=(n:number)=>setWidth(Math.min(maximum(),Math.max(200,n)));
 const Collapse=side==='left'?ChevronLeft:ChevronRight;const Expand=side==='left'?ChevronRight:ChevronLeft;
 if(!children)return null;
 return <aside className={`kw-resizable-panel kw-panel-${side}${collapsed?' kw-panel-collapsed':''}`} style={{width:collapsed?26:width+10}} aria-label={`${side==='left'?'Navigation':'Tools'} panel`}>
  <div className="kw-panel-content" hidden={collapsed} inert={readOnly}>{children}</div>
  {!collapsed&&<div className="kw-panel-divider" role="separator" aria-label={`Resize ${side} panel`} aria-orientation="vertical" aria-valuemin={200} aria-valuemax={maximum()} aria-valuenow={width} tabIndex={0}
   onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();drag.current={x:e.clientX,width};e.currentTarget.setPointerCapture(e.pointerId);}}
   onPointerMove={e=>{if(drag.current){e.preventDefault();resize(drag.current.width+(e.clientX-drag.current.x)*(side==='left'?1:-1));}}}
   onPointerUp={e=>{drag.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}}
   onPointerCancel={()=>{drag.current=null;}}
   onDoubleClick={()=>setCollapsed(true)}
   onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();resize(width+(e.key==='ArrowRight'?20:-20)*(side==='left'?1:-1));}else if(e.key==='Home'){e.preventDefault();resize(200);}else if(e.key==='End'){e.preventDefault();resize(maximum());}else if(e.key==='Enter'){e.preventDefault();setCollapsed(true);}}}/>} 
  <button ref={toggle} className="kw-panel-toggle" type="button" aria-label={`${collapsed?'Expand':'Collapse'} ${side} panel`} title={`${collapsed?'Expand':'Collapse'} ${side} panel`} aria-expanded={!collapsed} onClick={()=>setCollapsed(n=>!n)}>{collapsed?<Expand size={15}/>:<Collapse size={15}/>}</button>
 </aside>;
}
