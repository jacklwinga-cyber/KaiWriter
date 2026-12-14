import JSZip from 'jszip';
const MAX_TOTAL = 60 * 1024 * 1024;
const MAX_ENTRY = 20 * 1024 * 1024;
/** Check actual streamed output, not just untrusted ZIP directory sizes. */
export async function openDocumentArchive(data: ArrayBuffer): Promise<JSZip> {
  if (data.byteLength < 4 || new DataView(data).getUint32(0, true) !== 0x04034b50) throw new Error('The file is not a valid ZIP-based document.');
  const zip = await JSZip.loadAsync(data);
  const entries = Object.values(zip.files);
  if (entries.length > 3000) throw new Error('This document contains too many archive entries.');
  let total = 0;let failed=false;
  const files=entries.filter(entry=>!entry.dir);
  const inspect=async(entry:typeof entries[number])=>{
    let bytes=0;
    await new Promise<void>((resolve,reject)=>{
      const stream=(entry as typeof entry & {internalStream(type:'uint8array'):JSZip.JSZipStreamHelper<Uint8Array>}).internalStream('uint8array');
      stream.on('data',chunk=>{
        bytes+=chunk.length;total+=chunk.length;
        if(failed||bytes>MAX_ENTRY||total>MAX_TOTAL){failed=true;stream.pause();reject(new Error('This document expands beyond the safe import limit.'));}
      }).on('error',error=>{failed=true;reject(error);}).on('end',resolve).resume();
    });
  };
  // Small batches avoid one asynchronous scheduling round trip per ZIP entry,
  // without inflating thousands of entries concurrently or trusting ZIP sizes.
  for(let start=0;start<files.length;start+=8)await Promise.all(files.slice(start,start+8).map(inspect));
  return zip;
}
export function parseDocumentXml(xml: string): Document {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('Document XML contains unsupported declarations.');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Document XML is damaged.');
  return doc;
}
