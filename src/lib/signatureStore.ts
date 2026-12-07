import {storageKey} from './idb';
export interface SavedSignature {id:string;name:string;dataUrl:string;createdAt:number}
const key=()=>storageKey('kaiwriter-saved-signatures-v1');
export function listSignatures():SavedSignature[]{
 const raw=localStorage.getItem(key());if(!raw)return [];
 const value:unknown=JSON.parse(raw);
 if(!Array.isArray(value)||!value.every(s=>s&&typeof s.id==='string'&&typeof s.name==='string'&&typeof s.dataUrl==='string'&&/^data:image\/(png|jpeg|webp);base64,/i.test(s.dataUrl)&&typeof s.createdAt==='number'))throw new Error('Saved signatures could not be read. Your document is unchanged.');
 return value;
}
export function saveSignature(name:string,dataUrl:string):SavedSignature{
 if(!/^data:image\/(png|jpeg|webp);base64,/i.test(dataUrl))throw new Error('Choose a valid signature image.');
 const items=listSignatures();const existing=items.find(item=>item.dataUrl===dataUrl);
 if(existing)return existing;
 const signature={id:crypto.randomUUID(),name:name.trim().slice(0,80)||'My signature',dataUrl,createdAt:Date.now()};
 try{localStorage.setItem(key(),JSON.stringify([...items,signature]));}catch{throw new Error('Could not save this signature on your device. Free some browser storage and try again. You can still insert it in this document.');}
 return signature;
}
export function removeSignature(id:string):void{localStorage.setItem(key(),JSON.stringify(listSignatures().filter(item=>item.id!==id)));}
