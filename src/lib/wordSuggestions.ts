/** Local, explicit word discovery. The only file requests are static letter
 * shards served by KaiWriter; typed words and context never enter a request.
 */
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
      }));
    catalogPromise = pending;
    pending.catch(() => { if (catalogPromise === pending) catalogPromise = undefined; });
  }
  return catalogPromise;
}
export interface WordSuggestion { word: string; personal: boolean }
export interface WordSuggestionResult { words: WordSuggestion[]; dictionaryUnavailable: boolean }

export async function suggestWords(prefix: string, previous: string, language: CatalogLanguage, personalWords: readonly string[]): Promise<WordSuggestionResult> {
  const p = normalize(prefix);
  if (p && (p.length < 2 || p.length > 40 || !WORD.test(p))) throw new Error('Enter at least two letters of a single English word.');
  if (previous && (previous.length > 80 || /[\r\n]/.test(previous) ||
      !/^[a-z]+(?:['-][a-z]+)*(?: [a-z]+(?:['-][a-z]+)*)?$/.test(normalize(previous))))
    throw new Error('Enter one or two preceding English words, without punctuation.');
  if (!p && !previous.trim()) throw new Error('Enter a word beginning or preceding word.');
  const personal = p ? personalWords.filter(w => {
    const value = normalize(w);
    return WORD.test(value) && value.startsWith(p);
  }).sort((a,b) => Number(normalize(b) === p) - Number(normalize(a) === p) || a.length - b.length || a.localeCompare(b, 'en')) : [];
  const result: WordSuggestion[] = [];
  const add = (word: string, isPersonal: boolean) => {
    if (result.length < 8 && !result.some(e => normalize(e.word) === normalize(word))) result.push({ word, personal: isPersonal });
  };
  let general: string[] = [], dictionaryUnavailable = false;
  try {
    const catalog = await loadCatalog();
    general = (p
      ? await catalog.complete(p, { previous, language, corpus: true, includeExact: true, limit: 8 })
      : await catalog.next(previous, { language, corpus: true, limit: 8 })).map(e => e.word);
  } catch { dictionaryUnavailable = true; }
  // A completed singular, or an explicitly approved personal spelling, stays
  // visible even when plural/longer alternatives would otherwise outrank it.
  for (const word of personal.filter(w => normalize(w) === p)) add(word, true);
  for (const word of general.filter(w => w === p)) add(word, false);
  for (const word of personal) add(word, true);
  for (const word of general) add(word, false);
  return { words: result, dictionaryUnavailable };
}
