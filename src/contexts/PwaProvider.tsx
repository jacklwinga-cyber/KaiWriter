import {prepareAppUpdate} from '../lib/prepareAppUpdate';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {isTauri} from '@tauri-apps/api/core';
import {PwaContext} from './PwaContext';
import './Pwa.css';
import {safeForAppUpdate,canSaveForAppUpdate} from '../lib/appUpdateSafety';
interface InstallPrompt extends Event {
  prompt:()=>Promise<void>;
  userChoice:Promise<{outcome:'accepted'|'dismissed'}>;
}
export function PwaProvider({children}:{children:ReactNode}){
  const [installed,setInstalled]=useState(()=>isTauri()||matchMedia('(display-mode: standalone)').matches||Boolean((navigator as Navigator&{standalone?:boolean}).standalone));
  const [canPrompt,setCanPrompt]=useState(false);
  const [updating,setUpdating]=useState(false);
  const [updateReady,setUpdateReady]=useState(false);const [updateMessage,setUpdateMessage]=useState('');
  const prompt=useRef<InstallPrompt|null>(null);const waiting=useRef<ServiceWorker|null>(null);
  const reloadOnChange=useRef(false);const lastActivity=useRef(0);
  useEffect(()=>{
    const install=(e:Event)=>{e.preventDefault();prompt.current=e as InstallPrompt;setCanPrompt(true);};
    const done=()=>{prompt.current=null;setCanPrompt(false);setInstalled(true);};
    const media=matchMedia('(display-mode: standalone)');
    const change=()=>setInstalled(media.matches||Boolean((navigator as Navigator&{standalone?:boolean}).standalone));
    window.addEventListener('beforeinstallprompt',install);window.addEventListener('appinstalled',done);media.addEventListener('change',change);
    return()=>{window.removeEventListener('beforeinstallprompt',install);window.removeEventListener('appinstalled',done);media.removeEventListener('change',change);};
  },[]);
  useEffect(()=>{
    if(isTauri()||!import.meta.env.PROD||!('serviceWorker'in navigator)||!/^https?:$/.test(location.protocol))return;
    lastActivity.current=Date.now();
    let active=true;let timer:ReturnType<typeof setInterval>|undefined;let retry:ReturnType<typeof setInterval>|undefined;let registration:ServiceWorkerRegistration|undefined;let reloading=false;let pendingController=false;
    let controlled=Boolean(navigator.serviceWorker.controller);
    let savedEditor:{path:string;activity:number}|null=null;let preparing=false;
    const savedEditorSafe=()=>Boolean(savedEditor&&savedEditor.path===location.pathname&&savedEditor.activity===lastActivity.current&&canSaveForAppUpdate(document,location.pathname,Date.now()-lastActivity.current));
    const prepareIdleEditor=async()=>{
      if(preparing)return false;
      if(!canSaveForAppUpdate(document,location.pathname,Date.now()-lastActivity.current))return false;
      preparing=true;const path=location.pathname,activity=lastActivity.current;
      try{if(!await prepareAppUpdate(false))return false;if(path!==location.pathname||activity!==lastActivity.current)return false;savedEditor={path,activity};return savedEditorSafe();}
      catch{return false;}finally{preparing=false;}
    };
    const controller=()=>{if(reloading)return;if(controlled||reloadOnChange.current){if(savedEditorSafe()||safeForAppUpdate(document,location.pathname,Date.now()-lastActivity.current,true)){reloading=true;location.reload();}else pendingController=true;}else controlled=true;};
    const activity=()=>{lastActivity.current=Date.now();savedEditor=null;};
    const check=()=>{if(navigator.onLine&&registration)void registration.update().catch(()=>{});};
    const visible=()=>{if(document.visibilityState==='visible')check();};
    const reply=(event:MessageEvent)=>{if(event.data?.type==='KAIWRITER_UPDATE_STATUS'){setUpdateMessage(event.data.status==='activating'?'Applying update…':'Save and close the document or dialog in this window, then try again.');return;}if(event.data?.type==='KAIWRITER_UPDATE_PROBE'&&event.source){const source=event.source,token=event.data.token;void(async()=>{const safe=safeForAppUpdate(document,location.pathname,Date.now()-lastActivity.current,event.data.manual===true)||await prepareIdleEditor();source.postMessage({type:'KAIWRITER_UPDATE_REPLY',token,safe});})();}};
    navigator.serviceWorker.addEventListener('controllerchange',controller);navigator.serviceWorker.addEventListener('message',reply);
    window.addEventListener('online',check);window.addEventListener('focus',check);document.addEventListener('visibilitychange',visible);
    for(const type of ['pointerdown','keydown','input'])document.addEventListener(type,activity,{capture:true,passive:true});
    const register=async()=>{
      try{
        registration=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
        if(!active)return;
        const ready=()=>{if(registration?.waiting&&navigator.serviceWorker.controller){waiting.current=registration.waiting;setUpdateReady(true);}};
        ready();registration.addEventListener('updatefound',()=>{const worker=registration?.installing;worker?.addEventListener('statechange',()=>{if(active&&worker.state==='installed')ready();});});
        check();timer=setInterval(check,60000);
        retry=setInterval(()=>{if(pendingController){void(async()=>{if(safeForAppUpdate(document,location.pathname,Date.now()-lastActivity.current)||savedEditorSafe()||await prepareIdleEditor()){if(!reloading){reloading=true;location.reload();}}})();return;}if(waiting.current&&(safeForAppUpdate(document,location.pathname,Date.now()-lastActivity.current)||canSaveForAppUpdate(document,location.pathname,Date.now()-lastActivity.current)))waiting.current.postMessage({type:'CHECK_FOR_SAFE_UPDATE'});},5000);
      }catch(error){console.warn('Offline app setup could not complete.',error);}
    };
    void register();
    return()=>{active=false;if(timer)clearInterval(timer);if(retry)clearInterval(retry);navigator.serviceWorker.removeEventListener('controllerchange',controller);navigator.serviceWorker.removeEventListener('message',reply);window.removeEventListener('online',check);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',visible);for(const type of ['pointerdown','keydown','input'])document.removeEventListener(type,activity,true);};
  },[]);
  const install=async()=>{const event=prompt.current;if(!event)return;await event.prompt();await event.userChoice;prompt.current=null;setCanPrompt(false);};
  const update=async()=>{
   if(updating)return;
   setUpdating(true);
   try{
   if(/^\/doc\//.test(location.pathname)){
    if(document.querySelector('[role="dialog"],.kw-reader')){setUpdateMessage('Close the open dialog or reader, then press Update again.');return;}
    setUpdateMessage('Saving your document before updating…');
    if(!await prepareAppUpdate())throw new Error('The document could not confirm it was saved. Please save and return to Home before updating.');
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
   }
   if(!safeForAppUpdate(document,location.pathname,Date.now()-lastActivity.current,true)){setUpdateMessage('Save and close the document, reader or dialog in this window, then update from the dashboard.');return;}
   if(waiting.current){setUpdateMessage('Checking update…');reloadOnChange.current=true;waiting.current.postMessage({type:'CHECK_FOR_SAFE_UPDATE',manual:true});}
   else {setUpdateReady(false);setUpdateMessage('');location.reload();}
   }catch(error){setUpdateMessage(error instanceof Error?error.message:'Could not save your work. Update cancelled.');}
   finally{setUpdating(false);}
  };
  return <PwaContext.Provider value={{installed,canPrompt,updateReady,install,update}}>{children}{updateReady&&<aside className="pwa-update" role="status"><span>A KaiWriter update is ready and will apply automatically when you pause. Your document is saved first; no Vercel visit is needed.</span><button disabled={updating} onClick={()=>void update()}>{updating?'Saving and updating…':'Update now'}</button>{updateMessage&&<span aria-live="polite">{updateMessage}</span>}</aside>}</PwaContext.Provider>;
}
