import {addonWords} from './advancedWriting';
import {storageKey} from './idb';
export interface WritingPreferences {autoCorrect:boolean;words:string[]}
const key=()=>storageKey('kaiwriter-writing-v1');
export function loadWritingPreferences():WritingPreferences {
 try{const value=JSON.parse(localStorage.getItem(key())??'{}');return {autoCorrect:value.autoCorrect!==false,words:Array.isArray(value.words)?value.words.filter((w:unknown)=>typeof w==='string'&&/^[\p{L}'’-]{1,60}$/u.test(w)).slice(0,2000):[]};}catch{return {autoCorrect:true,words:[]};}
}
export function saveWritingPreferences(value:WritingPreferences){
 const words=[...new Set(value.words.map(w=>w.trim()).filter(w=>/^[\p{L}'’-]{1,60}$/u.test(w)))];
 if(words.length>2000)throw new Error('Your personal dictionary can contain up to 2,000 words.');
 localStorage.setItem(key(),JSON.stringify({autoCorrect:value.autoCorrect,words}));window.dispatchEvent(new Event('kaiwriter-writing-changed'));
}
export const TYPO_CORRECTIONS:Record<string,string>={teh:'the',recieve:'receive',recieved:'received',seperate:'separate',definately:'definitely',occured:'occurred',adress:'address',buisness:'business',untill:'until',wich:'which',becuase:'because',accomodate:'accommodate',goverment:'government',acheive:'achieve',beleive:'believe',tommorow:'tomorrow',writting:'writing',wierd:'weird',thier:'their'};
export function correctCommonTypo(word:string,preferences=loadWritingPreferences(),language='en-GB'):string|null{
 if(!preferences.autoCorrect)return null;
 const fixed=Object.hasOwn(TYPO_CORRECTIONS,word.toLowerCase())?TYPO_CORRECTIONS[word.toLowerCase()]:null;
 if(!fixed||[...preferences.words,...addonWords(language)].some(w=>w.toLowerCase()===word.toLowerCase()))return null;
 return fixed?(word===word.toUpperCase()?fixed.toUpperCase():/^[A-Z]/.test(word)?fixed[0].toUpperCase()+fixed.slice(1):fixed):null;
}
export const WORD_ALTERNATIVES:Record<string,string[]>={good:['helpful','effective','valuable'],bad:['unhelpful','ineffective','poor'],important:['essential','significant','critical'],help:['assist','support','guide'],improve:['refine','strengthen','enhance'],clear:['plain','precise','understandable'],quick:['prompt','rapid','swift'],easy:['simple','straightforward','accessible'],show:['demonstrate','illustrate','explain'],great:['excellent','remarkable','valuable'],happy:['pleased','delighted','content'],idea:['proposal','concept','suggestion'],make:['create','produce','build'],use:['apply','employ','adopt'],change:['revise','adjust','modify'],strong:['robust','resilient','powerful'],small:['compact','modest','minor'],large:['substantial','extensive','considerable'],said:['stated','explained','noted'],think:['consider','believe','reflect'],beautiful:['elegant','striking','attractive'],interesting:['engaging','compelling','intriguing'],exciting:['inspiring','engaging','thrilling'],very:['particularly','especially','highly'],necessary:['essential','required','needed'],problem:['issue','difficulty','challenge'],start:['begin','launch','introduce'],finish:['complete','conclude','finalise'],get:['obtain','receive','gain'],work:['task','effort','project']};
