import {englishVariantFor} from './englishVariants';
import {addonWords} from './advancedWriting';
import type {SpellingMatch} from './spellingEngine';
import {loadWritingPreferences} from './writingPreferences';
export function offlineSpelling(text:string,language:string):Promise<SpellingMatch[]>{
 if(!language.startsWith('en'))return Promise.reject(new Error('The offline spelling dictionary currently supports English. Choose British or American English to use it.'));
 if(text.length>100000)return Promise.reject(new Error('Select a shorter passage to check (up to 100,000 characters).'));
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./spelling.worker.ts',import.meta.url),{type:'module'});
  const stop=()=>{clearTimeout(timer);worker.terminate();};
  const timer=setTimeout(()=>{stop();reject(new Error('Spelling check took too long. Select a shorter passage and try again.'));},30000);
  worker.onmessage=event=>{stop();if(event.data.error)reject(new Error(event.data.error));else resolve(event.data.matches);};
  worker.onerror=()=>{stop();reject(new Error('Offline spelling check could not start.'));};
  worker.postMessage({text,language:englishVariantFor(language)==='en-GB'?'en-GB':'en-US',words:[...loadWritingPreferences().words,...addonWords(language)]});
 });
}
