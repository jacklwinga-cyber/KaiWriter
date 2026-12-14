import {useEffect,useState} from 'react';
import {connectPremium,disconnectPremium,premiumConnected,checkPremium} from '../../lib/languageToolPremium';
export function PremiumProofreadingSettings(){
 const [connected,setConnected]=useState(premiumConnected);const [username,setUsername]=useState(''),[apiKey,setApiKey]=useState(''),[dictionaries,setDictionaries]=useState(''),[message,setMessage]=useState('');const [checking,setChecking]=useState(false);
 useEffect(()=>{const update=()=>setConnected(premiumConnected());window.addEventListener('kaiwriter-premium-changed',update);return()=>window.removeEventListener('kaiwriter-premium-changed',update);},[]);
 return <details><summary>LanguageTool Premium API · {connected?'ready for this session':'not connected'}</summary>
 <p>Use your own subscription with Premium API access. Credentials stay in this app’s memory until reload; they are excluded from documents and backups. Connecting does not send text. In Review, enable sending and press Check when ready.</p>
 {connected?<><button type="button" onClick={()=>{disconnectPremium();setMessage('Disconnected. The API credentials were cleared.');}}>Disconnect LanguageTool</button><button type="button" disabled={checking} onClick={async()=>{setChecking(true);setMessage('Verifying API access with sample text…');try{await checkPremium('This are a sample sentence.','en-US',true);setMessage('Premium API access verified. In Review, choose whether to send your document or selection.');}catch(error){setMessage(error instanceof Error?error.message:'Could not verify API access.');}finally{setChecking(false);}}}>{checking?'Verifying…':'Verify API access with sample text'}</button><p>Verification sends only the built-in sample sentence and your API account details to LanguageTool.</p></>:<>
 <label>API username / email<input aria-label="LanguageTool API username" autoComplete="off" value={username} onChange={e=>setUsername(e.target.value)} style={{width:'100%',boxSizing:'border-box'}}/></label>
 <label>API key<input type="password" aria-label="LanguageTool API key" autoComplete="off" value={apiKey} onChange={e=>setApiKey(e.target.value)} style={{width:'100%',boxSizing:'border-box'}}/></label>
 <label>Preferred LanguageTool dictionaries (optional, comma-separated)<input aria-label="LanguageTool dictionary names" value={dictionaries} onChange={e=>setDictionaries(e.target.value)} style={{width:'100%',boxSizing:'border-box'}}/></label>
 <button type="button" onClick={()=>{try{connectPremium(username,apiKey,dictionaries);setUsername('');setApiKey('');setDictionaries('');setMessage('Credentials ready for this session. Premium access is verified when you explicitly run a check.');}catch(error){setMessage(error instanceof Error?error.message:'Could not connect.');}}}>Use API credentials for this session</button>
 </>}
 <p><a href="https://languagetool.org/editor/settings/access-tokens" target="_blank" rel="noreferrer">Get an API token</a> · <a href="https://languagetool.org/http-api/" target="_blank" rel="noreferrer">API requirements</a></p>
 {message&&<p role="status">{message}</p>}
 </details>;
}
