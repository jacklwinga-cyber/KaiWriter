import {useEffect,useRef,useState} from 'react';
import type {LexicalEditor,EditorState} from 'lexical';
import type {DocumentBranding} from './branding';
import type {PageLayout} from './pageLayout';
import {exportFilename} from './exportPlainText';
import {shareFile} from './shareFile';

/** Prepare outside the click handler so the OS chooser retains user activation. */
export function useDocumentShare(editor:LexicalEditor,name:string,branding:DocumentBranding|undefined,layout:PageLayout) {
 const [ready,setReady]=useState(false);
 const [error,setError]=useState('');
 const prepared=useRef<{file:File;content:string;settings:string}|null>(null);
 const settings=JSON.stringify({name,branding,layout});
 useEffect(()=>{
  let disposed=false;let generation=0;let timer:ReturnType<typeof setTimeout>;
  const prepare=(state:EditorState)=>{
   const request=++generation;prepared.current=null;setReady(false);setError('');clearTimeout(timer);
   timer=setTimeout(()=>{
    void import('./documentPdf').then(async({editorToPdfBlob})=>{
     const blob=await editorToPdfBlob(editor,name,layout,state);
     if(disposed||request!==generation)return;
     prepared.current={file:new File([blob],exportFilename(name,'pdf'),{type:blob.type}),content:JSON.stringify(state.toJSON()),settings};setReady(true);
    }).catch(reason=>{if(!disposed&&request===generation)setError(reason instanceof Error?reason.message:'Could not prepare the document for sharing.');});
   },800);
  };
  prepare(editor.getEditorState());
  const unregister=editor.registerUpdateListener(({editorState,dirtyElements,dirtyLeaves})=>{if(dirtyElements.size||dirtyLeaves.size)prepare(editorState);});
  return()=>{disposed=true;++generation;clearTimeout(timer);unregister();prepared.current=null;};
 // The serialized settings cover all export inputs without restarting on object identity changes.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[editor,settings]);
 const share=():Promise<'shared'|'cancelled'|'unavailable'>=>{
  const copy=prepared.current;
  if(!copy||copy.settings!==settings||copy.content!==JSON.stringify(editor.getEditorState().toJSON()))return Promise.reject(new Error(error||'Preparing your latest changes. Press Share again in a moment.'));
  // Call synchronously in the click event. No export, save, effect or timer before this.
  return shareFile(copy.file);
 };
 return {ready,error,share};
}
