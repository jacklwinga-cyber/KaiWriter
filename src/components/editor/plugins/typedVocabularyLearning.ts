import {$getSelection,$getNodeByKey,$isRangeSelection,$isTextNode,COLLABORATION_TAG,HISTORIC_TAG,type LexicalEditor} from 'lexical';
import {$findMatchingParent} from '@lexical/utils';
import {getStorageOwner} from '../../../lib/idb';
import {loadCorrectionMemory,rememberVerifiedTypedWord,typedLearningEpoch} from '../../../lib/correctionMemory';
import {knownVocabularyForm} from '../../../lib/wordSuggestions';
import {englishVariantFor} from '../../../../packages/kaiproofread/src/englishVariants';
import {AUTOFORMAT_TAG,$textBeforeCaret} from '../autoformat/registerAutoFormat';
import {maskNonProse,isProseRange} from '../../../../packages/kaiproofread/src/spelling';

/** A single inserted ASCII space after an ordinary completed word. No
 * selection replacement, multi-character insert, or non-prose identifiers. */
export function committedTypedWord(previous:string,current:string,caret:number):string|null {
 if(!Number.isInteger(caret)||caret<2||caret>current.length||current.length!==previous.length+1||
    current[caret-1]!==' '||current.slice(0,caret-1)+current.slice(caret)!==previous)return null;
 if(current[caret]&&!/[\s.,!?;:)]/.test(current[caret]))return null;
 const match=/(?:^|[ \t])([a-z]{6,30}) $/.exec(current.slice(0,caret));
 return match?.[1]??null;
}

/** Deliberate optional local learning. Reuse the editor's single-character
 * update pattern; verify exact locale spelling asynchronously. No text is
 * sent or retained outside the editor; only a verified word may be saved. */
export function registerTypedVocabulary(editor:LexicalEditor,language:string,verify=knownVocabularyForm){
  const locale=englishVariantFor(language);
  if(!locale)return ()=>{};
  let disposed=false;
  const pending=new Set<string>();
  const off=editor.registerUpdateListener(({tags,dirtyLeaves,editorState,prevEditorState})=>{
   if(!editor.isEditable()||editor.isComposing()||tags.has(HISTORIC_TAG)||tags.has(COLLABORATION_TAG)||tags.has(AUTOFORMAT_TAG)||
       tags.has('paste')||tags.has('drop')||tags.has('history-push')||!dirtyLeaves.size)return;
   if(pending.size>=6)return;
   const next=editorState.read(()=>{
    const selection=$getSelection();
    if(!$isRangeSelection(selection)||!selection.isCollapsed()||selection.anchor.type!=='text')return null;
    const node=selection.anchor.getNode();
    if(!$isTextNode(node)||node.hasFormat('code')||!dirtyLeaves.has(node.getKey())||
       $findMatchingParent(node,n=>['link','autolink','tracked-delete','code'].includes(n.getType())))return null;
    const caret=selection.anchor.offset,text=node.getTextContent();
    if(text[caret-1]!==' ')return null;
    const local=/(?:^|[ \t])([a-z]{6,30}) $/.exec(text.slice(0,caret))?.[1];
    if(!local)return null;
    const context=$textBeforeCaret(node,caret);
    if(!context||!context.before.endsWith(local+' '))return null;
    const start=context.before.length-local.length-1;
    if(start>0&&!/[ \t]/.test(context.before[start-1]))return null;
    if(!isProseRange(context.before,maskNonProse(context.before),start,local.length))return null;
    return {key:node.getKey(),caret,text};
   });
   if(!next)return;
   const previous=prevEditorState.read(()=>{
    const selection=$getSelection(),node=$getNodeByKey(next.key);
    if(!$isRangeSelection(selection)||!selection.isCollapsed()||selection.anchor.key!==next.key||selection.anchor.offset!==next.caret-1||!$isTextNode(node))return null;
    return node.getTextContent();
   });
   if(previous===null)return;
   const word=committedTypedWord(previous,next.text,next.caret);
   if(!word||pending.has(word))return;
   const memory=loadCorrectionMemory();
   if(!memory.learn||!memory.learnTyped||memory.completions?.some(c=>c.word===word&&(!c.typed||Date.now()-c.last<30_000)))return;
   const owner=getStorageOwner(),epoch=typedLearningEpoch();pending.add(word);
   void verify(word,locale).then(known=>{
    if(known&&!disposed&&getStorageOwner()===owner&&epoch===typedLearningEpoch())rememberVerifiedTypedWord(word);
   }).catch(()=>{/* Offline shard not available: never remember an unverified word. */}).finally(()=>pending.delete(word));
  });
  return ()=>{disposed=true;off();};
}
