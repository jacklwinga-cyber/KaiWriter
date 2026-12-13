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
 if(tableNestingDepth(xml)>MAX_TABLE_NESTING)throw new Error(`This document has tables nested more than ${MAX_TABLE_NESTING} levels deep, which Word itself cannot create. It cannot be opened safely.`);
 return xml;
}

/** Word allows tables inside tables up to 63 levels; deeper files are damaged or built to stall readers. */
export const MAX_TABLE_NESTING=63;
export function tableNestingDepth(xml:string):number{
 let depth=0,max=0;const tag=/<(\/?)w:tbl[\s>]/g;let m:RegExpExecArray|null;
 while((m=tag.exec(xml))){depth+=m[1]?-1:1;if(depth>max){max=depth;if(max>MAX_TABLE_NESTING)return max;}}
 return max;
}
