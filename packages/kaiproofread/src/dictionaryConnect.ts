/** Dictionary Connect 1.9: reference-only local sources and manual external websites.
 * This module has no HTTP client, provider credentials, content scraping, storage,
 * AI dispatch, automatic acceptance, or provider activation path. */
import { normaliseSemanticWord, type SemanticLookup, type SemanticOptions, type SemanticSource } from './semanticLexicon.js';
import { lookupProfessional, type ProfessionalEntry } from './professional.js';
import type { CatalogEntry, CatalogLanguage } from './catalog.js';

export const GLOSSARY_LIMITS = Object.freeze({ packs:3, entries:250, jsonChars:200_000, fileBytes:512_000 });
export interface DictionarySourceDescriptor {
  id: string;
  name: string;
  access: 'local-loader' | 'bundled' | 'user-addon' | 'manual-site';
  purpose: string;
  api: 'not-applicable' | 'written-licence-required';
  website?: string;
}
const SOURCES: readonly DictionarySourceDescriptor[] = [
  {id:'wordnet',name:'WordNet',access:'local-loader',purpose:'Definitions, senses, synonyms and antonyms',api:'not-applicable'},
  {id:'kailexicon-catalog',name:'KaiLexicon vocabulary',access:'local-loader',purpose:'Lexical presence and source provenance',api:'not-applicable'},
  {id:'professional',name:'KaiProofread professional terms',access:'bundled',purpose:'Original professional reference glosses',api:'not-applicable'},
  {id:'local-glossaries',name:'Authorised local glossaries',access:'user-addon',purpose:'User-authorised definitions and related terms; no spell acceptance',api:'not-applicable'},
  {id:'merriam-webster',name:'Merriam-Webster',access:'manual-site',purpose:'Open the official site and type a term there yourself',api:'written-licence-required',website:'https://www.merriam-webster.com/'},
  {id:'oxford-learners',name:"Oxford Learner's Dictionaries",access:'manual-site',purpose:'Open the official site and type a term there yourself',api:'written-licence-required',website:'https://www.oxfordlearnersdictionaries.com/definition/english/'},
];
/** No user-provided term, context, key or URL is accepted by this directory. */
export const listDictionarySources = (): DictionarySourceDescriptor[] => SOURCES.map(source=>({...source}));

export interface GlossaryEntry {
  term: string;
  definition: string;
  locale?: CatalogLanguage;
  synonyms?: string[];
  antonyms?: string[];
  examples?: string[];
}
export interface DictionaryGlossary {
  format: 'kailexicon-glossary';
  schema: 1;
  id: string;
  title: string;
  author: string;
  rights: 'original' | 'authorised-local-display';
  rightsNote: string;
  entries: GlossaryEntry[];
}
export interface GlossarySummary {
  id: string;
  title: string;
  author: string;
  rights: DictionaryGlossary['rights'];
  rightsNote: string;
  count: number;
}
export interface GlossaryReference {
  source: GlossarySummary;
  entry: GlossaryEntry;
}
const object = (x: unknown): x is Record<string,unknown> => x !== null && typeof x === 'object' && !Array.isArray(x);
const fields = (x: Record<string,unknown>, allowed: readonly string[]) => Object.keys(x).every(k=>allowed.includes(k));
const fail = (): never => { throw new Error('Invalid glossary format, rights declaration, or size'); };
const validPlain = (x: unknown,max: number): x is string => typeof x === 'string' && x.trim().length > 0 && x.length <= max &&
  !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(x);
const plain = (x: unknown,max: number): string => validPlain(x,max) ? x.trim() : fail();
const validLanguage = (value: unknown): value is CatalogLanguage => value === 'en-GB' || value === 'en-US';
const term = (x: unknown): string => {
  if (!validPlain(x,80) || !normaliseSemanticWord(x)) return fail();
  return x.trim().replace(/ +/g,' ');
};
function list(value: unknown, maximum: number, parse: (x: unknown)=>string): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > maximum) return fail();
  return value.map(parse);
}

/** Parse only bounded plain JSON. A declaration records the user's assertion, not
 * proof that a commercial publisher has authorised reuse; no provider import path. */
export function parseDictionaryGlossary(json: string): DictionaryGlossary {
  if (typeof json !== 'string' || json.length > GLOSSARY_LIMITS.jsonChars) return fail();
  let value: unknown;
  try { value = JSON.parse(json); } catch { return fail(); }
  if (!object(value) || !fields(value,['format','schema','id','title','author','rights','rightsNote','entries']) ||
      value.format !== 'kailexicon-glossary' || value.schema !== 1 ||
      typeof value.id !== 'string' || !/^[a-z][a-z0-9-]{1,39}$/.test(value.id) ||
      (value.rights !== 'original' && value.rights !== 'authorised-local-display') ||
      !Array.isArray(value.entries) || value.entries.length < 1 || value.entries.length > GLOSSARY_LIMITS.entries) return fail();
  const seen = new Set<string>();
  const entries = value.entries.map((item: unknown): GlossaryEntry => {
    if (!object(item) || !fields(item,['term','definition','locale','synonyms','antonyms','examples'])) return fail();
    const display = term(item.term);
    const key = normaliseSemanticWord(display)!;
    if (seen.has(key) || (item.locale !== undefined && !validLanguage(item.locale))) return fail();
    seen.add(key);
    const synonyms = list(item.synonyms,8,term), antonyms = list(item.antonyms,8,term);
    const examples = list(item.examples,3,x=>plain(x,240));
    return {term:display,definition:plain(item.definition,512),
      ...(item.locale === undefined ? {} : {locale:item.locale}),
      ...(synonyms === undefined ? {} : {synonyms}), ...(antonyms === undefined ? {} : {antonyms}),
      ...(examples === undefined ? {} : {examples})};
  });
  return {format:'kailexicon-glossary',schema:1,id:value.id,title:plain(value.title,80),author:plain(value.author,80),
    rights:value.rights,rightsNote:plain(value.rightsNote,240),entries};
}

/** Copies and validates all packs, including data read back from untrusted local storage. */
export function validateDictionaryGlossaries(packs: unknown): DictionaryGlossary[] {
  if (!Array.isArray(packs) || packs.length > GLOSSARY_LIMITS.packs) return fail();
  const result = packs.map(pack=>parseDictionaryGlossary(JSON.stringify(pack)));
  if (new Set(result.map(pack=>pack.id)).size !== result.length) return fail();
  return result;
}
export function glossarySummary(pack: DictionaryGlossary): GlossarySummary {
  return {id:pack.id,title:pack.title,author:pack.author,rights:pack.rights,rightsNote:pack.rightsNote,count:pack.entries.length};
}
export function lookupGlossaries(packs: readonly DictionaryGlossary[],query: string, language?: CatalogLanguage): GlossaryReference[] {
  const key = normaliseSemanticWord(query);
  if (!key || (language !== undefined && !validLanguage(language))) return [];
  return packs.flatMap(pack=>pack.entries.filter(entry=>normaliseSemanticWord(entry.term) === key &&
    (!language || !entry.locale || entry.locale === language)).map(entry=>({
      source:glossarySummary(pack),entry:{...entry,
        ...(entry.synonyms ? {synonyms:[...entry.synonyms]} : {}),
        ...(entry.antonyms ? {antonyms:[...entry.antonyms]} : {}),
        ...(entry.examples ? {examples:[...entry.examples]} : {})}
    })));
}

type LookupState = 'found' | 'not-found' | 'unavailable' | 'not-configured';
type SourceResult<T> = { state: LookupState; value: T | null };
async function localLookup<T>(load: (()=>Promise<T | null>) | undefined): Promise<SourceResult<T>> {
  if (!load) return {state:'not-configured',value:null};
  try {
    const value = await load();
    return {state:value === null ? 'not-found' : 'found',value};
  } catch { return {state:'unavailable',value:null}; }
}
export interface DictionaryLookup {
  term: string;
  mode: 'local-reference-only';
  sources: { semantic:LookupState; vocabulary:LookupState; professional:LookupState; glossaries:LookupState };
  semantic: SemanticLookup | null;
  vocabulary: CatalogEntry | null;
  professional: ProfessionalEntry[];
  glossaries: GlossaryReference[];
  automaticSpellingAcceptance: false;
}
export interface DictionaryConnectOptions {
  semantic?: {lookup(term:string, options?:SemanticOptions):Promise<SemanticLookup|null>};
  semanticSource?: SemanticSource;
  catalog?: {lookup(term:string):Promise<CatalogEntry|null>};
  glossaries?: readonly DictionaryGlossary[];
}
export function createDictionaryConnect(options: DictionaryConnectOptions = {}) {
  const packs = validateDictionaryGlossaries(options.glossaries ?? []);
  const {semantic,catalog} = options;
  return {
    sources: () => ({directory:listDictionarySources(),semantic:semantic ? options.semanticSource ?? null : null,
      vocabularyConfigured:!!catalog,localGlossaries:packs.map(glossarySummary),externalApiEnabled:false as const}),
    async lookup(query: string, language?: CatalogLanguage, limit = 12): Promise<DictionaryLookup> {
      const key = normaliseSemanticWord(query);
      if (!key || language !== undefined && !validLanguage(language) || !Number.isInteger(limit) || limit < 1 || limit > 20) {
        throw new Error('Invalid dictionary lookup');
      }
      const professional = lookupProfessional(key,{language}).slice(0,limit);
      const glossaries = lookupGlossaries(packs,key,language).slice(0,limit);
      const [sense,vocabulary] = await Promise.all([
        localLookup(semantic ? ()=>semantic.lookup(key,{limit}) : undefined),
        localLookup(catalog ? ()=>catalog.lookup(key) : undefined)
      ]);
      return {term:key,mode:'local-reference-only',sources:{semantic:sense.state,vocabulary:vocabulary.state,
        professional:professional.length ? 'found' : 'not-found',
        glossaries:!packs.length ? 'not-configured' : glossaries.length ? 'found' : 'not-found'},
        semantic:sense.value,vocabulary:vocabulary.value,professional,glossaries,automaticSpellingAcceptance:false};
    },
  };
}
