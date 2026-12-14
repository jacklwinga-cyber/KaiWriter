import {useEffect,useState} from 'react';
import {isTauri,invoke} from '@tauri-apps/api/core';
import {check,type Update} from '@tauri-apps/plugin-updater';
import {relaunch} from '@tauri-apps/plugin-process';
import {safeForAppUpdate} from '../../lib/appUpdateSafety';
const EVENT='kaiwriter-check-native-update';
type Policy={enabled:boolean;singleWindow:boolean};
export function NativeUpdateSettings(){
 return isTauri()?<section aria-label="Native updates"><h3>Automatic desktop updates</h3><p>Signed releases are checked on startup and every six hours. Installation waits until this window is idle on Home. Documents and dialogs are never restarted automatically.</p><button onClick={()=>window.dispatchEvent(new Event(EVENT))}>Check desktop updates</button><p>Older desktop copies need one manual installation of the updater-enabled release.</p></section>:null;
}
export function NativeUpdates(){
 const [message,setMessage]=useState('');
 const [installing,setInstalling]=useState(false);
 useEffect(()=>{
  if(!isTauri())return;
  let disposed=false,busy=false,pending:Update|null=null,downloaded=false,lastInput=Date.now(),lastCheck=0;
  const say=(text:string)=>{if(!disposed)setMessage(text);};
  const input=()=>{lastInput=Date.now();};
  const policy=()=>invoke<Policy>('native_update_policy');
  const safe=()=>!document.querySelector('[aria-label="Installed version"]')&&safeForAppUpdate(document,window.location.pathname,Date.now()-lastInput)&&document.visibilityState==='visible';
  const install=async()=>{
   if(busy||!pending||!downloaded||!safe())return;
   busy=true;
   try{
    const gate=await policy();
    if(disposed||!gate.enabled||!gate.singleWindow||!safe())return;
    setInstalling(true);say('Installing the verified desktop update…');
    await pending.install();
    // An interaction during installation must not restart an active document.
    if(!disposed&&window.location.pathname==='/app'&&Date.now()-lastInput>=30000){await relaunch();}
    else say('Desktop update installed. Close and reopen KaiWriter when your work is saved.');
    await pending.close();pending=null;downloaded=false;
   }catch{if(pending)await pending.close().catch(()=>{});pending=null;downloaded=false;say('Desktop update could not be installed. Your workspace was kept. Check again from Settings when ready.');}
   finally{busy=false;if(!disposed)setInstalling(false);}
  };
  const run=async(manual=false)=>{
   if(busy||disposed)return;
   if(pending){if(manual)say('Verified update ready. Close dialogs and leave Home idle for 30 seconds to install.');return;}
   busy=true;
   try{
    lastCheck=Date.now();
    const gate=await policy();
    if(!gate.enabled){if(manual)say('Automatic desktop updating is waiting for the first Apple-signed, notarized release. This copy cannot install updates yet.');return;}
    lastCheck=Date.now();
    const update=await check({timeout:20000});
    if(disposed){await update?.close();return;}
    if(!update){if(manual)say('This desktop version is up to date.');return;}
    pending=update;say(`Downloading desktop version ${update.version}…`);
    await update.download();
    downloaded=true;say('Verified desktop update ready. It will install when Home is idle; open documents stay protected.');
   }catch{if(pending)await pending.close().catch(()=>{});pending=null;downloaded=false;say('Could not verify a desktop update. The current app and your documents were kept.');}
   finally{busy=false;}
  };
  const manual=()=>void run(true);
  const focus=()=>{if(Date.now()-lastCheck>6*60*60*1000)void run();};
  window.addEventListener(EVENT,manual);window.addEventListener('focus',focus);
  for(const event of ['pointerdown','keydown','input'])window.addEventListener(event,input,true);
  const timer=window.setInterval(()=>{void install();if(Date.now()-lastCheck>6*60*60*1000)void run();},15000);
  void run();
  return()=>{disposed=true;window.clearInterval(timer);window.removeEventListener(EVENT,manual);window.removeEventListener('focus',focus);for(const event of ['pointerdown','keydown','input'])window.removeEventListener(event,input,true);if(pending&&!busy)void pending.close();};
 },[]);
 if(!message)return null;
 return <aside role={installing?'dialog':'status'} aria-modal={installing||undefined} aria-label="Desktop update" style={{position:'fixed',bottom:20,right:20,zIndex:10000,padding:16,maxWidth:420,background:'var(--bg-primary)',color:'var(--text-primary)',border:'1px solid var(--border-color)',borderRadius:12}}>{message}{!installing&&<button onClick={()=>setMessage('')} aria-label="Dismiss desktop update">×</button>}</aside>;
}
