import { storageKey } from './idb';
export type ProductEvent='document_created'|'document_imported'|'import_failed'|'export_docx'|'export_pdf'|'export_txt'|'export_failed'|'sync_failed';
export function recordEvent(event:ProductEvent) {
 try {const key=storageKey('kaiwriter-usage');const counts=JSON.parse(localStorage.getItem(key)??'{}');counts[event]=(counts[event]??0)+1;
 if(event.startsWith('export_')&&event!=='export_failed')counts.firstExportAt??=Date.now();counts.firstUsedAt??=Date.now();localStorage.setItem(key,JSON.stringify(counts));}catch{/* Usage counts must never block writing. */}
}
export function getUsageCounts():Record<string,number> {try{return JSON.parse(localStorage.getItem(storageKey('kaiwriter-usage'))??'{}');}catch{return {};}}
