import { isTauri } from '@tauri-apps/api/core';
import {useDialogFocus} from './useDialogFocus';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveDocument } from '../../lib/documentStore';
import type { ImportedDocument } from '../../lib/importDocument';
import { recordEvent } from '../../lib/productMetrics';
import './WorkspaceTools.css';
export function ImportDocumentModal({onClose}:{onClose:()=>void}) {
 useDialogFocus(onClose);
 const navigate=useNavigate();const [result,setResult]=useState<ImportedDocument|null>(null);
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const importFile=async(file?:File)=>{if(!file)return;setBusy(true);setError('');setResult(null);
  try {const {importDocumentFile}=await import('../../lib/importDocument');setResult(await importDocumentFile(file));}
  catch(e){setError(e instanceof Error?e.message:'Could not open document.');recordEvent('import_failed');}finally{setBusy(false);}};
 const browse=async()=>{setError('');try{
  const {open}=await import('@tauri-apps/plugin-dialog');
  const path=await open({multiple:false,directory:false,filters:[{name:'Documents',extensions:['docx','doc','odt','rtf','kaiwriter','txt','md','markdown','html','htm']}]});
  if(!path||Array.isArray(path))return;
  const {readFile}=await import('@tauri-apps/plugin-fs');const bytes=await readFile(path);
  await importFile(new File([bytes],path.split(/[\\/]/).pop()??'Document'));
 }catch(e){setError(e instanceof Error?e.message:'Could not browse files.');}};
 const create=async()=>{if(!result)return;setBusy(true);try{const id=crypto.randomUUID();const {comments:wordComments,...imported}=result;const {freshCommentIds}=await import('../../lib/docxFidelity');const fresh=freshCommentIds(imported.content,wordComments??[]);await saveDocument({id,...imported,content:fresh.content,lastModified:Date.now()});if(fresh.comments.length){const {saveImportedComments}=await import('../../lib/commentStore');await saveImportedComments(id,fresh.comments);}recordEvent('document_imported');navigate(`/doc/${id}`);onClose();}catch{setError('Could not save the imported document. Your original file is unchanged.');setBusy(false);}};
 return <div className="kw-overlay" onKeyDown={e=>{if(e.key==='Escape')onClose();}}><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="import-title">
  <header><h2 id="import-title">Open an existing document</h2><button onClick={onClose} aria-label="Close import">×</button></header>
  <p>Open Word, OpenDocument, Rich Text, text, Markdown or HTML files in KaiWriter. Conversion happens on this device and your original file stays unchanged.</p>
  {isTauri()&&<button className="kw-primary" disabled={busy} onClick={()=>void browse()}>Browse files on my Mac…</button>}
  <label className="kw-field">Choose a file<input autoFocus type="file" accept=".kaiwriter,.kaiquote.json,.json,.docx,.doc,.odt,.rtf,.txt,.md,.markdown,.html,.htm" disabled={busy} onChange={e=>void importFile(e.target.files?.[0])}/></label>
  {busy&&<p role="status">Opening document…</p>}{error&&<p role="alert">{error}</p>}
  {result&&<><h3>{result.name}</h3><ul>{result.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul><button className="kw-primary" disabled={busy} onClick={()=>void create()}>Open as a new document</button></>}
  <p className="kw-muted">Complex page layouts, tracked changes and citations may need adjustment. Keep the original until you have checked the result.</p>
 </section></div>;
}
