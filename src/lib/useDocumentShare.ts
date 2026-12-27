import {useEffect,useRef,useState} from 'react';
import type {LexicalEditor,EditorState} from 'lexical';
import type {DocumentBranding} from './branding';
import type {PageLayout} from './pageLayout';
import {exportFilename} from './exportPlainText';
import {isTauri} from '@tauri-apps/api/core';
import {shareFile} from './shareFile';

/** How long editing must pause before the PDF for Share is rebuilt. Building it renders every page. */
export const SHARE_PREPARE_DELAY_MS=3000;

/** Whether this device can hand a file to the system share menu at all. */
export function deviceCanShareFiles():boolean {
 try{
  if(isTauri())return true;
  return typeof navigator!=='undefined'&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[new File([''],'document.pdf',{type:'application/pdf'})]});
 }catch{return false;}
}

/** Prepare outside the click handler so the OS chooser retains user activation. */
export function useDocumentShare(editor:LexicalEditor,name:string,branding:DocumentBranding|undefined,layout:PageLayout) {
 // Without a device share menu there is nothing to prepare: Share explains that straight away,
 // and no PDF is rendered in the background while the person types.
 const [canShare]=useState(deviceCanShareFiles);
 const [ready,setReady]=useState(!canShare);
 const [error,setError]=useState('');
 const prepared=useRef<{file:File;content:string;settings:string}|null>(null);
 const settings=JSON.stringify({name,branding,layout});
 useEffect(()=>{
  if(!canShare)return;
  let disposed=false;let generation=0;let timer:ReturnType<typeof setTimeout>;
  const prepare=(state:EditorState)=>{
   const request=++generation;prepared.current=null;setReady(false);setError('');clearTimeout(timer);
   timer=setTimeout(()=>{
    void import('./documentPdf').then(async({editorToPdfBlob})=>{
     const blob=await editorToPdfBlob(editor,name,layout,state,branding);
     if(disposed||request!==generation)return;
     prepared.current={file:new File([blob],exportFilename(name,'pdf'),{type:blob.type}),content:JSON.stringify(state.toJSON()),settings};setReady(true);
    }).catch(reason=>{if(!disposed&&request===generation)setError(reason instanceof Error?reason.message:'Could not prepare the document for sharing.');});
   },SHARE_PREPARE_DELAY_MS);
  };
  prepare(editor.getEditorState());
  const unregister=editor.registerUpdateListener(({editorState,dirtyElements,dirtyLeaves})=>{if(dirtyElements.size||dirtyLeaves.size)prepare(editorState);});
  return()=>{disposed=true;++generation;clearTimeout(timer);unregister();prepared.current=null;};
 // The serialized settings cover all export inputs without restarting on object identity changes.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[editor,settings,canShare]);
 const share=():Promise<'shared'|'cancelled'|'unavailable'>=>{
  if(!canShare)return Promise.resolve('unavailable');
  const copy=prepared.current;
  if(!copy||copy.settings!==settings||copy.content!==JSON.stringify(editor.getEditorState().toJSON()))return Promise.reject(new Error(error||'Preparing your latest changes. Press Share again in a moment.'));
  // Call synchronously in the click event. No export, save, effect or timer before this.
  return shareFile(copy.file);
 };
 return {ready,error,share};
}
