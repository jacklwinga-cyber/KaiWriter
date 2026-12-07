import {useDialogFocus} from './useDialogFocus';
import { useState } from 'react';
import { loadBusinessLibrary, saveBusinessLibrary } from '../../lib/businessLibrary';
import { getUsageCounts } from '../../lib/productMetrics';
import './WorkspaceTools.css';
export function BusinessLibraryModal({onClose,onInsert,currentContent}:{onClose:()=>void;onInsert?:(text:string)=>void;currentContent?:string}) {
 useDialogFocus(onClose);
 const [library,setLibrary]=useState(loadBusinessLibrary);const [message,setMessage]=useState('');
 const [clientName,setClientName]=useState('');const [clientEmail,setClientEmail]=useState('');const [address,setAddress]=useState('');
 const [sectionTitle,setSectionTitle]=useState('');const [sectionText,setSectionText]=useState('');const [templateTitle,setTemplateTitle]=useState('');
 const save=()=>{try{saveBusinessLibrary(library);setMessage('Library saved on this device for this workspace.');}catch(e){setMessage(e instanceof Error?e.message:'Could not save library.');}};
 return <div className="kw-overlay"><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="business-title" onKeyDown={e=>{if(e.key==='Escape')onClose();}}>
 <header><h2 id="business-title">Your business library</h2><button onClick={onClose} aria-label="Close business library">×</button></header>
 <p>Reuse your business details, client information and approved text. This library stays on this device; include it in your workspace backups.</p>
 <div className="kw-grid"><label className="kw-field">Business name<input autoFocus value={library.businessName} onChange={e=>setLibrary({...library,businessName:e.target.value,brand:{...library.brand,companyName:e.target.value}})}/></label>
 <label className="kw-field">Your name<input value={library.yourName} onChange={e=>setLibrary({...library,yourName:e.target.value})}/></label>
 <label className="kw-field">Business email<input type="email" value={library.email} onChange={e=>setLibrary({...library,email:e.target.value})}/></label>
 <label className="kw-field">Brand colour<input type="color" value={library.brand.primaryColor??'#6b3fa0'} onChange={e=>setLibrary({...library,brand:{...library.brand,primaryColor:e.target.value}})}/></label></div>
 <label className="kw-field">Footer / contact line<input value={library.brand.headerText??''} onChange={e=>setLibrary({...library,brand:{...library.brand,headerText:e.target.value}})}/></label>
 <label className="kw-field">Default logo<input type="file" accept="image/png,image/jpeg" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>500_000){setMessage('Choose a logo smaller than 500 KB.');return;}const reader=new FileReader();reader.onload=()=>setLibrary({...library,brand:{...library.brand,logoDataUrl:String(reader.result)}});reader.readAsDataURL(file);}}/></label>
 <h3>Clients and recipients</h3><div className="kw-list">{library.clients.map(c=><button key={c.id} title="Remove client" onClick={()=>setLibrary({...library,clients:library.clients.filter(x=>x.id!==c.id)})}>{c.name} ×</button>)}</div>
 <div className="kw-grid"><label className="kw-field">Client name<input value={clientName} onChange={e=>setClientName(e.target.value)}/></label><label className="kw-field">Client email<input value={clientEmail} onChange={e=>setClientEmail(e.target.value)}/></label></div>
 <label className="kw-field">Client address<textarea value={address} onChange={e=>setAddress(e.target.value)}/></label>
 <button disabled={!clientName.trim()} onClick={()=>{setLibrary({...library,clients:[...library.clients,{id:crypto.randomUUID(),name:clientName.trim(),email:clientEmail,address}]});setClientName('');setClientEmail('');setAddress('');}}>Add client</button>
 <h3>Reusable sections</h3>{library.sections.map(s=><div className="kw-tools" key={s.id}><span>{s.title}</span>{onInsert&&<button onClick={()=>{onInsert(s.text);onClose();}}>Insert section</button>}<button onClick={()=>setLibrary({...library,sections:library.sections.filter(x=>x.id!==s.id)})}>Remove</button></div>)}
 <label className="kw-field">Section title<input value={sectionTitle} onChange={e=>setSectionTitle(e.target.value)}/></label><label className="kw-field">Approved text<textarea value={sectionText} maxLength={50000} onChange={e=>setSectionText(e.target.value)}/></label>
 <button disabled={!sectionTitle.trim()||!sectionText.trim()} onClick={()=>{setLibrary({...library,sections:[...library.sections,{id:crypto.randomUUID(),title:sectionTitle.trim(),text:sectionText}]});setSectionTitle('');setSectionText('');}}>Add reusable section</button>
 {currentContent&&<><h3>Save this document as a template</h3><label className="kw-field">Template name<input value={templateTitle} onChange={e=>setTemplateTitle(e.target.value)}/></label><button disabled={!templateTitle.trim()} onClick={()=>{setLibrary({...library,templates:[...library.templates,{id:crypto.randomUUID(),title:templateTitle.trim(),content:currentContent}]});setTemplateTitle('');}}>Add template</button></>}
 <h3>Saved templates</h3>{library.templates.map(t=><div className="kw-tools" key={t.id}><span>{t.title}</span><button onClick={()=>setLibrary({...library,templates:library.templates.filter(x=>x.id!==t.id)})}>Remove</button></div>)}
 <p className="kw-muted">Local usage: {getUsageCounts().export_docx??0} Word exports · {getUsageCounts().document_imported??0} imported documents. No usage data is sent to a server.</p>
 {message&&<p role="status">{message}</p>}<div className="kw-tools"><button className="kw-primary" onClick={save}>Save library</button><button onClick={onClose}>Close</button></div>
 </section></div>;
}
