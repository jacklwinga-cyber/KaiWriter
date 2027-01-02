/** Local, explicit word discovery. The only file requests are static letter
 * shards served by KaiWriter; typed words and context never enter a request.
 */
import { learnedCompletions } from './correctionMemory';
import type { CatalogLanguage, createVocabularyCatalog } from '../../packages/kaiproofread/src/catalog';

const WORD = /^[a-z]+(?:['-][a-z]+)*$/;
const normalize = (value: string) => value.trim().normalize('NFC').toLowerCase().replaceAll('’', "'");
// Don't pull the frequency tables into the initial editor UI. Load the catalog
// only after Find suggestions, then reuse its static shard cache.
let catalogPromise: Promise<ReturnType<typeof createVocabularyCatalog>> | undefined;
function loadCatalog() {
  if (!catalogPromise) {
    const pending = import('../../packages/kaiproofread/src/catalog').then(({ createVocabularyCatalog }) =>
      createVocabularyCatalog(async letter => {
        const response = await fetch('/lexicon/catalog/' + letter + '.tsv');
        if (!response.ok) throw new Error('Vocabulary shard unavailable.');
        return response.text();
      },{modernVocabulary:true}));
    catalogPromise = pending;
    pending.catch(() => { if (catalogPromise === pending) catalogPromise = undefined; });
  }
  return catalogPromise;
}
/** Only exact words accepted in the chosen dictionary qualify for a
 * morphology review, using the same cached local shards as completion. */
export async function knownVocabularyForm(word:string,language:CatalogLanguage):Promise<boolean>{
 const catalog=await loadCatalog();
 return (await catalog.lookup(word))?.dictionaryLanguages.includes(language)??false;
}
export interface WordSuggestion { word: string; personal: boolean; source?: 'pack'; learned?: boolean }
export interface WordSuggestionResult { words: WordSuggestion[]; dictionaryUnavailable: boolean }

export async function suggestWords(prefix: string, previous: string, language: CatalogLanguage, personalWords: readonly string[], packWords: readonly string[] = [], following = ''): Promise<WordSuggestionResult> {
  const p = normalize(prefix);
  if (p && (p.length < 2 || p.length > 40 || !WORD.test(p))) throw new Error('Enter at least two letters of a single English word.');
  if (previous && (previous.length > 120 || /[\r\n]/.test(previous) ||
      !/^[a-z]+(?:['-][a-z]+)*(?: [a-z]+(?:['-][a-z]+)*){0,3}$/.test(normalize(previous))))
    throw new Error('Enter one to four preceding English words, without punctuation.');
  if (following && (following.length > 32 || /[\r\n]/.test(following) ||
      !/^[a-z]{1,32}$/.test(normalize(following)) || !/^[a-z]{1,32}$/.test(normalize(previous).split(' ').at(-1) ?? '')))
    throw new Error('Enter one following word and valid preceding words for gap suggestions.');
  if (!p && !previous.trim()) throw new Error('Enter a word beginning or preceding word.');
  const personal = p ? personalWords.filter(w => {
    const value = normalize(w);
    return WORD.test(value) && value.startsWith(p);
  }).sort((a,b) => Number(normalize(b) === p) - Number(normalize(a) === p) || a.length - b.length || a.localeCompare(b, 'en')) : [];
  const pack = p ? packWords.filter(w => {
    const value=normalize(w); return WORD.test(value) && value.startsWith(p);
  }).sort((a,b)=>Number(normalize(b)===p)-Number(normalize(a)===p)||a.length-b.length||a.localeCompare(b,'en')).slice(0,20) : [];
  const learned = p ? learnedCompletions(p).slice(0,20) : [];
  const result: WordSuggestion[] = [];
  const add = (word: string, isPersonal: boolean, source?: 'pack', remembered=false) => {
    if (result.length < 8 && !result.some(e => normalize(e.word) === normalize(word))) result.push({
      word, personal: isPersonal, ...(source?{source}:{}), ...(remembered?{learned:true}:{})
    });
  };
  let contextual: string[] = [];
  let general: string[] = [], verifiedLearned: string[] = [], dictionaryUnavailable = false;
  try {
    const catalog = await loadCatalog();
    general = (p
      ? await catalog.complete(p, { previous, following: following || undefined, language, corpus: true, frequencyRank: true, contextualRank: true, includeExact: true, limit: 20 })
      : await catalog.next(previous, { following: following || undefined, language, contextualRank: true, limit: 8 })).map(e => e.word);
    if(p && previous){
      const {completionContextSupport}=await import('../../packages/kaiproofread/src/adaptiveVocabulary');
      contextual=general.filter(word=>completionContextSupport(word,p,previous,following)>0);
      // Prefer the distinctly best supported, already verified suggestions,
      // preserving catalog order within ties. Keep all other words available.
      contextual.sort((a,b)=>completionContextSupport(b,p,previous,following)-completionContextSupport(a,p,previous,following));
    }
    // A chosen word may have fallen outside today's top candidates. It must
    // still be accepted for the active locale, not merely remembered.
    if (p) {
      const entries=await Promise.all(learned.map(word=>catalog.lookup(word)));
      verifiedLearned=entries.flatMap(e=>e?.dictionaryLanguages.includes(language)?[e.word]:[]);
    }
  } catch { dictionaryUnavailable = true; }
  // A completed singular, or an explicitly approved personal spelling, stays
  // visible even when plural/longer alternatives would otherwise outrank it.
  for (const word of personal.filter(w => normalize(w) === p)) add(word, true);
  // Do not demote the exact singular to satisfy a remembered plural.
  // When a clear count cue supports a different completion, the catalogue
  // ranks that form first even when the prefix is itself a different word.
  if(contextual.length && general[0]===contextual[0])add(contextual[0],false,undefined,learned.includes(contextual[0]));
  for (const word of general.filter(w => w === p)) add(word, false);
  for (const word of pack.filter(w=>normalize(w)===p)) add(word,false,'pack');
  for (const word of personal) add(word, true);
  for (const word of contextual.slice(0,3)) add(word,false,undefined,learned.includes(word));
  for (const word of learned) {
    const fromPack=pack.find(w=>normalize(w)===word);
    if (fromPack) add(fromPack,false,'pack',true);
    else if(verifiedLearned.includes(word)) add(word,false,undefined,true);
  }
  for (const word of pack) add(word,false,'pack');
  for (const word of general) add(word, false);
  return { words: result, dictionaryUnavailable };
}
