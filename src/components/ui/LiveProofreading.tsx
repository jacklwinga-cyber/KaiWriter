import {useEffect,useState} from 'react';
import {advancedGrammarIssues} from '../../lib/advancedGrammar';
import {offlineSpelling} from '../../lib/offlineSpelling';
import {withRememberedFirst} from '../../lib/correctionMemory';
/** Local-only, non-destructive suggestions. Never inspect credential or code fields. */
export function LiveProofreading(){
 const [summary,setSummary]=useState('');
 const [suggestion,setSuggestion]=useState<{target:HTMLElement;snapshot:string;original:string;replacement:string;offset:number}|null>(null);
 const apply=()=>{if(!suggestion)return;const {target,snapshot,original,replacement,offset}=suggestion;const current=target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement?target.value:target.innerText;if(current!==snapshot){setSummary('Text changed. Pause typing to refresh suggestions.');setSuggestion(null);return;}
 if(target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement){const next=snapshot.slice(0,offset)+replacement+snapshot.slice(offset+original.length);const prototype=target instanceof HTMLInputElement?HTMLInputElement.prototype:HTMLTextAreaElement.prototype;Object.getOwnPropertyDescriptor(prototype,'value')?.set?.call(target,next);target.dispatchEvent(new Event('input',{bubbles:true}));}
 else {const detail={target,snapshot,original,replacement,applied:false};window.dispatchEvent(new CustomEvent('kaiwriter-apply-live-correction',{detail}));if(!detail.applied){setSummary('Select this issue in Review to replace it safely in the document.');setSuggestion(null);return;}}
 setSuggestion(null);setSummary('Correction applied.');};
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined,ticket=0;
  const eligible=(node:EventTarget|null):HTMLElement|null=>{
   if(!(node instanceof HTMLElement)||node.closest('[data-proofreading="off"], [aria-label="Advanced writing settings"], [aria-label="Native updates"]'))return null;
   // The document editor underlines mistakes in place (LiveProofreadPlugin); this pop-up is for other text boxes.
   if(node.closest('[data-lexical-editor="true"]')&&typeof CSS!=='undefined'&&'highlights' in CSS)return null;
   if(node instanceof HTMLInputElement&&(!['text'].includes(node.type)||/password|key|token|email|url|search|dictionary/i.test(`${node.name} ${node.getAttribute('aria-label')} ${node.placeholder}`)))return null;
   return node instanceof HTMLTextAreaElement||node instanceof HTMLInputElement||node.isContentEditable?node:null;
  };
  const run=(event:Event)=>{
   const node=eligible(event.target);clearTimeout(timer);const id=++ticket;setSummary('');setSuggestion(null);if(!node)return;
   node.spellcheck=true;
   timer=setTimeout(()=>{
    const snapshot=node instanceof HTMLInputElement||node instanceof HTMLTextAreaElement?node.value:node.innerText;const text=maskNonProse(node,snapshot).slice(-12000);const base=snapshot.length-text.length;
    if(!text.trim())return;
    const language=node.closest('[lang]')?.getAttribute('lang')||'en-GB';
    const grammar=advancedGrammarIssues(text,language);
    void offlineSpelling(text,language).then(spelling=>{
     if(id!==ticket||!node.isConnected)return;
     const first=grammar[0];const grammarCandidate=grammar.find(i=>i.suggestions.length);const candidate=grammarCandidate||spelling.find(i=>i.suggestions.length);if(candidate){const replacement=grammarCandidate||candidate.contextualFirst?candidate.suggestions[0]:withRememberedFirst(candidate.original,candidate.suggestions)[0];setSuggestion({target:node,snapshot,original:candidate.original,replacement,offset:base+candidate.offset});}const count=grammar.length+spelling.length;
     setSummary(count?`Writing check: ${count} possible issue${count===1?'':'s'}. ${first?.message??'Check underlined spelling or open Review for suggestions.'}`:'Writing check: no issues found by the local checks.');
    }).catch(()=>{if(id===ticket)setSummary(grammar.length?`Writing check: ${grammar[0].message}`:'Spelling suggestions are provided by your device.');});
   },1200);
  };
  document.addEventListener('input',run,true);document.addEventListener('focusin',run,true);
  return()=>{ticket++;clearTimeout(timer);document.removeEventListener('input',run,true);document.removeEventListener('focusin',run,true);};
 },[]);
 return summary?<aside aria-label="Automatic writing check" style={{position:'fixed',bottom:38,right:16,zIndex:15000,maxWidth:340,padding:'8px 12px',background:'var(--bg-surface)',color:'var(--text-primary)',border:'1px solid var(--border-color)',borderRadius:8,fontSize:12}}>{summary}{suggestion&&<div><span>“{suggestion.original}” → </span><button onMouseDown={e=>e.preventDefault()} onClick={apply}>{suggestion.replacement}</button></div>}<button aria-label="Dismiss writing check" onClick={()=>setSummary('')}>×</button></aside>:null;
}

/** Equations and code are not prose: blank their text (keeping offsets) so the checks skip them. */
function maskNonProse(node:HTMLElement,snapshot:string):string{
 if(node instanceof HTMLInputElement||node instanceof HTMLTextAreaElement)return snapshot;
 let out=snapshot,from=0;
 for(const el of Array.from(node.querySelectorAll<HTMLElement>('.katex,[data-equation],[data-latex],code'))){
  if(el.parentElement?.closest('.katex,[data-equation],[data-latex],code'))continue;
  const t=el.innerText;if(!t)continue;const at=out.indexOf(t,from);if(at<0)continue;
  out=out.slice(0,at)+t.replace(/\S/g,' ')+out.slice(at+t.length);from=at+t.length;
 }
 return out;
}
