import { LOCAL_ONLY } from '../../lib/deploymentMode';
import { useState } from 'react';
import { useReaderDialogFocus } from '../reader/useReaderDialogFocus';
import type { TemplateAssistResult } from '../../lib/aiTemplateAssist';
import './WorkspaceTools.css';
interface Props {isOpen:boolean;templateName?:string;placeholderCount:number;onClose:()=>void;onGenerate:(brief:string,online:boolean)=>Promise<TemplateAssistResult>;onApply:(result:TemplateAssistResult)=>Promise<void>;}
export function KaiAssistModal({isOpen,templateName,placeholderCount,onClose,onGenerate,onApply}:Props) {
 const [brief,setBrief]=useState('');const [online,setOnline]=useState(false);const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');const [preview,setPreview]=useState<TemplateAssistResult|null>(null);
 const dialogRef=useReaderDialogFocus(onClose,isOpen);
 if(!isOpen)return null;
 const generate=async()=>{setBusy(true);setError('');try{setPreview(await onGenerate(brief,online));}catch(e){setError(e instanceof Error?e.message:'Could not prepare preview.');}finally{setBusy(false);}};
 const apply=async()=>{if(!preview)return;setBusy(true);try{await onApply(preview);setPreview(null);onClose();}catch(e){setError(e instanceof Error?e.message:'Could not apply changes.');}finally{setBusy(false);}};
 return <div ref={dialogRef} className="kw-overlay"><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="assist-title">
 <header><h2 id="assist-title">Fill document details</h2><button onClick={onClose} aria-label="Close assistance">×</button></header>
 <p>{templateName??'Your document'} · {placeholderCount} placeholders. Review proposed changes before applying them.</p>
 {placeholderCount===0&&<p role="status">No bracketed fields were found. Local assistance fills placeholders such as [Client Name]; it does not rewrite a finished document. Use Writing Suggestions for clarity checks.</p>}
 <label className="kw-field">Describe this document<textarea autoFocus value={brief} maxLength={4000} onChange={e=>{setBrief(e.target.value);setPreview(null);}} placeholder="A project proposal for a client, including scope, timeline and deliverables"/></label>
 {!LOCAL_ONLY && <label><input type="checkbox" checked={online} onChange={e=>{setOnline(e.target.checked);setPreview(null);}}/> Use online AI. Sends this brief and an excerpt of the document through the configured service to Anthropic.</label>}
 {!online&&<p className="kw-muted">Local fill uses simple placeholder rules. It does not generate professional advice or send text online.</p>}
 {error&&<p role="alert">{error}</p>}
 {preview&&<><h3>Review proposed changes</h3><p>{preview.summary}</p>{Object.entries(preview.replacements).map(([from,to])=><label className="kw-field" key={from}>{from}<input value={to} onChange={e=>setPreview({...preview,replacements:{...preview.replacements,[from]:e.target.value}})}/></label>)}</>}
 <div className="kw-tools"><button disabled={busy||!brief.trim()||placeholderCount===0} onClick={()=>void generate()}>{busy?'Working…':'Generate preview'}</button>{preview&&<button className="kw-primary" disabled={busy} onClick={()=>void apply()}>Apply approved changes</button>}<button onClick={onClose}>Cancel</button></div>
 </section></div>;
}
