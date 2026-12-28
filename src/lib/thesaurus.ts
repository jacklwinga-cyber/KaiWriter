/** KaiWriter's offline thesaurus uses the shared KaiProofread lookup. */
import { createThesaurus, type ThesaurusShard } from '../../packages/kaiproofread/src/lexicon';
export { baseForms, POS_LABELS, type PartOfSpeech, type ThesaurusSense, type ThesaurusEntry } from '../../packages/kaiproofread/src/lexicon';

let thesaurus = createThesaurus(async (key) => {
  const response = await fetch('/lexicon/thesaurus/' + key + '.json');
  if (!response.ok) throw new Error('The thesaurus could not be loaded.');
  return response.json() as Promise<ThesaurusShard>;
});

/** Tests replace the network loader and its cache. */
export function setThesaurusLoader(load: (key: string) => Promise<ThesaurusShard>): void {
  thesaurus = createThesaurus(load);
}

export const lookUp = (word: string) => thesaurus.lookUp(word);

/** Match a replacement's capitals to the word it replaces ("Happy" → "Glad", "HAPPY" → "GLAD"). */
export function matchCase(original: string, replacement: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
  if (/^\p{Lu}/u.test(original)) return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  return replacement;
}
