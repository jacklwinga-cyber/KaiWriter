import {openDocumentArchive} from './safeArchive';
/** Runs in the conversion worker, keeping archive checks off the UI thread. */
export async function inspectWordArchive(data:ArrayBuffer):Promise<string>{
 const zip=await openDocumentArchive(data);
 if(!zip.file('[Content_Types].xml'))throw new Error('This is not a valid Word document.');
 // Macros and embedded objects are never run or opened: the converter reads only the
 // document text, so their parts are simply ignored and listed in the import report.
 const xml=await zip.file('word/document.xml')?.async('string');
 if(!xml)throw new Error('This is not a valid Word document.');
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw new Error('Document XML contains unsupported declarations.');
 return xml;
}
