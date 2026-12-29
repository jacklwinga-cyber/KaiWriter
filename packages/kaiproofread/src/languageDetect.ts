/**
 * Which language is this text in? A small, explainable detector for the languages people are
 * most likely to paste into KaiWriter: it counts the very common short words of each language
 * (articles, pronouns, prepositions, auxiliaries). It does not guess: under six words, or when
 * two languages score close together, the answer is "unclear". English variety (UK/US) is not
 * decided here; spelling checks handle that.
 */

export type DetectedLanguage = 'en' | 'fr' | 'de' | 'es' | 'it' | 'pt' | 'nl';

export interface LanguageGuess {
  /** The best match, or null when the text is too short or too mixed to say. */
  language: DetectedLanguage | null;
  certainty: 'clear' | 'unclear';
  /** Words counted, and the share of them that are common words of each language. */
  words: number;
  scores: Record<DetectedLanguage, number>;
}

const COMMON: Record<DetectedLanguage, string> = {
  en: 'the of and to in is it that was for on are with as be at by this have from or had not but what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into has two more no way could my than been who its now did get our just me he they you i',
  fr: 'le la les de des du un une et est en que qui dans pour pas sur au aux avec ce cette il elle ils nous vous je sont été être ne se plus par mais ou son sa ses leur on mon ma',
  de: 'der die das und ist in zu den von mit sich des auf für nicht ein eine einen dem es auch an als nach wie im noch wird bei aus er sie wir ich sind war hat haben oder aber vom zum zur',
  es: 'el la los las de del y en que un una es por con no para se lo al su sus como más pero sí ya muy también este esta son está fue ha hay yo nosotros ellos usted',
  it: 'il lo la le gli di del della dei e è in che un una per con non si da al alla sono ma come anche più questo questa io noi loro ha hanno era essere',
  pt: 'o a os as de do da dos das e é em que um uma para com não se por mais na no ao como mas foi são está eu nós ele ela seu sua também já muito',
  nl: 'de het een en van in is dat op te zijn met voor niet aan er ook als bij door maar om dan nog wordt werd ik je jij hij zij wij uit naar over heeft hebben was zullen zal kan moet alle deze dit die wat wel geen zo ze ons onze worden',
};
const SETS = Object.fromEntries(Object.entries(COMMON).map(([k, v]) => [k, new Set(v.split(' '))])) as Record<DetectedLanguage, Set<string>>;
const LANGS = Object.keys(COMMON) as DetectedLanguage[];

export function detectLanguage(text: string): LanguageGuess {
  const words = (text.toLowerCase().match(/\p{L}+(?:['’]\p{L}+)?/gu) ?? []).slice(0, 2_000);
  const scores = Object.fromEntries(LANGS.map((l) => [l, 0])) as Record<DetectedLanguage, number>;
  for (const w of words) for (const l of LANGS) if (SETS[l].has(w)) scores[l] += 1;
  for (const l of LANGS) scores[l] = words.length ? Math.round((scores[l] / words.length) * 1000) / 1000 : 0;
  const ranked = [...LANGS].sort((a, b) => scores[b] - scores[a]);
  const [best, second] = ranked;
  const clear = words.length >= 6 && scores[best] >= 0.15 && scores[best] >= scores[second] * 1.5;
  return { language: clear ? best : null, certainty: clear ? 'clear' : 'unclear', words: words.length, scores };
}
