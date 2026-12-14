import {useState} from 'react';
import {Download} from 'lucide-react';
import {usePwa} from '../../contexts/PwaContext';
import {useDialogFocus} from './useDialogFocus';
function InstallGuide({onClose}:{onClose:()=>void}){
  useDialogFocus(onClose);
  return <div className="pwa-guide"><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="install-title"><header><img src="/icons/icon-192.png" alt=""/><h2 id="install-title">Install KaiWriter</h2></header><p>Add KaiWriter as its own app window. Writing, templates and your saved local documents work offline after the app has loaded.</p><h3>Mac — Safari</h3><p>Open this site in Safari, then choose <strong>File → Add to Dock</strong> (or Share → Add to Dock). Confirm the name and choose Add.</p><h3>Chrome or Edge</h3><p>Choose the install icon in the address bar, or the browser menu’s <strong>Install KaiWriter / Install this site as an app</strong> option.</p><h3>iPhone or iPad — Safari</h3><p>Tap Share, then <strong>Add to Home Screen</strong>. Enable Open as Web App if it is offered.</p><p>This edition keeps your documents local; cloud sync and online assistance are paused. Keep workspace backups: local documents belong to this browser or installed app, and clearing its data can remove them. Safari’s installed app can use separate storage from an existing browser session; use Download backup and Restore backup to move your work.</p><button onClick={onClose}>Done</button></section></div>;
}
export function InstallAppButton(){
  const {installed,canPrompt,install}=usePwa();const [guide,setGuide]=useState(false);
  if(installed)return null;
  return <><button className="pwa-install" onClick={()=>{if(canPrompt)void install().catch(()=>setGuide(true));else setGuide(true);}}><Download size={16}/>Install app</button>{guide&&<InstallGuide onClose={()=>setGuide(false)}/>}</>;
}
