import { GLOSSARY_LIMITS, validateDictionaryGlossaries, type DictionaryGlossary } from '../../packages/kaiproofread/src/dictionaryConnect';

export const GLOSSARY_STORAGE_KEY = 'kaiproofread.local-glossaries.v1';
type LocalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function readLocalGlossaries(storage: LocalStorage): DictionaryGlossary[] {
  const raw = storage.getItem(GLOSSARY_STORAGE_KEY);
  if (raw === null) return [];
  if (raw.length > GLOSSARY_LIMITS.packs * GLOSSARY_LIMITS.jsonChars + 32) throw new Error('Stored glossaries exceed size limit');
  return validateDictionaryGlossaries(JSON.parse(raw));
}
export function saveLocalGlossaries(storage: LocalStorage, packs: unknown): DictionaryGlossary[] {
  const validated = validateDictionaryGlossaries(packs);
  if (validated.length) storage.setItem(GLOSSARY_STORAGE_KEY, JSON.stringify(validated));
  else storage.removeItem(GLOSSARY_STORAGE_KEY);
  return validated;
}
