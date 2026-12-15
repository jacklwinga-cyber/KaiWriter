import {listLocalFonts,validateFont,checkRestoredFonts,writeFontSnapshot,type LocalFont} from './customFonts';
import {normalizeLogo,type LogoDesign} from './logoStudio';
import {readScoped,writeScoped} from './scopedLocal';
export const LOGO_DRAFT='kaiwriter-logo-studio-v1';
export const CARD_DRAFT='kaiwriter-business-card-v1';
export const PRINT_DRAFT='kaiwriter-print-studio-v1';
/** Small studio drafts carried in workspace backups as their stored JSON (validated on restore). */
const STUDIO_DRAFTS=[CARD_DRAFT,PRINT_DRAFT] as const;
export const LOGO_ARCHIVE='kaiwriter-logo-archive-v1';
export type SavedLogo={id:string;design:LogoDesign;label?:string};
export function loadSavedLogos():SavedLogo[]{try{const rows=JSON.parse(readScoped(LOGO_ARCHIVE)||'[]');return Array.isArray(rows)?rows.slice(0,10).filter(r=>typeof r.id==='string'&&r.design).map(r=>({id:r.id,design:normalizeLogo(r.design),label:typeof r.label==='string'?r.label.slice(0,100):undefined})):[];}catch{return [];}}
const encode=(data:ArrayBuffer)=>{let s='';const bytes=new Uint8Array(data);for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s);};
export async function exportBackupAssets(){return {fonts:(await listLocalFonts()).map(f=>({name:f.name,family:f.family,data:encode(f.data)})),logoDraft:readScoped(LOGO_DRAFT)?normalizeLogo(JSON.parse(readScoped(LOGO_DRAFT)!)):null,logos:loadSavedLogos(),studio:Object.fromEntries(STUDIO_DRAFTS.map(k=>[k,readScoped(k)]).filter(([,v])=>v))};}
export async function prepareBackupAssets(value:unknown){
 const assets=value as {fonts?:unknown;logoDraft?:unknown;logos?:unknown;studio?:unknown}|undefined;
 if(assets!==undefined&&(!assets||typeof assets!=='object'))throw new Error('Invalid backup assets.');
 const encoded=assets?.fonts??[];if(!Array.isArray(encoded)||encoded.length>100)throw new Error('Invalid font library in backup.');
 let total=0;const incoming:LocalFont[]=[];const seen=new Set<string>();
 for(const f of encoded){if(!f||typeof f.name!=='string'||typeof f.family!=='string'||typeof f.data!=='string'||f.name.length>80||!f.name.trim()||f.family!=='KaiWriter '+f.name||f.data.length>14000000||!/^[A-Za-z0-9+/]*={0,2}$/.test(f.data)||seen.has(f.family))throw new Error('Invalid font in backup.');seen.add(f.family);const decoded=atob(f.data);const bytes=Uint8Array.from(decoded,c=>c.charCodeAt(0));validateFont(bytes.buffer);total+=bytes.byteLength;if(total>50*1024*1024)throw new Error('Backup fonts exceed 50 MB.');incoming.push({name:f.name,family:f.family,data:bytes.buffer});}
 const previousFonts=incoming.length?await listLocalFonts():[];const merged=new Map(previousFonts.map(f=>[f.family,f]));
 for(const f of incoming){const old=merged.get(f.family);const data=new Uint8Array(f.data);if(old&&(old.data.byteLength!==f.data.byteLength||new Uint8Array(old.data).some((b,i)=>b!==data[i])))throw new Error(`A different font named ${f.name} already exists. No documents were restored.`);merged.set(f.family,f);}
 if(merged.size>100||[...merged.values()].reduce((sum,f)=>sum+f.data.byteLength,0)>50*1024*1024)throw new Error('Restored fonts would exceed the local font limit.');
 const logos=assets?.logos??[];if(!Array.isArray(logos)||logos.length>10)throw new Error('Invalid logo archive.');
 const validateLogo=(v:unknown)=>{if(!v||typeof v!=='object'||typeof (v as LogoDesign).name!=='string'||JSON.stringify(v).length>1500000)throw new Error('Invalid logo design.');return normalizeLogo(v as LogoDesign);};
 const designs=logos.map(row=>validateLogo(row?.design));const incomingDraft=assets?.logoDraft?validateLogo(assets.logoDraft):null;const previousDraft=readScoped(LOGO_DRAFT);if(incomingDraft&&previousDraft&&JSON.stringify(normalizeLogo(JSON.parse(previousDraft)))!==JSON.stringify(incomingDraft))designs.unshift(incomingDraft);
 const saved=[...loadSavedLogos(),...designs.map(design=>({id:crypto.randomUUID(),design,label:design.name+' (restored)'}))];
 if(saved.length>10||JSON.stringify(saved).length>3000000)throw new Error('Restored logo archive is full. Export existing designs first.');
 const studioIn=assets?.studio&&typeof assets.studio==='object'?assets.studio as Record<string,unknown>:{};
 const studio=STUDIO_DRAFTS.flatMap(k=>{const v=studioIn[k];if(typeof v!=='string'||v.length>200000)return [];try{const o=JSON.parse(v);return o&&typeof o==='object'&&!Array.isArray(o)?[[k,v] as const]:[];}catch{return [];}});
 await checkRestoredFonts(incoming);
 return {applyFonts:async()=>{if(incoming.length)await writeFontSnapshot([...merged.values()]);},rollbackFonts:async()=>{if(incoming.length)await writeFontSnapshot(previousFonts);},applyLogos:()=>{if(designs.length&&!writeScoped(LOGO_ARCHIVE,JSON.stringify(saved)))throw new Error('Browser storage is full: the restored logos could not be saved.');if(incomingDraft&&!previousDraft)writeScoped(LOGO_DRAFT,JSON.stringify(incomingDraft));for(const [k,v] of studio)if(readScoped(k)===null)writeScoped(k,v);}};
}
