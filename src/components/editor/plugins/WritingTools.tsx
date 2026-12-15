import {AdvancedWritingSettings} from '../../ui/AdvancedWritingSettings';
import {openThesaurus} from '../thesaurus/thesaurusPane';
import {addonAlternatives} from '../../../lib/advancedWriting';
import {useEditorPreferences} from '../../../contexts/useEditorPreferences';
import {applyImportantText} from '../../../lib/importantText';
import {useEffect,useState} from 'react';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {loadWritingPreferences,saveWritingPreferences,WORD_ALTERNATIVES} from '../../../lib/writingPreferences';
import {applyPlainTextEditInEditor,getPlainTextFromEditor,getSelectedPlainText,getSelectedPlainTextOffset} from '../../../lib/plainTextMap';
export function WritingTools(){
 const [editor]=useLexicalComposerContext();const {languageToolCode}=useEditorPreferences();const [,refresh]=useState(0);
 useEffect(()=>{const update=()=>refresh(value=>value+1);window.addEventListener('kaiwriter-writing-changed',update);return()=>window.removeEventListener('kaiwriter-writing-changed',update);},[]);const [preferences,setPreferences]=useState(loadWritingPreferences);
 const [words,setWords]=useState('');const [lookup,setLookup]=useState('');const [message,setMessage]=useState('');
 const [target,setTarget]=useState<{text:string;offset:number;snapshot:string}|null>(null);
 const save=(next:typeof preferences)=>{try{saveWritingPreferences(next);setPreferences(next);setMessage('Writing preferences saved in this workspace.');}catch{setMessage('Could not save your dictionary. Check available storage.');}};
 const pick=()=>{const text=getSelectedPlainText(editor).trim(),offset=getSelectedPlainTextOffset(editor);if(!text||offset===null){setMessage('Select a word in the document first.');return;}const snapshot=getPlainTextFromEditor(editor);const selected=getSelectedPlainText(editor);if(selected!==text){setMessage('Select only the word, without spaces.');return;}setLookup(text);setTarget({text,offset,snapshot});setMessage('Choose an alternative that fits your meaning.');};
 const replace=(word:string)=>{if(!target||getPlainTextFromEditor(editor)!==target.snapshot){setMessage('The document changed. Select the word again.');setTarget(null);return;}if(!applyPlainTextEditInEditor(editor,target.offset,target.text.length,word)){setMessage('Could not replace safely. Select the word again.');return;}setTarget(null);setMessage('Word replaced. Use Undo to restore it.');};
 const alternatives=[...new Set([...addonAlternatives(lookup,languageToolCode),...(Object.hasOwn(WORD_ALTERNATIVES,lookup.toLowerCase())?WORD_ALTERNATIVES[lookup.toLowerCase()]:[])])];
 return <section style={{padding:12,borderBottom:'1px solid var(--border-color)',fontSize:13,lineHeight:1.5}} aria-label="Writing tools">
  <label><input type="checkbox" checked={preferences.autoCorrect} onChange={event=>save({...preferences,autoCorrect:event.target.checked})}/> Correct common typos as I type</label>
  <p>Corrects common English typos after a space or punctuation. Undo restores the original. Your personal words are left alone.</p>
  <details><summary>Personal dictionary · {preferences.words.length} words</summary>
   <label>Add names or specialist words<textarea aria-label="Personal dictionary words" value={words} onChange={event=>setWords(event.target.value)} placeholder="One word per line" rows={3} style={{width:'100%',boxSizing:'border-box'}}/></label>
   <button type="button" onClick={()=>{const additions=words.split(/[\s,;]+/).filter(Boolean);if(!additions.length||additions.some(word=>! /^[\p{L}'’-]{1,60}$/u.test(word))){setMessage('Enter words using letters, apostrophes or hyphens.');return;}save({...preferences,words:[...preferences.words,...additions]});setWords('');}}>Add words</button>
   <p>Stored locally in this workspace. Copy this list to use it in another installation.</p>
   <textarea aria-label="Saved dictionary word list" readOnly value={preferences.words.join('\n')} rows={3} style={{width:'100%',boxSizing:'border-box'}}/>
   {preferences.words.map(word=><button type="button" key={word} onClick={()=>save({...preferences,words:preferences.words.filter(item=>item!==word)})} aria-label={`Remove ${word} from dictionary`}>{word} ×</button>)}
  </details>
  <details><summary>Alternative words</summary>
   <p>Local word bank for common words. Alternatives can change meaning; review before replacing.</p>
   <button type="button" onClick={pick}>Use selected word</button> <button type="button" onClick={openThesaurus}>Open the thesaurus (Shift+F7)</button>
   <input aria-label="Find alternative words" placeholder="Try important, clear or improve" value={lookup} onChange={event=>{setLookup(event.target.value);setTarget(null);}} style={{width:'100%',boxSizing:'border-box'}}/>
   <div>{alternatives.map(word=><button type="button" key={word} onClick={()=>target?replace(word):setMessage(`Select “${lookup}” in the document, then choose Use selected word to replace it.`)}>{word}</button>)}</div>
   {lookup&&!alternatives.length&&<p>No alternatives in the local word bank for this word. Try the thesaurus (Shift+F7), which covers about 75,000 words.</p>}
  </details>
  <details><summary>Proofreading settings &amp; add-ons</summary><AdvancedWritingSettings onApplyImportant={()=>setMessage(applyImportantText(editor)?'Important style applied. Use Undo to restore it.':'Select text in the document first.')}/></details>
  {message&&<p role="status">{message}</p>}
 </section>;
}
