/** Offline, read-only domain terminology. Nothing in this module accepts spelling,
 * changes text, or infers that an occurrence necessarily has its professional meaning. */
import { PROFESSIONAL_PACKS, PROFESSIONAL_SEEDS, type ProfessionalPackId } from './professionalSeeds.js';
import { PROFESSIONAL_EVIDENCE, PROFESSIONAL_AUDIT } from './professionalEvidence.js';
import { type CatalogSource, type CatalogLanguage } from './catalog.js';
import { protectedSpans, touchesLiteral } from './literalSpans.js';
import { normaliseSemanticWord } from './semanticLexicon.js';

export type { ProfessionalPackId } from './professionalSeeds.js';
export interface ProfessionalEvidence {
  /** Exact lookup-key presence, NOT validation of the authored domain gloss. */
  oewnExactSenses: number;
  catalogSources: CatalogSource[];
  dictionaryLanguages: CatalogLanguage[];
}
export interface ProfessionalEntry {
  term: string;
  pack: ProfessionalPackId;
  definition: string;
  locale: CatalogLanguage | 'shared';
  evidence: ProfessionalEvidence;
}
export interface ProfessionalOptions {
  pack?: ProfessionalPackId;
  language?: CatalogLanguage;
  limit?: number;
}
export interface ProfessionalMatch {
  offset: number;
  length: number;
  original: string;
  entries: ProfessionalEntry[];
}
const evidence: Readonly<Record<string, ProfessionalEvidence>> = PROFESSIONAL_EVIDENCE;
const packIds = new Set<string>(PROFESSIONAL_PACKS.map(p => p.id));
const entries = PROFESSIONAL_PACKS.flatMap(p => PROFESSIONAL_SEEDS[p.id].map(([term, definition, locale]): ProfessionalEntry => ({
  term, pack:p.id, definition, locale:locale ?? 'shared',
  evidence:evidence[term.toLowerCase()] ?? {oewnExactSenses:0,catalogSources:[],dictionaryLanguages:[]},
})));
const byTerm = new Map<string, ProfessionalEntry[]>();
for (const entry of entries) {
  const key = normaliseSemanticWord(entry.term);
  if (!key) throw new Error('Invalid professional terminology');
  const existing = byTerm.get(key) ?? [];
  if (existing.some(e => e.pack === entry.pack)) throw new Error('Duplicate professional terminology');
  existing.push(entry);
  byTerm.set(key, existing);
}
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const ordered = [...byTerm.keys()].sort(compare);
const copy = (entry: ProfessionalEntry): ProfessionalEntry => ({...entry,evidence:{...entry.evidence,
  catalogSources:[...entry.evidence.catalogSources],dictionaryLanguages:[...entry.evidence.dictionaryLanguages]}});
function filter(entry: ProfessionalEntry, options: ProfessionalOptions) {
  return (!options.pack || entry.pack === options.pack) &&
    (!options.language || entry.locale === 'shared' || entry.locale === options.language);
}
function validate(options: ProfessionalOptions, max: number, fallback: number) {
  if (options.pack !== undefined && !packIds.has(options.pack)) throw new Error('Unknown professional pack');
  if (options.language !== undefined && !['en-GB','en-US'].includes(options.language)) throw new Error('Unsupported professional language');
  const limit = options.limit ?? fallback;
  if (!Number.isInteger(limit) || limit < 1 || limit > max) throw new Error('Invalid professional limit');
  return limit;
}
export function listProfessionalPacks() {
  return PROFESSIONAL_PACKS.map(p => ({
    ...p, terms: PROFESSIONAL_SEEDS[p.id].length,
    exactOpenWordNet: entries.filter(e => e.pack === p.id && e.evidence.oewnExactSenses > 0).length,
    catalogBacked: entries.filter(e => e.pack === p.id && e.evidence.catalogSources.length > 0).length,
  }));
}
export function professionalInfo() {
  return {mode:'curated-reference-only' as const, uniqueTerms:byTerm.size, entries:entries.length,
    exactOpenWordNet:ordered.filter(k => evidence[k]?.oewnExactSenses > 0).length,
    catalogBacked:ordered.filter(k => evidence[k]?.catalogSources.length > 0).length,
    audit:{...PROFESSIONAL_AUDIT}, packs:listProfessionalPacks(), autoAcceptsSpelling:false};
}
/** Exact phrase or word; never stem, silently correct, or substitute a term. */
export function lookupProfessional(term: string, options: Omit<ProfessionalOptions,'limit'> = {}): ProfessionalEntry[] {
  validate(options, 50, 50);
  const key = normaliseSemanticWord(term);
  return key ? (byTerm.get(key) ?? []).filter(e => filter(e,options)).map(copy) : [];
}
/** Prefix discovery; an empty prefix is allowed only with an explicit pack (browse). */
export function searchProfessional(prefix: string, options: ProfessionalOptions = {}): ProfessionalEntry[] {
  const limit = validate(options, 50, 12);
  const key = prefix.trim() === '' ? '' : normaliseSemanticWord(prefix);
  if (key === null || (!options.pack && key.length < 2)) return [];
  const results: ProfessionalEntry[] = [];
  for (const term of ordered) {
    if (!term.startsWith(key)) continue;
    for (const entry of byTerm.get(term)!) {
      if (filter(entry,options)) results.push(copy(entry));
      if (results.length >= limit) return results;
    }
  }
  return results;
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// Longest eligible phrase takes precedence; do not match inside other words, identifiers
// or hyphenated compounds. Horizontal spaces only; do not span paragraph boundaries.
export function findProfessionalTerms(text: string, options: ProfessionalOptions = {}): ProfessionalMatch[] {
  const limit = validate(options, 200, 100);
  if (text.length > 20_000) throw new Error('Professional scan exceeds 20,000 UTF-16 units');
  const terms = ordered.filter(k => byTerm.get(k)!.some(e => filter(e,options)))
    .sort((a,b) => b.length - a.length || compare(a,b));
  if (!terms.length) return [];
  const pattern = new RegExp("(?<![\\p{L}\\p{N}\\p{M}_'’-])(?:" + terms.map(t => escape(t).replaceAll(' ','[ \\t]+')).join('|') +
    ")(?![\\p{L}\\p{N}\\p{M}_'’-])", 'giu');
  const spans = protectedSpans(text);
  const results: ProfessionalMatch[] = [];
  for (const m of text.matchAll(pattern)) {
    const original = m[0], offset = m.index!;
    if (touchesLiteral(spans,offset,original.length)) continue;
    const key = original.replace(/[ \t]+/g,' ');
    const matched = lookupProfessional(key,{pack:options.pack,language:options.language});
    if (matched.length) results.push({offset,length:original.length,original,entries:matched});
    if (results.length >= limit) break;
  }
  return results;
}
