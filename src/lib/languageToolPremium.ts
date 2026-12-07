import {getStorageOwner} from './idb';
import type {WritingIssue} from './writingAssist';
import {loadAdvancedPreferences} from './advancedWriting';
interface PremiumSession {username:string;apiKey:string;dictionaries:string;scope:string}
let session:PremiumSession|null=null;
export function connectPremium(username:string,apiKey:string,dictionaries:string){
 if(!username.trim()||username.length>320||!apiKey.trim()||apiKey.length>5000||dictionaries.length>500)throw new Error('Enter your LanguageTool API username and API key.');
 session={username:username.trim(),apiKey:apiKey.trim(),dictionaries:dictionaries.trim(),scope:getStorageOwner()};window.dispatchEvent(new Event('kaiwriter-premium-changed'));
}
export function disconnectPremium(){session=null;window.dispatchEvent(new Event('kaiwriter-premium-changed'));}
export function premiumConnected(){return session?.scope===getStorageOwner();}
export async function checkPremium(text:string,language:string,consent:boolean):Promise<WritingIssue[]>{
 const credentials=session;if(!consent)throw new Error('Choose to send this text to LanguageTool Premium first.');
 if(!credentials||credentials.scope!==getStorageOwner())throw new Error('Connect your LanguageTool Premium API account in proofreading settings.');
 if(text.length>60000)throw new Error('Select a shorter passage: LanguageTool Premium allows up to 60,000 characters per request.');
 const body=new URLSearchParams({text,language,username:credentials.username,apiKey:credentials.apiKey,level:loadAdvancedPreferences().strict?'picky':'default'});
 if(credentials.dictionaries)body.set('dicts',credentials.dictionaries);
 let response:Response;
 try{response=await fetch('https://api.languagetoolplus.com/v2/check',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body,signal:AbortSignal.timeout(25000),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});}catch{throw new Error('LanguageTool could not be reached. Check your connection or use local proofreading.');}
 if(!response.ok){if([401,403].includes(response.status))throw new Error('LanguageTool rejected the API credentials or subscription access. Check your API account and key.');if(response.status===429)throw new Error('LanguageTool request limit reached. Wait before checking again.');throw new Error('LanguageTool could not complete this check. Your document is unchanged.');}
 let payload;try{payload=await response.json();}catch{throw new Error('LanguageTool returned an unreadable response. Your document is unchanged.');}
 if(payload?.software?.premium!==true)throw new Error('LanguageTool did not confirm Premium API access. Check that this subscription and API token include Premium rules.');
 if(!Array.isArray(payload.matches))throw new Error('LanguageTool returned an unsupported response.');
 return payload.matches.slice(0,500).flatMap((match:Record<string,unknown>,index:number)=>{
  const {offset,length,message}=match;if(!Number.isInteger(offset)||!Number.isInteger(length)||typeof offset!=='number'||typeof length!=='number'||offset<0||length<0||offset+length>text.length||typeof message!=='string')return [];
  const rule=match.rule as {issueType?:string;category?:{id?:string}}|undefined;const category=`${rule?.issueType??''} ${rule?.category?.id??''}`.toLowerCase();
  const kind:WritingIssue['kind']=/misspelling|typo/.test(category)?'spelling':/punctuation/.test(category)?'punctuation':/style|redundancy|plain_english/.test(category)?'style':'grammar';
  const suggestions=Array.isArray(match.replacements)?match.replacements.filter((v:unknown):v is {value:string}=>!!v&&typeof v==='object'&&typeof (v as {value?:unknown}).value==='string'&&(v as {value:string}).value.length<=500).slice(0,5).map(v=>v.value):[];
  return [{id:`premium-${index}-${offset}`,kind,offset,length,original:text.slice(offset,offset+length),suggestions,message:message.slice(0,1000),context:text.slice(Math.max(0,offset-25),offset+length+25),source:'languagetool' as const}];
 });
}
