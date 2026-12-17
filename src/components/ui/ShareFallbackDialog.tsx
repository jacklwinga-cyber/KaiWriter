import {useState} from 'react';
import {createPortal} from 'react-dom';

/**
 * Share on browsers without a device share menu for files (most desktop browsers): offer the
 * ways that work everywhere instead of a dead end.
 */
export function ShareFallbackDialog({name,onClose,onSavePdf,onSaveWord,getText}:{name:string;onClose:()=>void;onSavePdf:()=>void;onSaveWord:()=>void;getText:()=>string}){
 const [status,setStatus]=useState('');
 const copy=async()=>{try{await navigator.clipboard.writeText(getText());setStatus('Text copied. Paste it into an e-mail or message.');}catch{setStatus('Copying was blocked by the browser. Select the text in the document and copy it instead.');}};
 const email=()=>{const subject=encodeURIComponent(name);const body=encodeURIComponent(`Please find "${name}" attached.\n\n(Save it as PDF or Word from KaiWriter first, then attach the file here.)`);window.location.href=`mailto:?subject=${subject}&body=${body}`;};
 return createPortal(<div className="kw-overlay" onKeyDown={event=>{if(event.key==='Escape')onClose();}}><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="share-title"><header><h2 id="share-title">Share “{name}”</h2><button onClick={onClose} aria-label="Close sharing">×</button></header>
  <p>This browser can't send files to other apps directly. Save a copy to attach, or copy the text.</p>
  <div className="kw-tools" style={{flexDirection:'column',alignItems:'stretch'}}>
   <button className="kw-primary" onClick={()=>{onClose();onSavePdf();}}>Save as PDF to attach…</button>
   <button onClick={()=>{onClose();onSaveWord();}}>Save as Word (.docx) to attach…</button>
   <button onClick={()=>void copy()}>Copy text</button>
   <button onClick={email}>Start an e-mail…</button>
  </div>
  {status&&<p role="status">{status}</p>}
  <p><small>On a phone or tablet, or in Safari and Edge, Share opens your device's share menu instead.</small></p>
  <footer><button onClick={onClose}>Close</button></footer></section></div>,document.body);
}
