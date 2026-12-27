import {storageKey} from './idb';
import type {ToneGoal} from './clarityTone';
export type WritingStyle='general'|'business'|'academic'|'creative';
export interface AdvancedPreferences {style:WritingStyle;grammar:boolean;punctuation:boolean;clarity:boolean;strict:boolean;tone:ToneGoal;importance:{color:string;bold:boolean;underline:boolean}}
export const DEFAULT_ADVANCED:AdvancedPreferences={style:'general',grammar:true,punctuation:true,clarity:true,strict:false,tone:'neutral',importance:{color:'#9b1c20',bold:true,underline:false}};
export function loadAdvancedPreferences():AdvancedPreferences{
 try{const p=JSON.parse(localStorage.getItem(storageKey('kaiwriter-advanced-writing-v1'))??'{}');return {style:['general','business','academic','creative'].includes(p.style)?p.style:'general',grammar:p.grammar!==false,punctuation:p.punctuation!==false,clarity:p.clarity!==false,strict:p.strict===true,tone:['neutral','formal','friendly','confident','diplomatic'].includes(p.tone)?p.tone:'neutral',importance:{color:/^#[\da-f]{6}$/i.test(p.importance?.color)?p.importance.color:DEFAULT_ADVANCED.importance.color,bold:p.importance?.bold!==false,underline:p.importance?.underline===true}};}catch{return structuredClone(DEFAULT_ADVANCED);}
}
export function saveAdvancedPreferences(p:AdvancedPreferences){localStorage.setItem(storageKey('kaiwriter-advanced-writing-v1'),JSON.stringify(p));window.dispatchEvent(new Event('kaiwriter-writing-changed'));}
export interface DictionaryAddon {id:string;name:string;language:string;enabled:boolean;words:string[];synonyms:Record<string,string[]>;replacements:{from:string;to:string;message:string}[]}
const validWord=(word:unknown):word is string=>typeof word==='string'&&/^[\p{L}'’-]{1,60}$/u.test(word);
/** KaiLexicon word packs (ids starting kailexicon-) are checked when installed and may be larger than a person's own add-on. */
export const PACK_LIMITS={bytes:1500000,words:60000};
export function parseDictionaryAddon(content:string,name='My dictionary',limits={bytes:500000,words:10000}):DictionaryAddon{
 content=content.replace(/^\uFEFF/,'');
 if(new TextEncoder().encode(content).length>limits.bytes)throw new Error(`Choose a dictionary smaller than ${Math.round(limits.bytes/1000)} KB.`);
 let raw:unknown;
 if(content.trimStart().startsWith('{')){try{raw=JSON.parse(content);}catch{throw new Error('The dictionary JSON is invalid.');}}
 else raw={format:'kaiwriter-dictionary',version:1,name,language:'en',words:content.replace(/^\uFEFF/,'').split(/[\r\n,;]+/).map(word=>word.trim()).filter(Boolean)};
 if(!raw||typeof raw!=='object')throw new Error('Invalid dictionary add-on.');
 const p=raw as Record<string,unknown>;
 if(p.format!=='kaiwriter-dictionary'||p.version!==1||typeof p.name!=='string'||!p.name.trim()||p.name.length>80||typeof p.language!=='string'||!/^([a-z]{2})(-[A-Z]{2})?$/.test(p.language))throw new Error('Use a KaiWriter dictionary JSON file or a plain word list.');
 const words=p.words??[];if(!Array.isArray(words)||words.length>limits.words||!words.every(validWord))throw new Error(`The dictionary must contain up to ${limits.words.toLocaleString('en-GB')} words, one word per entry.`);
 const synonyms:Record<string,string[]>=Object.create(null);
 if(p.synonyms!==undefined){if(!p.synonyms||Array.isArray(p.synonyms)||typeof p.synonyms!=='object'||Object.keys(p.synonyms).length>1000)throw new Error('Invalid alternative-word list.');for(const [word,alternatives] of Object.entries(p.synonyms)){if(!validWord(word)||['__proto__','constructor','prototype'].includes(word)||!Array.isArray(alternatives)||alternatives.length>12||!alternatives.every(validWord))throw new Error('Invalid alternative-word entry.');synonyms[word.toLowerCase()]=[...new Set(alternatives)];}}
 const replacements=p.replacements??[];if(!Array.isArray(replacements)||replacements.length>200)throw new Error('Use at most 200 preferred-phrase rules per dictionary.');
 const rules=replacements.map(rule=>{if(!rule||typeof rule.from!=='string'||typeof rule.to!=='string'||!rule.from.trim()||!rule.to.trim()||rule.from.length>160||rule.to.length>300||rule.from===rule.to||rule.message!==undefined&&(typeof rule.message!=='string'||rule.message.length>200))throw new Error('Invalid preferred-phrase rule.');return {from:rule.from,to:rule.to,message:rule.message||'Your preferred wording.'};});
 if(!words.length&&!Object.keys(synonyms).length&&!rules.length)throw new Error('This dictionary is empty.');
 return {id:crypto.randomUUID(),name:p.name.trim(),language:p.language,enabled:true,words:[...new Set(words)],synonyms,replacements:rules};
}
export function loadDictionaryAddons():DictionaryAddon[]{
 try{const value=JSON.parse(localStorage.getItem(storageKey('kaiwriter-dictionary-addons-v1'))??'[]');if(!Array.isArray(value)||value.length>10)return [];return value.map(p=>({...parseDictionaryAddon(JSON.stringify({...p,format:'kaiwriter-dictionary',version:1}),undefined,typeof p.id==='string'&&p.id.startsWith('kailexicon-')?PACK_LIMITS:undefined),id:typeof p.id==='string'?p.id:crypto.randomUUID(),enabled:p.enabled!==false}));}catch{return [];}
}
export function saveDictionaryAddons(packs:DictionaryAddon[]){if(packs.length>10||JSON.stringify(packs).length>1500000)throw new Error('Dictionary storage is full. Keep up to 10 add-ons, totalling 1.5 MB.');localStorage.setItem(storageKey('kaiwriter-dictionary-addons-v1'),JSON.stringify(packs));window.dispatchEvent(new Event('kaiwriter-writing-changed'));}
export function activeDictionaryAddons(language='en'){return loadDictionaryAddons().filter(pack=>pack.enabled&&(pack.language===language||pack.language===language.split('-')[0]));}
export function addonWords(language='en'){return activeDictionaryAddons(language).flatMap(pack=>pack.words);}
export function addonAlternatives(word:string,language='en'){return [...new Set(activeDictionaryAddons(language).flatMap(pack=>Object.hasOwn(pack.synonyms,word.toLowerCase())?pack.synonyms[word.toLowerCase()]:[]))];}
export const DICTIONARY_EXAMPLE={format:'kaiwriter-dictionary',version:1,name:'My professional dictionary',language:'en',words:['KaiWriter'],synonyms:{important:['essential','significant']},replacements:[{from:'in regards to',to:'regarding',message:'Use our preferred wording.'}]};
