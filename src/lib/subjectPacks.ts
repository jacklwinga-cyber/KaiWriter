/**
 * Subject word packs (KaiLexicon: WordNet 3.1 topic domains, SCOWL and a trade word list): specialist words the spelling
 * dictionaries do not know, so legal, medical or scientific writing is not full of false
 * spelling alarms. A pack is installed as an ordinary dictionary add-on (local to the workspace,
 * can be switched off, exported or removed); it is downloaded only when switched on.
 */
import type { DictionaryAddon } from './advancedWriting';

export const SUBJECT_PACKS = [
  { id: 'legal', name: 'Legal', about: 'certiorari, tortfeasor, usufruct…' },
  { id: 'medical', name: 'Medical', about: 'allograft, amenorrhea, xenograft…' },
  { id: 'finance', name: 'Finance and business', about: 'monopsony, rent-seeking, write-down…' },
  { id: 'technology', name: 'Technology', about: 'subdirectory, rasterize, teraflop…' },
  { id: 'academic', name: 'Academic and science', about: 'abiogenesis, acylation, zygomorphic…' },
  { id: 'building', name: 'Building and electrical', about: 'downlighter, drylining, intumescent, splashback…' },
  { id: 'nature', name: 'Nature and earth sciences', about: 'autotroph, epiphytic, peneplain…' },
  { id: 'arts', name: 'Arts, music and sport', about: 'accelerando, reharmonize, place-kick…' },
  { id: 'extended', name: 'Extended vocabulary (about 40,000 less common words)', about: 'bytecode, frittata, upslope, wetsuit… a 0.5 MB download' },
] as const;
export type SubjectPackId = (typeof SUBJECT_PACKS)[number]['id'];

const addonId = (id: SubjectPackId) => `kailexicon-${id}`;
export const isSubjectPackInstalled = (packs: DictionaryAddon[], id: SubjectPackId) => packs.some((p) => p.id === addonId(id));

/** Download a pack and return the add-on list with it added (or replaced). */
export async function withSubjectPack(packs: DictionaryAddon[], id: SubjectPackId, load: (url: string) => Promise<unknown> = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error('The word pack could not be downloaded. Check your connection.');
  return response.json();
}): Promise<DictionaryAddon[]> {
  const info = SUBJECT_PACKS.find((p) => p.id === id);
  const data = await load(`/lexicon/packs/${id}.json`) as { format?: string; words?: unknown };
  if (!info || data?.format !== 'kaiwriter-subject-pack' || !Array.isArray(data.words) || !data.words.every((w) => typeof w === 'string' && /^[A-Za-z][A-Za-z-]{1,39}$/.test(w))) {
    throw new Error('The word pack is not valid.');
  }
  const addon: DictionaryAddon = { id: addonId(id), name: `${info.name} words (KaiLexicon)`, language: 'en', enabled: true, words: data.words as string[], synonyms: {}, replacements: [] };
  return [...packs.filter((p) => p.id !== addon.id), addon];
}

export const withoutSubjectPack = (packs: DictionaryAddon[], id: SubjectPackId) => packs.filter((p) => p.id !== addonId(id));

/** The small subject packs (not the 0.5 MB extended list), cached once read. */
const packWords = new Map<SubjectPackId, Promise<Set<string> | null>>();
const OFFERED: SubjectPackId[] = ['building', 'legal', 'medical', 'finance', 'technology', 'academic', 'nature', 'arts'];

/**
 * The switched-off subject pack that knows this word, so the spelling card can offer it in one
 * tap ("Add Building and electrical words"). Only reads the small packs, from this app's own files.
 */
export async function packForWord(word: string, packs: DictionaryAddon[], load: (url: string) => Promise<unknown> = async (url) => (await fetch(url)).json()): Promise<(typeof SUBJECT_PACKS)[number] | null> {
  const w = word.toLowerCase();
  for (const id of OFFERED) {
    if (isSubjectPackInstalled(packs, id)) continue;
    if (!packWords.has(id)) packWords.set(id, load(`/lexicon/packs/${id}.json`).then((d) => { const words = (d as { words?: unknown })?.words; return Array.isArray(words) ? new Set(words.map((x) => String(x).toLowerCase())) : null; }).catch(() => null));
    if ((await packWords.get(id))?.has(w)) return SUBJECT_PACKS.find((p) => p.id === id) ?? null;
  }
  return null;
}
