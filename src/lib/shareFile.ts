import {isTauri,invoke} from '@tauri-apps/api/core';
/** Opens the system chooser with a real attachment; never sends to a recipient. */
export async function shareFile(file:File):Promise<'shared'|'cancelled'|'unavailable'> {
 if(isTauri()){await invoke('share_document',{name:file.name,bytes:Array.from(new Uint8Array(await file.arrayBuffer()))});return 'shared';}
 if(typeof navigator.share!=='function'||typeof navigator.canShare!=='function'||!navigator.canShare({files:[file]}))return 'unavailable';
 try{await navigator.share({files:[file],title:file.name});return 'shared';}
 catch(error){if(error instanceof DOMException&&error.name==='AbortError')return 'cancelled';throw error;}
}
