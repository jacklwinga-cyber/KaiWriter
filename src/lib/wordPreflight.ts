import {openDocumentArchive} from './safeArchive';
/** Runs in the conversion worker, keeping archive checks off the UI thread. */
export async function inspectWordArchive(data:ArrayBuffer):Promise<string>{
 const zip=await openDocumentArchive(data);
 if(!zip.file('[Content_Types].xml'))throw new Error('This is not a valid Word document.');
 if(Object.keys(zip.files).some(name=>/vbaProject|word\/embeddings\//i.test(name)))throw new Error('This Word file contains macros or embedded objects. Save a clean DOCX copy before importing.');
 const xml=await zip.file('word/document.xml')?.async('string');
 if(!xml)throw new Error('This is not a valid Word document.');
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw new Error('Document XML contains unsupported declarations.');
 return xml;
}
