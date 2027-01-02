/**
 * Small, auditable, offline paraphrase preview. No external model, no network,
 * no guesses at synonyms, facts or domain-specific meanings.
 * The only edits are reviewed, closed phrase-to-phrase equivalences.
 */
import { ENGINE_VERSION } from './version.js';
import { maskNonProse, isProseRange } from './spelling.js';
import { factChanges } from './correctionGuard.js';

export const LOCAL_REWRITE_STYLES = ['improve', 'professional', 'concise', 'simplify'] as const;
export type LocalRewriteStyle = typeof LOCAL_REWRITE_STYLES[number];
export const LOCAL_REWRITE_MAX_CHARS = 6000;
export interface LocalRewriteEdit { offset: number; length: number; original: string; replacement: string }
export interface LocalRewriteResult {
  engine: string; language: string; mode: 'local-phrase-preview';
  rewrite: string; unchanged: boolean; edits: LocalRewriteEdit[];
  reason?: 'unsupported-language' | 'no-supported-phrases' | 'protected-content';
}
type Phrase = readonly [from: string, to: string, styles: readonly LocalRewriteStyle[]];
const all = LOCAL_REWRITE_STYLES;
const direct = ['improve','professional','concise'] as const;
const plain = ['improve','concise','simplify'] as const;
const phrases: readonly Phrase[] = [
  ['in order to', 'to', all],
  ['due to the fact that', 'because', all],
  ['owing to the fact that', 'because', all],
  ['at this point in time', 'now', all],
  ['at the present time', 'now', all],
  ['until such time as', 'until', all],
  ['prior to', 'before', plain],
  ['subsequent to', 'after', plain],
  ['on a daily basis', 'daily', all],
  ['on a weekly basis', 'weekly', all],
  ['on a monthly basis', 'monthly', all],
  ['with regard to', 'about', plain],
  ['with respect to', 'about', plain],
  ['in relation to', 'about', plain],
  ['during the course of', 'during', all],
  ['in the vicinity of', 'near', plain],
  ['make a decision about', 'decide about', direct],
  ['made a decision about', 'decided about', direct],
  ['get in touch with', 'contact', direct],
  ['got in touch with', 'contacted', direct],
  ['take into account', 'consider', all],
  ['took into account', 'considered', all],
  ['in close proximity to', 'near', plain],
  ['by means of', 'using', plain],
  ['as a result of the fact that', 'because', all],
  ['with the exception of', 'except', all],
];
const rules = phrases.map(([from,to,styles]) => ({
  from,to,styles,
  // Spaces only, never bridge a new paragraph, punctuation or a code span.
  pattern: new RegExp('(?<![\\p{L}\\p{N}_\'’/-])'+from.replaceAll(' ','[ \\t]+')+
  '(?![\\p{L}\\p{N}_\'’/-])','giu')
}));
// Deliberately abstain from quoted text, identifiers, code and uncertain
// line boundaries. A quote may span lines; don't guess where it ends.
const quote=/["“”‘]|(?:^|[\s(])'/u;
export function localRewrite(text: string, style: LocalRewriteStyle, language='en-GB'): LocalRewriteResult {
  if(typeof text!=='string'||!text.trim()||text.length>LOCAL_REWRITE_MAX_CHARS||
    !(LOCAL_REWRITE_STYLES as readonly string[]).includes(style)) throw new Error('Invalid local rewrite request');
  const unchanged=(reason:LocalRewriteResult['reason']):LocalRewriteResult=>({
    engine:ENGINE_VERSION,language,mode:'local-phrase-preview',rewrite:text,unchanged:true,edits:[],reason
  });
  if(!/^en(?:-|$)/i.test(language))return unchanged('unsupported-language');
  if(quote.test(text))return unchanged('protected-content');
  const masked=maskNonProse(text), candidates:LocalRewriteEdit[]=[];
  for(const rule of rules){
    if(!rule.styles.includes(style))continue;
    for(const m of masked.matchAll(rule.pattern)){
      const offset=m.index!,length=m[0].length,original=text.slice(offset,offset+length);
      if(!isProseRange(text,masked,offset,length))continue;
      const start=offset===0||/[.!?\n][ \t]*$/.test(text.slice(0,offset));
      const lowercase=original===original.toLowerCase();
      const sentenceCase=original===original[0].toUpperCase()+original.slice(1).toLowerCase();
      if(!lowercase&&!(start&&sentenceCase))continue;
      // Keep negation, quantities, punctuation and every non-matching token.
      const replacement=lowercase?rule.to:rule.to[0].toUpperCase()+rule.to.slice(1);
      candidates.push({offset,length,original,replacement});
    }
  }
  candidates.sort((a,b)=>a.offset-b.offset||b.length-a.length);
  const edits:LocalRewriteEdit[]=[];
  for(const e of candidates)if(!edits.length||e.offset>=edits.at(-1)!.offset+edits.at(-1)!.length)edits.push(e);
  if(!edits.length)return unchanged('no-supported-phrases');
  let rewrite=text;
  for(const e of [...edits].reverse())rewrite=rewrite.slice(0,e.offset)+e.replacement+rewrite.slice(e.offset+e.length);
  if(factChanges(text,rewrite).length)return unchanged('protected-content');
  return {engine:ENGINE_VERSION,language,mode:'local-phrase-preview',rewrite,unchanged:false,edits};
}
