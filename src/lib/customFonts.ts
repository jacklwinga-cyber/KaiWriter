import {openDocumentArchive} from './safeArchive';
export type LocalFont={name:string;family:string;data:ArrayBuffer};
const MAX_FONT=10*1024*1024;const MAX_TOTAL=50*1024*1024;
let connection:Promise<IDBDatabase>|undefined;
function db(){return connection??=new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('kaiwriter-local-fonts',1);r.onupgradeneeded=()=>r.result.createObjectStore('fonts',{keyPath:'family'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>{connection=undefined;reject(r.error);};});}
export async function listLocalFonts():Promise<LocalFont[]>{const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('fonts').objectStore('fonts').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
const loaded=new Map<string,FontFace>();
async function activate(font:LocalFont,replace=false){if(loaded.has(font.family)&&!replace)return;const face=new FontFace(font.family,font.data);await face.load();const old=loaded.get(font.family);if(old)document.fonts.delete(old);document.fonts.add(face);loaded.set(font.family,face);}
export async function restoreLocalFonts(){const fonts=await listLocalFonts();await Promise.allSettled(fonts.map(font=>activate(font)));return fonts;}
export function validateFont(data:ArrayBuffer){if(data.byteLength>MAX_FONT)throw new Error('Each font must be smaller than 10 MB.');const bytes=new Uint8Array(data);const tag=String.fromCharCode(...bytes.slice(0,4));if(data.byteLength<12||!['OTTO','wOFF','wOF2','true'].includes(tag)&&!(bytes[0]===0&&bytes[1]===1&&bytes[2]===0&&bytes[3]===0))throw new Error('Choose a valid TTF, OTF, WOFF or WOFF2 font.');}
export async function importLocalFonts(file:File):Promise<LocalFont[]>{
 if(file.size>MAX_FONT)throw new Error('Choose a font or ZIP smaller than 10 MB.');
 const data=await file.arrayBuffer();let candidates:{name:string;data:ArrayBuffer}[]=[];
 if(/\.zip$/i.test(file.name)){const zip=await openDocumentArchive(data);const entries=Object.values(zip.files).filter(f=>!f.dir&&!f.name.startsWith('__MACOSX/')&&/\.(ttf|otf|woff2?)$/i.test(f.name));if(!entries.length)throw new Error('No supported fonts found in this ZIP.');if(entries.length>20)throw new Error('Import up to 20 fonts at a time.');for(const entry of entries)candidates.push({name:entry.name.split('/').pop()!,data:await entry.async('arraybuffer')});}
 else {if(!/\.(ttf|otf|woff2?)$/i.test(file.name))throw new Error('Choose TTF, OTF, WOFF, WOFF2 or a font ZIP.');candidates=[{name:file.name,data}];}
 const existing=await listLocalFonts();const prepared:LocalFont[]=[];
 for(const candidate of candidates){validateFont(candidate.data);const name=candidate.name.replace(/\.[^.]+$/,'').replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,80);if(!name)throw new Error('This font needs a readable file name.');prepared.push({name,family:'KaiWriter '+name,data:candidate.data});}
 const merged=new Map(existing.map(f=>[f.family,f]));for(const f of prepared)merged.set(f.family,f);
 if(merged.size>100||[...merged.values()].reduce((n,f)=>n+f.data.byteLength,0)>MAX_TOTAL)throw new Error('The local font library limit is 100 fonts or 50 MB.');
 // Decode every font before committing the batch, so broken fonts report an error.
 for(const font of prepared)await activate(font,true);
 const d=await db();await new Promise<void>((resolve,reject)=>{const tx=d.transaction('fonts','readwrite');for(const font of prepared)tx.objectStore('fonts').put(font);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
 window.dispatchEvent(new Event('kaiwriter-fonts-changed'));return prepared;
}

export async function writeFontSnapshot(fonts:LocalFont[]):Promise<void>{
 const d=await db();await new Promise<void>((resolve,reject)=>{const tx=d.transaction('fonts','readwrite');const store=tx.objectStore('fonts');store.clear();for(const font of fonts)store.put(font);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
 await restoreLocalFonts();window.dispatchEvent(new Event('kaiwriter-fonts-changed'));
}
export async function checkRestoredFonts(fonts:LocalFont[]){for(const font of fonts){validateFont(font.data);if(typeof FontFace!=='undefined')await new FontFace(font.family,font.data).load();}}
