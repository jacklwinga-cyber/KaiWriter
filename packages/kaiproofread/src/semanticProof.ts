import type { GrammarFinding } from './grammar.js';
import {maskLiterals, protectedSpans, type LiteralSpan} from './literalSpans.js';
// Explicit, narrow context rules; not a general semantic correctness classifier.
const phraseRules: [RegExp, Record<string,string>, string,string][]=[
  [/\blook(?:s|ed|ing)?[ \t]+forward[ \t]+to[ \t]+(hear|see|meet|receive)\b/giu,{hear:'hearing',see:'seeing',meet:'meeting',receive:'receiving'},'look-forward','Use the -ing form after “look forward to”.'],
  [/\b(?:please[ \t]+)(bare)(?=[ \t]+with[ \t]+(?:me|us)\b)/giu,{bare:'bear'},'bear-with','“Bear with” means to be patient.'],
  [/\b(?:please[ \t]+)(advice)(?=[ \t]+(?:me|us)\b)/giu,{advice:'advise'},'advise-verb','Use the verb “advise”.'],
  [/\b(?:need|needs|needed|seek|seeking|want|wanted)[ \t]+(?:your|his|her|their|some)[ \t]+(advise)\b/giu,{advise:'advice'},'advice-noun','Use the noun “advice”.'],
  [/\bplease[ \t]+(except)(?=[ \t]+(?:my|our)[ \t]+apologies\b)/giu,{except:'accept'},'accept-apologies','Use “accept” when asking someone to receive an apology.']
];
const numberPairs=new Map<string,string>('sweetener:sweeteners invoice:invoices estimate:estimates receipt:receipts appointment:appointments document:documents radiator:radiators boiler:boilers'.split(' ').map(x=>x.split(':') as [string,string]));
const reverse=new Map([...numberPairs].map(([a,b])=>[b,a]));
const numberPattern=/\b(a|an|each|every|these|those|several|both)[ \t]+([a-z]+)(?=[ \t]*(?:[.,;!?]|$)|[ \t]+(?:is|are|was|were|has|have|needs|need)\b)/giu;
const caseLike=(old: string,newWord: string)=>old===old.toUpperCase()?newWord.toUpperCase():old[0]===old[0].toUpperCase()?newWord[0].toUpperCase()+newWord.slice(1):newWord;
export function semanticProofFindings(text: string, spans: readonly LiteralSpan[]=protectedSpans(text)): GrammarFinding[] {
 const prose=maskLiterals(text,spans);
 const findings: GrammarFinding[]=[];
 const add=(m: RegExpMatchArray,token: string,replacement: string|undefined,rule: string,message: string)=>{if(!replacement)return;const offset=m.index!+m[0].lastIndexOf(token);findings.push({offset,length:token.length,original:token,kind:'grammar',rule:'kai-semantic-'+rule,message,suggestions:[caseLike(token,replacement)]});};
 for(const [pattern,replacements,rule,message] of phraseRules)for(const m of prose.matchAll(pattern))add(m,m[1],replacements[m[1].toLowerCase()],rule,message);
 for(const m of prose.matchAll(numberPattern)){
   const plural=['these','those','several','both'].includes(m[1].toLowerCase()),word=m[2].toLowerCase();
   add(m,m[2],(plural?numberPairs:reverse).get(word),'noun-number','Match the noun number to its determiner.');
 }
 return findings;
}
