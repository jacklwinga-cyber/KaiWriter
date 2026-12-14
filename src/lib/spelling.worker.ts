import {checkSpelling} from './spellingEngine';
import usAff from '../vendor/dictionaries/en-US/index.aff?raw';
import usDic from '../vendor/dictionaries/en-US/index.dic?raw';
import gbAff from '../vendor/dictionaries/en-GB/index.aff?raw';
import gbDic from '../vendor/dictionaries/en-GB/index.dic?raw';
self.onmessage=(event:MessageEvent<{text:string;language:string;words:string[]}>)=>{
 try{const {text,language,words}=event.data;self.postMessage({matches:checkSpelling(text,language==='en-GB'?gbAff:usAff,language==='en-GB'?gbDic:usDic,words)});}catch{self.postMessage({error:'The offline spelling dictionary could not be loaded.'});}
};
