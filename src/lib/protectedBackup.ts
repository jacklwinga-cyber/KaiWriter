const MAGIC=new TextEncoder().encode('KWBACKUP');
const HEADER_BYTES=41;
const ITERATIONS=600_000;
/**
 * The largest backup one file can hold. It was 60 MB, too small for a workspace with many site
 * photographs. Backups are built in memory, and saving a protected backup holds several copies at
 * once (the text, its bytes, the encrypted copy and the verification copy), so the limit stays
 * well inside what one browser tab on an 8 GB Mac can hold.
 */
export const MAX_BACKUP_BYTES=250_000_000;
export function formatBackupSize(bytes:number):string{return bytes>=1_000_000?`${(bytes/1_000_000).toLocaleString('en-GB',{maximumFractionDigits:1})} MB`:`${Math.max(1,Math.round(bytes/1000))} KB`;}
const aadHeader=(salt:Uint8Array<ArrayBuffer>,iv:Uint8Array<ArrayBuffer>)=>{
 const header=new Uint8Array(HEADER_BYTES);header.set(MAGIC);header[8]=1;
 new DataView(header.buffer).setUint32(9,ITERATIONS,true);header.set(salt,13);header.set(iv,29);return header;
};
function cryptoApi(){if(!globalThis.crypto?.subtle)throw new Error('Protected backups need a secure browser connection or the installed Mac app.');return globalThis.crypto;}
async function keyFor(password:string,salt:Uint8Array<ArrayBuffer>){
 const crypto=cryptoApi();
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITERATIONS,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function encryptBackup(text:string,password:string):Promise<Uint8Array<ArrayBuffer>> {
 if(Array.from(password).length<12||password.length>1024)throw new Error('Use a backup password of at least 12 characters, up to 1,024 characters.');
 const plain=new TextEncoder().encode(text);if(plain.byteLength>MAX_BACKUP_BYTES)throw new Error(`Workspace backup is larger than ${formatBackupSize(MAX_BACKUP_BYTES)}.`);
 const crypto=cryptoApi();const salt=crypto.getRandomValues(new Uint8Array(16));const iv=crypto.getRandomValues(new Uint8Array(12));
 const header=aadHeader(salt,iv);const key=await keyFor(password,salt);
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:header,tagLength:128},key,plain);
 plain.fill(0);const bytes=new Uint8Array(HEADER_BYTES+encrypted.byteLength);bytes.set(header);bytes.set(new Uint8Array(encrypted),HEADER_BYTES);return bytes;
}
export async function decryptBackup(bytes:Uint8Array<ArrayBuffer>,password:string):Promise<string> {
 if(bytes.length<HEADER_BYTES+16||bytes.length>MAX_BACKUP_BYTES+HEADER_BYTES+16||!MAGIC.every((b,i)=>bytes[i]===b)||bytes[8]!==1||new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(9,true)!==ITERATIONS)throw new Error('Not a supported protected KaiWriter backup, or the file is damaged.');
 if(password.length>1024)throw new Error('Incorrect password or damaged backup.');
 const header=bytes.slice(0,HEADER_BYTES);const salt=header.slice(13,29);const iv=header.slice(29,41);
 try {
  const key=await keyFor(password,salt);
  const decrypted=await cryptoApi().subtle.decrypt({name:'AES-GCM',iv,additionalData:header,tagLength:128},key,bytes.slice(HEADER_BYTES));
  const data=new Uint8Array(decrypted);const text=new TextDecoder('utf-8',{fatal:true}).decode(data);data.fill(0);return text;
 }catch{throw new Error('Incorrect password or damaged backup. Your current documents are unchanged.');}
}
export function protectedBackupFilename():string {
 return `KaiWriter-${new Date().toISOString().replace(/[:.]/g,'-')}-${crypto.randomUUID()}.kwbackup`;
}
