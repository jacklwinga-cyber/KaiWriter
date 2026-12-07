import {useEffect,useState} from 'react';
import {boundaryDesign,boundaryThickness,type BoundaryDesign} from './pageBoundary';
type PageGuides={ruler?:boolean;grid?:boolean;boundaries?:boolean;pageBoundary?:boolean;boundaryDesign?:BoundaryDesign;boundaryThickness?:number};
const KEY='kaiwriter-page-guides';
export function usePageGuides(){
 const read=()=>{try{const value=JSON.parse(localStorage.getItem(KEY)??'{}');return {...value,boundaryDesign:boundaryDesign(value?.boundaryDesign).id,boundaryThickness:boundaryThickness(value?.boundaryThickness)} as PageGuides;}catch{return {};}};
 const [guides,setGuides]=useState(read);
 useEffect(()=>{const refresh=()=>setGuides(read());window.addEventListener('kaiwriter-page-guides',refresh);return()=>window.removeEventListener('kaiwriter-page-guides',refresh);},[]);
 const update=<K extends keyof PageGuides>(key:K,value:PageGuides[K])=>{const next={...read(),[key]:value};localStorage.setItem(KEY,JSON.stringify(next));window.dispatchEvent(new Event('kaiwriter-page-guides'));};
 return {guides,update};
}
