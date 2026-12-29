import styles from './AdvancedWritingSettings.module.css';
import {isTauri,invoke} from '@tauri-apps/api/core';
import {useRef,useState} from 'react';
import {loadAdvancedPreferences,saveAdvancedPreferences,loadDictionaryAddons,saveDictionaryAddons,parseDictionaryAddon,DICTIONARY_EXAMPLE,type DictionaryAddon} from '../../lib/advancedWriting';
import {PremiumProofreadingSettings} from './PremiumProofreadingSettings';
import {KaiAIRoutingPanel} from './KaiAIRoutingPanel';
import {OfflineLexiconPanel} from './OfflineLexiconPanel';
import {downloadBlob} from '../../lib/exportPlainText';
import {SUBJECT_PACKS,isSubjectPackInstalled,withSubjectPack,withoutSubjectPack,type SubjectPackId} from '../../lib/subjectPacks';
export function AdvancedWritingSettings({onApplyImportant}:{onApplyImportant?:()=>void}){
 const [prefs,setPrefs]=useState(loadAdvancedPreferences);const [packs,setPacks]=useState(loadDictionaryAddons);const [paste,setPaste]=useState(''),[message,setMessage]=useState('');const fileInput=useRef<HTMLInputElement>(null);
 const save=(next:typeof prefs)=>{try{saveAdvancedPreferences(next);setPrefs(next);setMessage('Proofreading settings saved for this workspace.');}catch{setMessage('Could not save settings. Check available storage.');}};
 const savePacks=(next:DictionaryAddon[])=>{try{saveDictionaryAddons(next);setPacks(next);return true;}catch(error){setMessage(error instanceof Error?error.message:'Could not save dictionaries.');return false;}};
 const importText=(text:string,name:string)=>{try{const pack=parseDictionaryAddon(text,name);if(packs.some(item=>item.name===pack.name)){setMessage('An add-on with this name already exists. Rename it or remove the existing add-on first.');return;}if(savePacks([...packs,pack])){setPaste('');setMessage(`Added ${pack.name}. It is available for every document in this workspace.`);}}catch(error){setMessage(error instanceof Error?error.message:'Dictionary could not be imported.');}};
 const toggleSubject=async(id:SubjectPackId,on:boolean)=>{const name=SUBJECT_PACKS.find(p=>p.id===id)?.name??'';try{if(!on){if(savePacks(withoutSubjectPack(packs,id)))setMessage(`Removed the ${name} word pack.`);return;}setMessage(`Downloading the ${name} word pack…`);const next=await withSubjectPack(packs,id);if(savePacks(next))setMessage(`Added the ${name} word pack. Its words are no longer marked as spelling errors in this workspace.`);}catch(error){setMessage(error instanceof Error?error.message:'Could not add the word pack.');}};
 const importFile=async(file:File)=>{try{if(file.size>500000)throw new Error('Choose a dictionary smaller than 500 KB.');importText(await file.text(),file.name.replace(/\.[^.]+$/,''));}catch(error){setMessage(error instanceof Error?error.message:'File could not be read.');}};
 const choose=async()=>{try{if(isTauri()&&navigator.platform.toLowerCase().includes('mac')){const picked=await invoke<{name:string;bytes:number[]}|null>('pick_document_file');if(picked){if(!/\.(json|txt)$/i.test(picked.name))throw new Error('Choose a JSON dictionary or TXT word list.');if(picked.bytes.length>500000)throw new Error('Choose a dictionary smaller than 500 KB.');importText(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(picked.bytes)),picked.name.replace(/\.[^.]+$/,''));}return;}fileInput.current?.click();}catch(error){setMessage(error instanceof Error?error.message:'Could not open a file. Paste your dictionary below instead.');}};
 return <section aria-label="Advanced writing settings" className={styles.panel}>
 <h3 style={{margin:'0 0 8px'}}>Advanced proofreading &amp; dictionaries</h3>
 <label>Writing style <select aria-label="Writing style" value={prefs.style} onChange={e=>save({...prefs,style:e.target.value as typeof prefs.style})}><option value="general">Everyday writing</option><option value="business">Business</option><option value="academic">Academic</option><option value="creative">Creative</option></select></label>
 <div><label><input type="checkbox" checked={prefs.grammar} onChange={e=>save({...prefs,grammar:e.target.checked})}/> Grammar checks</label></div>
 <div><label><input type="checkbox" checked={prefs.punctuation} onChange={e=>save({...prefs,punctuation:e.target.checked})}/> Punctuation checks</label></div>
 <div><label><input type="checkbox" checked={prefs.clarity} onChange={e=>save({...prefs,clarity:e.target.checked})}/> Clarity and preferred phrases</label></div>
 <div><label><input type="checkbox" checked={prefs.strict} onChange={e=>save({...prefs,strict:e.target.checked})}/> Detailed review (LanguageTool “picky” mode when connected)</label></div>
 <p>Local grammar checks suggest possible issues. Review each change for meaning; no sentence rewrites are applied automatically.</p>
 <PremiumProofreadingSettings/>
 <KaiAIRoutingPanel/>
 <OfflineLexiconPanel/>
 <fieldset style={{border:'1px solid var(--border-color)',borderRadius:8,margin:'8px 0',padding:'6px 10px'}}><legend>Subject word packs</legend>
 <p style={{margin:'0 0 6px'}}>Specialist words the spelling dictionary does not know, from WordNet 3.1. Switch on the subjects you write about; each is downloaded once and kept in this workspace.</p>
 {SUBJECT_PACKS.map(pack=><div key={pack.id}><label><input type="checkbox" checked={isSubjectPackInstalled(packs,pack.id)} onChange={e=>void toggleSubject(pack.id,e.target.checked)}/> {pack.name} <span style={{color:'var(--text-secondary)'}}>({pack.about})</span></label></div>)}
 </fieldset>
 <details><summary>Dictionary add-ons · {packs.length} installed</summary>
 <p>Add specialist words, alternative words and preferred phrases for any writing subject. Supports TXT word lists (one word per line) and KaiWriter JSON dictionaries, up to 500 KB each. Add-ons stay local to this workspace.</p>
 <div><button type="button" onClick={()=>void choose()}>Import dictionary add-on…</button><input ref={fileInput} type="file" accept=".json,.txt" hidden onChange={e=>{const file=e.target.files?.[0];if(file)void importFile(file);e.target.value='';}}/></div>
 <label>Or paste a word list / dictionary JSON<textarea aria-label="Dictionary add-on content" value={paste} maxLength={500000} onChange={e=>setPaste(e.target.value)} rows={4} style={{width:'100%',boxSizing:'border-box'}}/></label>
 <button type="button" onClick={()=>importText(paste,'My imported dictionary')}>Add pasted dictionary</button>
 <button type="button" onClick={()=>void downloadBlob(new Blob([JSON.stringify(DICTIONARY_EXAMPLE,null,2)],{type:'application/json'}),'KaiWriter-dictionary-example.json').catch(()=>setMessage('Could not download the example.'))}>Download dictionary example</button>
 {packs.map(pack=><div key={pack.id} style={{borderTop:'1px solid var(--border-color)',padding:'8px 0'}}><label><input type="checkbox" checked={pack.enabled} onChange={e=>savePacks(packs.map(item=>item.id===pack.id?{...item,enabled:e.target.checked}:item))}/>{pack.name} · {pack.language}</label><p>{pack.words.length} words · {Object.keys(pack.synonyms).length} alternative-word entries · {pack.replacements.length} phrase rules</p><button type="button" onClick={()=>void downloadBlob(new Blob([JSON.stringify({...pack,format:'kaiwriter-dictionary',version:1},null,2)],{type:'application/json'}),'KaiWriter-dictionary.json').catch(()=>setMessage('Could not export this dictionary.'))}>Export add-on</button><button type="button" onClick={()=>savePacks(packs.filter(item=>item.id!==pack.id))}>Remove add-on</button></div>)}
 </details>
 <details><summary>Important-field appearance</summary>
 <p>Choose a style, then select a name, date, amount or other important text in the editor and use Apply. Existing documents change only when you apply the style. The formatting is included in saved Word copies.</p>
 <label>Important-text colour <input type="color" aria-label="Important-text colour" value={prefs.importance.color} onChange={e=>save({...prefs,importance:{...prefs.importance,color:e.target.value}})}/></label>
 <label><input type="checkbox" checked={prefs.importance.bold} onChange={e=>save({...prefs,importance:{...prefs.importance,bold:e.target.checked}})}/> Bold important text</label>
 <label><input type="checkbox" checked={prefs.importance.underline} onChange={e=>save({...prefs,importance:{...prefs.importance,underline:e.target.checked}})}/> Underline important text</label>
 <p className={styles.preview} style={{color:prefs.importance.color,fontWeight:prefs.importance.bold?700:400,textDecoration:prefs.importance.underline?'underline':'none'}}>Preview: Important name · Amount · Due date</p>
 {onApplyImportant?<button type="button" onClick={onApplyImportant}>Apply important style to selected text</button>:<p>Apply this style from Review → Dictionary &amp; alternatives in an open document.</p>}
 </details>
 {message&&<p role="status">{message}</p>}
 </section>;
}
