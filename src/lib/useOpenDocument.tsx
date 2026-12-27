import {preloadOpeningTools,loadLocalReader,loadEmailReader,loadWorkbookReader} from './openingTools';
import {lazy,Suspense} from 'react';
import {isReaderFile,READER_EXTENSIONS,WORKBOOK_EXTENSIONS} from './readerFormats';
import {PRESENTATION_EXTENSIONS,TEXT_EXTENSIONS} from './fileFormats';
// eslint-disable-next-line react-refresh/only-export-components
const WorkbookReader=lazy(()=>loadWorkbookReader().then(m=>({default:m.WorkbookReader})));
// eslint-disable-next-line react-refresh/only-export-components
const EmailReader=lazy(()=>loadEmailReader().then(m=>({default:m.EmailReader})));
// eslint-disable-next-line react-refresh/only-export-components
const LocalReader=lazy(()=>loadLocalReader().then(m=>({default:m.LocalReader})));
import {useCallback,useEffect,useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {isTauri} from '@tauri-apps/api/core';
import {saveDocument} from './documentStore';
import {getStorageOwner} from './idb';
export function useOpenDocument(beforeNavigate?:()=>Promise<void>) {
 const before=useRef(beforeNavigate);useEffect(()=>{before.current=beforeNavigate;},[beforeNavigate]);
 const [choosing,setChoosing]=useState(false);
 const [readerFile,setReaderFile]=useState<File|null>(null);const [readerSafety,setReaderSafety]=useState<string[]>([]);
 const navigate=useNavigate();const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
 const controller=useRef<AbortController|null>(null);const input=useRef<HTMLInputElement|null>(null);
 useEffect(()=>()=>{controller.current?.abort();input.current?.remove();},[]);
 useEffect(()=>{if(isTauri())void import('@tauri-apps/plugin-dialog').catch(()=>{});},[]);
 const importFile=useCallback(async(file:File,asDocument=false)=>{
  if(controller.current)return;
  preloadOpeningTools(file.name);
  // Safety check first: programs, disguised, damaged and password-protected files never reach the importers or readers.
  let cautions:string[]=[];
  try{const {inspectFile,safetySummary}=await import('./fileSafety');const safety=await inspectFile(file);
   if(safety.level==='blocked'){setMessage(safetySummary(safety));return;}
   cautions=safety.findings.map(finding=>finding.message);}
  catch{/* the importers keep their own limits */}
  if(!asDocument&&isReaderFile(file.name)){if(file.size>25*1024*1024){setMessage('Choose a file smaller than 25 MB.');return;}setReaderSafety(cautions);setReaderFile(file);return;}
  const abort=new AbortController();controller.current=abort;setBusy(true);setMessage(`Opening ${file.name}…`);const scope=getStorageOwner();
  try {
   const {importDocumentFile,freshCommentIds}=await import('./importDocument');const result=await importDocumentFile(file,abort.signal,message=>{if(!abort.signal.aborted)setMessage(message);});
   if(abort.signal.aborted)return;
   await before.current?.();if(abort.signal.aborted)return;
   setMessage('Saving your local copy…');const id=crypto.randomUUID();const {comments:wordComments,...imported}=result;const fresh=freshCommentIds(imported.content,wordComments??[]);await saveDocument({id,...imported,content:fresh.content,importWarnings:[...cautions.map(text=>`Safety check: ${text}`),...result.warnings],lastModified:Date.now()},scope);if(fresh.comments.length){const {saveImportedComments}=await import('./commentStore');await saveImportedComments(id,fresh.comments,scope);}
   setMessage('');navigate(`/doc/${id}?imported=1`);
  }catch(error){if(!abort.signal.aborted)setMessage(error instanceof Error?error.message:'Could not open this file. Your original is unchanged.');}
  finally{controller.current=null;setBusy(false);}
 },[navigate]);
 useEffect(()=>{
  if(!isTauri())return;
  let stopped=false;let running=false;
  const poll=async()=>{
   if(stopped||running||controller.current||readerFile)return;
   running=true;
   try{const {invoke}=await import('@tauri-apps/api/core');const file=await invoke<{name:string;bytes:number[]}|null>('take_open_file');
    if(file&&!stopped)await importFile(new File([new Uint8Array(file.bytes)],file.name));
   }catch(error){if(!stopped)setMessage(error instanceof Error?error.message:String(error));}
   finally{running=false;}
  };
  void poll();const timer=setInterval(()=>void poll(),1000);
  return()=>{stopped=true;clearInterval(timer);};
 },[importFile,readerFile]);
 // Files sent by the system: "Open with KaiWriter" / default app (installed web app on Windows, Mac,
 // ChromeOS, Linux), and the share sheet (Android), which the service worker keeps for us.
 const opened=useRef(false);
 useEffect(()=>{
  const queue=(window as unknown as {launchQueue?:{setConsumer:(fn:(p:{files?:{getFile:()=>Promise<File>}[]})=>void)=>void}}).launchQueue;
  queue?.setConsumer(params=>{const handle=params.files?.[0];if(handle)void handle.getFile().then(importFile).catch(()=>setMessage('Could not open this file. Your original is unchanged.'));});
  const url=new URL(window.location.href);
  if(url.searchParams.get('shared')!=='1'||opened.current||!('caches' in window))return;
  opened.current=true;url.searchParams.delete('shared');window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash);
  void (async()=>{try{
   const box=await caches.open('kaiwriter-shared');const saved=await box.match('/shared/file');if(!saved)return;
   const name=decodeURIComponent(saved.headers.get('x-kw-name')??'Shared file');
   // Some apps share a file without an extension: name it from its type so it opens the right way.
   const ext:Record<string,string>={'application/pdf':'pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx','application/vnd.oasis.opendocument.text':'odt','application/rtf':'rtf','application/msword':'doc','text/rtf':'rtf','application/epub+zip':'epub','text/plain':'txt','text/markdown':'md','text/html':'html'};const blob=await saved.blob();await caches.delete('kaiwriter-shared');
   await importFile(new File([blob],/\.[a-z0-9]{2,9}$/i.test(name)||!ext[blob.type]?name:`${name}.${ext[blob.type]}`,{type:blob.type}));
  }catch{setMessage('Could not open the shared item.');}})();
 },[importFile]);
 const open=useCallback(()=>{
  if(controller.current)return;
  setMessage('');
  if(isTauri()) {
   void (async()=>{try{
    // The Mac's own file window first; if this build lacks it or it fails, use the dialog plugin instead.
    if(navigator.platform.toLowerCase().includes('mac')){setMessage('Opening the file window…');let native=true;try{const {invoke}=await import('@tauri-apps/api/core');const result=await invoke<{name:string;bytes:number[]}|null>('pick_document_file');setMessage('');if(result)await importFile(new File([new Uint8Array(result.bytes)],result.name));}catch{native=false;setMessage('');}if(native)return;}
    const {open:pick}=await import('@tauri-apps/plugin-dialog');const path=await pick({multiple:false,directory:false,filters:[{name:'Documents',extensions:['docx','doc','odt','rtf','kaiwriter','txt','md','markdown','html','htm',...READER_EXTENSIONS]}]});if(!path||Array.isArray(path))return;
    const {stat,readFile}=await import('@tauri-apps/plugin-fs');if((await stat(path)).size>25*1024*1024)throw new Error('Choose a document smaller than 25 MB.');
    const bytes=await readFile(path);await importFile(new File([bytes],path.split(/[\\/]/).pop()??'Document'));
   }catch(error){setMessage(error instanceof Error?error.message:String(error));}})();
   return;
  }
  // Open the system picker in the original click task, before any asynchronous import.
  input.current?.remove();setChoosing(true);setMessage('Choose a document in the system file window. If it did not appear, choose Try again.');const picker=document.createElement('input');input.current=picker;picker.type='file';picker.accept=[...new Set(['.docx','.doc','.dotx','.docm','.dotm','.odt','.rtf','.kaiwriter','.json','.txt','.md','.markdown','.html','.htm',...PRESENTATION_EXTENSIONS.map(e=>'.'+e),...TEXT_EXTENSIONS.map(e=>'.'+e),...READER_EXTENSIONS.map(e=>'.'+e)])].join(',');// Kept in the page but out of sight: Safari will not open the window for a hidden input.
  picker.setAttribute('aria-hidden','true');picker.tabIndex=-1;Object.assign(picker.style,{position:'fixed',left:'-9999px',top:'0',width:'1px',height:'1px',opacity:'0'});
  picker.onchange=()=>{setChoosing(false);setMessage('');const file=picker.files?.[0];picker.remove();input.current=null;if(file)void importFile(file);};
  picker.oncancel=()=>{setChoosing(false);setMessage('');picker.remove();input.current=null;};document.body.append(picker);
  // showPicker asks the browser directly, without dispatching a synthetic click.
  // Both paths stay in the user's original gesture; no downloads or imports run first.
  // Safari and the Mac's web view open it reliably with click(); other browsers with showPicker.
  const webkit=/AppleWebKit/.test(navigator.userAgent)&&!/Chrome|Chromium|Edg|OPR|jsdom/.test(navigator.userAgent);
  try{if(!webkit&&typeof picker.showPicker==='function')picker.showPicker();else picker.click();}
  catch{try{picker.click();}catch{picker.remove();input.current=null;setChoosing(false);setMessage('The file window could not open. Try Open again.');}}
 },[importFile]);
 const status=message?<div className="kw-notice" role={busy||choosing?'status':'alert'}>{message} {choosing?<><button onClick={open}>Try again</button><button onClick={()=>{input.current?.remove();input.current=null;setChoosing(false);setMessage('');}}>Cancel</button></>:busy?<button onClick={()=>{controller.current?.abort();setMessage('Opening cancelled. Your original is unchanged.');}}>Cancel opening</button>:<button onClick={()=>setMessage('')}>Dismiss</button>}</div>:null;
 const notice=<>{status}{readerFile&&readerSafety.length>0&&<div className="kw-safety-banner" role="alert"><strong>Safety check</strong><ul>{readerSafety.map(text=><li key={text}>{text}</li>)}</ul><button onClick={()=>setReaderSafety([])}>Dismiss</button></div>}{readerFile&&<Suspense fallback={<div className="kw-notice" role="status">Loading reader…</div>}>{WORKBOOK_EXTENSIONS.includes(readerFile.name.split('.').pop()?.toLowerCase()??'')?<WorkbookReader file={readerFile} onClose={()=>setReaderFile(null)}/>:/\.(eml|msg)$/i.test(readerFile.name)?<EmailReader file={readerFile} onClose={()=>setReaderFile(null)} onOpenFile={(next,asDocument)=>{setReaderFile(null);void importFile(next,asDocument);}}/>:<LocalReader file={readerFile} onClose={()=>setReaderFile(null)}/>}</Suspense>}</>;
 return {open,notice,busy};
}
