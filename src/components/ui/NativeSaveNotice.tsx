import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
type Receipt={filename:string;path?:string;confirmed:boolean;fallback?:boolean};
export function NativeSaveNotice(){
 const [receipt,setReceipt]=useState<Receipt|null>(null);
 useEffect(()=>{const show=(event:Event)=>{const value=(event as CustomEvent<Receipt>).detail;if(value&&typeof value.filename==='string')setReceipt(value);};window.addEventListener('kaiwriter-save-receipt',show);return()=>window.removeEventListener('kaiwriter-save-receipt',show);},[]);
 // The notice sits over the page, so it closes itself (or with Escape) instead of hiding buttons underneath.
 useEffect(()=>{if(!receipt)return;const timer=setTimeout(()=>setReceipt(null),receipt.fallback?15000:10000);const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setReceipt(null);};document.addEventListener('keydown',key);return()=>{clearTimeout(timer);document.removeEventListener('keydown',key);};},[receipt]);
 return receipt?createPortal(<aside role="status" className="kw-notice" style={{position:'fixed',bottom:24,left:'max(12px, 12%)',right:12,zIndex:10000,maxWidth:900,overflowWrap:'anywhere'}}>
 <strong>{receipt.confirmed?'File saved':'Download requested'}: {receipt.filename}</strong>
 <p>{receipt.confirmed?`Location: ${receipt.path}`:'Your browser manages the download. Check its Downloads list to confirm completion; KaiWriter cannot verify that it finished saving.'}</p>
 {receipt.fallback&&<p>The macOS save window was unavailable, so a new copy was saved to Downloads.</p>}
 <button type="button" onClick={()=>setReceipt(null)}>Dismiss save confirmation</button>
 </aside>,document.body):null;
}
