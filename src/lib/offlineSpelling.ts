import {englishVariantFor} from './englishVariants';
import {activeDictionaryAddons} from './advancedWriting';
import {specialistSuggestionWords} from './subjectPacks';
import type {SpellingMatch} from './spellingEngine';
import {loadWritingPreferences} from './writingPreferences';
import {languageRequest} from './languageClient';
/** Dictionary spelling for a passage, in the shared background language worker. */
export async function offlineSpelling(text:string,language:string):Promise<SpellingMatch[]>{
 if(!language.startsWith('en'))throw new Error('The offline spelling dictionary currently supports English. Choose British or American English to use it.');
 if(text.length>2_000_000)throw new Error('Select a shorter passage to check (up to 2,000,000 characters).');
 let matches:SpellingMatch[]=[];
 const personal=loadWritingPreferences().words;
 const addons=activeDictionaryAddons(language);
 await languageRequest({op:'spell',text,language:englishVariantFor(language)==='en-GB'?'en-GB':'en-US',words:[...personal,...addons.flatMap(a=>a.words)],personal,specialist:specialistSuggestionWords(addons)},reply=>{if('matches' in reply){matches=reply.matches;return true;}return false;});
 return matches;
}
