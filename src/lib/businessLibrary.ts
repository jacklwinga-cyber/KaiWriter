import { getStorageOwner,storageKey } from './idb';
import type { DocumentBranding } from './branding';
export interface ClientProfile {id:string;name:string;email:string;address:string;}
export interface SavedSection {id:string;title:string;text:string;}
export interface SavedTemplate {id:string;title:string;content:string;}
export interface BusinessLibrary {businessName:string;yourName:string;email:string;brand:DocumentBranding;clients:ClientProfile[];sections:SavedSection[];templates:SavedTemplate[];}
export function loadBusinessLibrary(scope=getStorageOwner()):BusinessLibrary {
 const defaults:BusinessLibrary={businessName:'',yourName:'',email:'',brand:{},clients:[],sections:[],templates:[]};
 try {const stored=JSON.parse(localStorage.getItem(storageKey('kaiwriter-business',scope))??'{}');return {...defaults,...stored,clients:Array.isArray(stored.clients)?stored.clients:[],sections:Array.isArray(stored.sections)?stored.sections:[],templates:Array.isArray(stored.templates)?stored.templates:[]};}catch{return defaults;}
}
export function saveBusinessLibrary(library:BusinessLibrary,scope=getStorageOwner()) {
 const data=JSON.stringify(library);if(data.length>3_000_000)throw new Error('Your library is full. Export a backup and remove unused items.');
 localStorage.setItem(storageKey('kaiwriter-business',scope),data);
}
export function wizardProfileValues() {const l=loadBusinessLibrary();return {yourName:l.yourName,yourCompany:l.businessName,email:l.email};}
