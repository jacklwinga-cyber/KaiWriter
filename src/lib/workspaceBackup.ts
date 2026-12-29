import {exportBackupAssets,prepareBackupAssets,LOGO_ARCHIVE,LOGO_DRAFT,CARD_DRAFT,PRINT_DRAFT} from './backupAssets';
import {loadCalendar,saveCalendar,validateCalendarEvents} from './calendar';
import {validateDocumentContent,validateDocumentBranding} from './validateDocument';
import { getStorageOwner,openDb,storageKey } from './idb';
import { loadBusinessLibrary, saveBusinessLibrary } from './businessLibrary';
import { downloadBlob } from './exportPlainText';
import { exportBrandBackup, prepareBrandRestore } from './brand/brandBackup';
import { exportSettingsBackup, prepareSettingsRestore } from './backupSettings';
import { MAX_BACKUP_BYTES, formatBackupSize } from './protectedBackup';

/**
 * What a workspace backup holds, and what it deliberately leaves out. Shown to people before
 * they rely on a backup (brief Phase 3.1: an explicit coverage register).
 */
export const BACKUP_COVERAGE = {
  included: [
    'Documents, their version history and comments', 'Folders', 'Presentations (KaiPresent), with speaker notes and pictures',
    'KaiStudio designs', 'Brand profiles', 'Logos, business cards and Print Studio drafts', 'Imported fonts',
    'Business library (company details, clients, saved sections and templates)', 'Calendar',
    'Personal dictionary and dictionary add-ons', 'Remembered corrections and words kept as written', 'AutoCorrect entries', 'Writing preferences',
    'Proofing language you chose (such as British or American English)', 'Saved signatures', 'KaiAcademy progress, bookmarks and history',
  ],
  excluded: [
    'Version history of KaiStudio designs and presentations (the current version is kept)',
    'AI service keys and sign-in details (never put in a backup, for safety)',
    'Device settings such as theme, ribbon, zoom and AutoFormat options, and KaiPresent’s favourite and recently used templates',
    'Encrypted recovery checkpoints and temporary caches (they can be rebuilt)',
  ],
} as const;

export interface BackupSummary {
  documents: number; presentations: number; designs: number; brandProfiles: number; folders: number; versions: number;
  calendarEvents: number; signatures: number; personalWords: number; bytes: number;
}
export interface RestoreSummary { documents: number; presentations: number; warnings: string[] }
const len=(v:unknown)=>Array.isArray(v)?v.length:0;
/** Counts what a backup holds, for the message shown after saving it. */
export function summariseBackup(text:string):BackupSummary {
 return summarise(JSON.parse(text),new Blob([text]).size);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- counts only; missing parts count as 0
function summarise(b:any,bytes:number):BackupSummary {
 return {documents:len(b.documents),presentations:len(b.brand?.presentations),designs:len(b.brand?.designs),brandProfiles:len(b.brand?.profiles),folders:len(b.stores?.folders??b.folders),versions:len(b.stores?.versions),calendarEvents:len(b.calendar),signatures:len(b.settings?.signatures),personalWords:len(b.settings?.personalWords),bytes};
}
export function describeBackup(s:BackupSummary):string {
 const parts=[[s.documents,'document'],[s.presentations,'presentation'],[s.designs,'design'],[s.brandProfiles,'brand profile'],[s.calendarEvents,'calendar event'],[s.signatures,'saved signature']] as const;
 return `${parts.map(([n,w])=>`${n.toLocaleString('en-GB')} ${w}${n===1?'':'s'}`).join(', ')} (${formatBackupSize(s.bytes)})`;
}
/** Everything a backup holds, gathered from this workspace. */
async function collectWorkspaceBackup(scope:string) {
 const library=loadBusinessLibrary(scope);const db=await openDb(scope);
 const snapshot=await new Promise<Record<string,unknown[]>>((resolve,reject)=>{
  const result:Record<string,unknown[]>={};const tx=db.transaction(['documents','versions','comments','folders'],'readonly');
  for(const name of ['documents','versions','comments','folders']){const req=tx.objectStore(name).getAll();req.onsuccess=()=>{result[name]=req.result;};}
  tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
 const {documents,...stores}=snapshot;
 const assets=await exportBackupAssets();const brand=await exportBrandBackup();const settings=exportSettingsBackup(scope);
 return {format:'kaiwriter-backup',version:3,exportedAt:new Date().toISOString(),documents,stores,library,calendar:loadCalendar(scope),assets,brand,settings,excluded:BACKUP_COVERAGE.excluded};
}
const tooLarge=(bytes:number)=>new Error(`This workspace is ${formatBackupSize(bytes)}, more than the ${formatBackupSize(MAX_BACKUP_BYTES)} a single backup can hold. Nothing was saved. Move some large presentations or pictures out (save them as .kaipresent or Word files), then try again.`);
export async function createWorkspaceBackup(scope=getStorageOwner()):Promise<string> {
 const backup=JSON.stringify(await collectWorkspaceBackup(scope));
 const bytes=new Blob([backup]).size;
 if(bytes>MAX_BACKUP_BYTES)throw tooLarge(bytes);
 return backup;
}
/**
 * The same backup as a file, written one document at a time so the whole workspace is never one
 * long piece of text in memory (Phase 14: about 40% less peak memory on a 120 MB workspace).
 * The result reads back exactly like `createWorkspaceBackup`'s text.
 */
export async function createWorkspaceBackupFile(scope=getStorageOwner()):Promise<{file:Blob;summary:BackupSummary}> {
 const {documents,...rest}=await collectWorkspaceBackup(scope);
 const head=JSON.stringify(rest);
 const parts:string[]=[`${head.slice(0,-1)},"documents":[`];
 documents.forEach((d,i)=>parts.push((i?',':'')+JSON.stringify(d)));
 parts.push(']}');
 const file=new Blob(parts,{type:'application/json'});parts.length=0;
 if(file.size>MAX_BACKUP_BYTES)throw tooLarge(file.size);
 return {file,summary:summarise({...rest,documents},file.size)};
}
/** Saves an unencrypted backup. Returns what it holds, or null when the save was cancelled. */
export async function exportWorkspaceBackup():Promise<BackupSummary|null> {
 const {file,summary}=await createWorkspaceBackupFile();
 const saved=await downloadBlob(file,`KaiWriter-backup-${new Date().toISOString().slice(0,10)}.json`);
 return saved===false?null:summary;
}
/**
 * Reads a backup file. A file cut off while it was being saved or copied, or damaged on the way,
 * is refused with a plain message; nothing is written before this succeeds.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each part is checked field by field below, as before
export function parseBackupText(text:string):any {
 let value:unknown;
 try{value=JSON.parse(text);}catch{throw new Error(text.trim().startsWith('{')?'This backup file is incomplete or damaged (it may have been cut off while it was being saved or copied). Nothing was restored; your current work is unchanged.':'This is not a KaiWriter backup file. Nothing was restored.');}
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('This is not a KaiWriter backup file. Nothing was restored.');
 return value;
}
const restoringScopes=new Set<string>();
/** Restore a backup into the current workspace. `asCopies` (the default) marks names "(restored)". */
export async function restoreWorkspaceBackup(file:File,options:{asCopies?:boolean}={}):Promise<number> {
 return (await restoreWorkspaceBackupDetailed(file,options)).documents;
}
/** Like restoreWorkspaceBackup, and also says how many presentations came back and anything that could not be restored. */
export async function restoreWorkspaceBackupDetailed(file:File,options:{asCopies?:boolean}={}):Promise<RestoreSummary> {
 const scope=getStorageOwner();
 if(restoringScopes.has(scope))throw new Error('A backup restore is already running. Wait for it to finish.');
 restoringScopes.add(scope);
 try{return await restoreBackup(file,scope,options.asCopies!==false);}finally{restoringScopes.delete(scope);}
}
async function restoreBackup(file:File,scope:string,asCopies:boolean):Promise<RestoreSummary> {
 const mark=asCopies?' (restored)':'';
 if(file.size>MAX_BACKUP_BYTES)throw new Error(`This backup is larger than ${formatBackupSize(MAX_BACKUP_BYTES)}.`);
 const backup=parseBackupText(await file.text());
 if(backup.format!=='kaiwriter-backup'||![1,2,3].includes(backup.version)||!Array.isArray(backup.documents))throw new Error('Not a supported KaiWriter backup.');
 // Validate all documents before restoring; copies never overwrite current work.
 for(const d of backup.documents){if(typeof d.name!=='string'||typeof d.content!=='string'||typeof d.id!=='string')throw new Error('Backup contains an invalid document.');if(d.content)validateDocumentContent(d.content);validateDocumentBranding(d.branding);}
 if(backup.documents.length>5000)throw new Error('Backup contains too many documents.');
 const restoredLibrary=backup.library;
 if(restoredLibrary){
  validateDocumentBranding(restoredLibrary.brand);
  for(const key of ['clients','sections','templates'])if(!Array.isArray(restoredLibrary[key])||restoredLibrary[key].length>1000)throw new Error('Invalid business library in backup.');
  for(const c of restoredLibrary.clients)if(typeof c.name!=='string'||typeof c.email!=='string'||typeof c.address!=='string')throw new Error('Invalid client in backup.');
  for(const section of restoredLibrary.sections)if(typeof section.title!=='string'||typeof section.text!=='string')throw new Error('Invalid saved section.');
  for(const t of restoredLibrary.templates){if(typeof t.title!=='string'||typeof t.content!=='string')throw new Error('Invalid saved template.');validateDocumentContent(t.content);}
 }
 const calendar=backup.calendar===undefined?[]:validateCalendarEvents(backup.calendar);
 const mergedCalendar=calendar.length?validateCalendarEvents([...loadCalendar(scope),...calendar.map(e=>({...e,id:crypto.randomUUID()}))]):null;
 // Validate auxiliary stores before writing anything, including hidden history content.
 // The first backup format kept folders at the top of the file; later ones keep them with the other stores.
 const stores=backup.stores??(Array.isArray(backup.folders)?{folders:backup.folders}:{});
 for(const kind of ['versions','comments','folders']) {
  if(stores[kind]!==undefined&&(!Array.isArray(stores[kind])||stores[kind].length>50000))throw new Error('Invalid backup history or folders.');
  for(const entry of stores[kind]??[]) {
   if(!entry||typeof entry.id!=='string')throw new Error('Invalid backup entry.');
   if(kind==='folders') {if(typeof entry.name!=='string')throw new Error('Invalid folder.');}
   else if(typeof entry.documentId!=='string')throw new Error('Invalid history reference.');
   if(kind==='versions') {if(typeof entry.content!=='string'||typeof entry.name!=='string'||!Number.isFinite(entry.createdAt))throw new Error('Invalid version history.');validateDocumentContent(entry.content);}
   if(kind==='comments'&&(['body','authorName'].some(k=>typeof entry[k]!=='string')||!Number.isFinite(entry.createdAt)||typeof entry.resolved!=='boolean'))throw new Error('Invalid comment.');
  }
 }
 if(new Set(backup.documents.map((d:{id:string})=>d.id)).size!==backup.documents.length)throw new Error('Backup contains duplicate document IDs.');
 const assets=await prepareBackupAssets(backup.assets);const brand=await prepareBrandRestore(backup.brand,asCopies);const settings=prepareSettingsRestore(backup.settings,scope);
 const ids=new Map<string,string>();const folders=new Map<string,string>();
 for(const d of backup.documents)if(!d.purgedAt)ids.set(d.id,crypto.randomUUID());
 for(const f of stores.folders??[])folders.set(f.id,crypto.randomUUID());
 const db=await openDb(scope);
 // Local storage and IndexedDB cannot share a transaction. Apply bounded metadata
 // first, and compensate on a failed database commit; document writes are atomic.
 const keys=['kaiwriter-business','kaiwriter-calendar',LOGO_ARCHIVE,LOGO_DRAFT,CARD_DRAFT,PRINT_DRAFT].map(k=>storageKey(k,scope));
 const previous=keys.map(k=>localStorage.getItem(k));
 const rollback=()=>{keys.forEach((key,i)=>{if(previous[i]===null)localStorage.removeItem(key);else localStorage.setItem(key,previous[i]!);});};
 try {
  await assets.applyFonts();assets.applyLogos();
  if(restoredLibrary) {
   const l=loadBusinessLibrary(scope);
   saveBusinessLibrary({...l,businessName:l.businessName||String(restoredLibrary.businessName??''),yourName:l.yourName||String(restoredLibrary.yourName??''),email:l.email||String(restoredLibrary.email??''),brand:l.businessName?l.brand:restoredLibrary.brand??{},clients:[...l.clients,...restoredLibrary.clients.map((c:Record<string,string>)=>({...c,id:crypto.randomUUID()}))],sections:[...l.sections,...restoredLibrary.sections.map((s:Record<string,string>)=>({...s,id:crypto.randomUUID()}))],templates:[...l.templates,...restoredLibrary.templates.map((t:Record<string,string>)=>({...t,id:crypto.randomUUID()}))]},scope);
  }
  if(mergedCalendar)saveCalendar(mergedCalendar,scope);
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction(['documents','versions','comments','folders','outbox'],'readwrite');
   tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error('Restore was cancelled; no documents were added.'));
   try {
    for(const f of stores.folders??[])tx.objectStore('folders').put({...f,id:folders.get(f.id),name:`${f.name}${mark}`});
    for(const d of backup.documents) {
     const id=ids.get(d.id);if(!id)continue;
     tx.objectStore('documents').put({...d,id,name:`${d.name}${mark}`,folderId:folders.get(d.folderId),revision:1,cloudVersion:0,lastModified:Date.now()});
     if(scope.startsWith('cloud:'))tx.objectStore('outbox').put({id,revision:1});
    }
    for(const kind of ['versions','comments'])for(const entry of stores[kind]??[]){const documentId=ids.get(entry.documentId);if(documentId)tx.objectStore(kind).put({...entry,id:crypto.randomUUID(),documentId});}
   } catch(error){tx.abort();reject(error);}
  });
  // Brand profiles and designs are added as copies after the documents are safely written.
  await brand.apply();
 } catch(error) {
  try{rollback();await assets.rollbackFonts();}catch{throw new Error('Documents were not restored. Workspace metadata could not be rolled back because device storage is unavailable. Keep your backup and retry after freeing space.');}
  throw error;
 }
 // Settings are merged last and never block the documents; anything refused is reported, not hidden.
 const warnings=settings.apply();
 return {documents:ids.size,presentations:brand.presentations,warnings};
}
