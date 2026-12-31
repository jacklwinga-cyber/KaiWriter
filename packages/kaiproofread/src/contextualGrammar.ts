/**
 * KaiProofread 2.0: conservative contextual English checks. These are explicit,
 * bounded linguistic patterns, not a statistical parser or neural model.
 * Evidence is review-only and contains UTF-16 ranges in the original text.
 */
import type { GrammarFinding } from './grammar.js';
import { sentences } from './sentence.js';
import { isProseRange, maskNonProse } from './spelling.js';

export type ContextCategory = 'agreement' | 'verb-form' | 'word-choice' | 'phrase';
export interface ContextFinding extends GrammarFinding {
  category: ContextCategory;
  contextOffset: number;
  contextLength: number;
  evidence: string[];
  reviewOnly: true;
}
interface Rule {
  id: string;
  category: ContextCategory;
  pattern: RegExp;
  replacement: (m: RegExpMatchArray) => string;
  explanation: string;
  cues: readonly string[];
}

const caseLike = (original: string, replacement: string) =>
  original.length > 1 && original === original.toUpperCase() ? replacement.toUpperCase() :
    /^\p{Lu}/u.test(original) ? replacement.charAt(0).toUpperCase() + replacement.slice(1) : replacement;
const lower = (m:RegExpMatchArray) => m.groups!.target.toLowerCase();
const sg:Readonly<Record<string,string>> = {are:'is',were:'was',have:'has'};
const pl:Readonly<Record<string,string>> = {is:'are',was:'were',has:'have'};
const participle:Readonly<Record<string,string>> = {went:'gone',saw:'seen',wrote:'written',took:'taken',ate:'eaten',gave:'given',drove:'driven',broke:'broken',chose:'chosen',spoke:'spoken',began:'begun',forgot:'forgotten',ran:'run',fell:'fallen',drank:'drunk',sang:'sung'};
const base:Readonly<Record<string,string>> = {went:'go',saw:'see',wrote:'write',took:'take',ate:'eat',gave:'give',drove:'drive',broke:'break',chose:'choose',spoke:'speak',began:'begin',forgot:'forget',ran:'run',fell:'fall',drank:'drink',sang:'sing',goes:'go',writes:'write',takes:'take',sends:'send',checks:'check',works:'work',arrives:'arrive',needs:'need',uses:'use',makes:'make',does:'do',has:'have'};

// Deliberately bounded vocabularies: avoid collective nouns, singular-looking
// plurals, variable count nouns, coordinated subjects and open-ended POS guesses.
const singularHeads='price|cost|amount|value|length|size|weight|status|condition|total|number';
const pluralHeads='prices|costs|amounts|values|lengths|sizes|weights|dates|deadlines|details|results';
const pluralObjects='items|products|parts|components|documents|invoices|payments|orders|materials|reports|tests|measurements|repairs|jobs|projects|customers|students|employees|files|records';
const singularObjects='invoice|payment|order|report|test|meeting|project|job|document|item|product|part|component|file|record|repair|contract|appointment|inspection';
const singularCount='invoice|document|report|file|item|product|part|component|contract|payment|order|appointment|inspection';
const pluralCount='invoices|documents|reports|files|items|products|parts|components|contracts|payments|orders|appointments|inspections';
const pronoun='i|you|he|she|it|we|they';
const adverb='already|ever|never|just|recently|finally|always|usually|often|really|probably|actually|easily';
const past=Object.keys(participle).join('|');
const wrongBase=Object.keys(base).filter(word=>word!=='saw'&&word!=='fell').join('|');
const join='[ \\t]+';
const head = '^' + '[ \\t]*';
const boundary='(?![\\p{L}\\p{N}_’\'-])';
const start='(?<![\\p{L}\\p{N}_’\'-])';
const pattern = (s:string) => new RegExp(s,'dgiu');
const target = (s:string) => '(?<target>'+s+')';
const words = (s:string) => '(?:'+s+')';
const rule = (id:string,category:ContextCategory,body:string,replacement:Rule['replacement'],explanation:string,cues:string[]):Rule =>
  ({id,category,pattern:pattern(body),replacement,explanation,cues});
const fixed = (replacement:string) => () => replacement;
const phrase = (s:string) => s.replaceAll(' ',join);
const rules:readonly Rule[] = [
  rule('context-head-singular','agreement',head+'the'+join+words(singularHeads)+join+'of'+join+'(?:the|these|those|our|your|their)'+join+words(pluralObjects)+join+target('are|were|have')+boundary,
    m=>sg[lower(m)],'The main subject is singular, even though the nearby noun is plural. Match the verb to the main subject.',['singular subject head','intervening plural noun','plural verb']),
  rule('context-head-plural','agreement',head+'the'+join+words(pluralHeads)+join+'(?:of|for)'+join+'(?:the|this|that|our|your|their)'+join+words(singularObjects)+join+target('is|was|has')+boundary,
    m=>pl[lower(m)],'The main subject is plural, even though the nearby noun is singular. Match the verb to the main subject.',['plural subject head','intervening singular noun','singular verb']),
  rule('context-demonstrative-singular','agreement',head+target('these|those')+join+words(singularCount)+join+'(?:is|was|has)'+boundary,
    m=>lower(m)==='these'?'this':'that','The noun and verb are singular. Use a singular demonstrative.',['plural demonstrative','countable singular noun','singular verb']),
  rule('context-demonstrative-plural','agreement',head+target('this|that')+join+words(pluralCount)+join+'(?:are|were|have)'+boundary,
    m=>lower(m)==='this'?'these':'those','The noun and verb are plural. Use a plural demonstrative.',['singular demonstrative','countable plural noun','plural verb']),
  rule('context-perfect-adverb','verb-form',head+words(pronoun)+join+words("have|has|had|haven['’]t|hasn['’]t|hadn['’]t")+join+words(adverb)+join+target(past)+boundary,
    m=>participle[lower(m)],'Use the past participle after a perfect auxiliary, even with an adverb between them.',['subject pronoun','perfect auxiliary','intervening adverb','irregular past form']),
  rule('context-perfect-question','verb-form',head+words('have|has|had')+join+words(pronoun)+join+words(adverb)+join+target(past)+boundary,
    m=>participle[lower(m)],'Use the past participle after a perfect auxiliary in a question.',['perfect auxiliary','subject pronoun','intervening adverb','irregular past form']),
  rule('context-do-adverb','verb-form',head+words(pronoun)+join+words("do|does|did|don['’]t|doesn['’]t|didn['’]t")+join+'(?:not'+join+')?'+words(adverb+'|not')+join+target(wrongBase)+boundary,
    m=>base[lower(m)],'Use the base form after do, does or did, even with an intervening adverb or negation.',['subject pronoun','do auxiliary','intervening adverb or negation','inflected verb']),
  rule('context-do-question','verb-form',head+words('do|does|did')+join+words(pronoun)+join+words(adverb)+join+target(wrongBase)+boundary,
    m=>base[lower(m)],'Use the base form after do, does or did in a question.',['do auxiliary','subject pronoun','intervening adverb','inflected verb']),
  rule('context-modal-adverb','verb-form',head+words(pronoun)+join+words("can|could|will|would|should|must|might|may|can['’]t|won['’]t|couldn['’]t|wouldn['’]t|shouldn['’]t")+join+words(adverb+'|not')+join+target(wrongBase)+boundary,
    m=>base[lower(m)],'A modal takes the base form, even with an intervening adverb or negation.',['subject pronoun','modal auxiliary','intervening adverb or negation','inflected verb']),
  rule('context-perfect-choose','verb-form',head+words(pronoun)+join+words('have|has|had')+join+target('choose')+join+'(?:the|a|an|our|your|their|my|his|her)'+join+words('option|plan|method|supplier|product|item|date|location')+boundary,
    fixed('chosen'),'Use the past participle “chosen” after have, has or had.',['perfect auxiliary','base form','specific object noun']),
  rule('context-principal-loan','word-choice',start+target('principle')+join+phrase('amount of the loan')+boundary,fixed('principal'),
    'For the original amount of a loan, the word is “principal”; a principle is a rule or belief.',['amount','loan']),
  rule('context-principal-balance','word-choice',start+'outstanding'+join+target('principle')+join+'balance'+boundary,fixed('principal'),
    'The remaining original loan balance is a principal balance.',['outstanding','balance']),
  rule('context-principle-least','word-choice',start+'the'+join+target('principal')+join+phrase('of least privilege')+boundary,fixed('principle'),
    'The standard expression is “principle of least privilege”.',['least privilege','fixed expression']),
  rule('context-breach-contract','word-choice',start+target('breech')+join+phrase('of contract')+boundary,fixed('breach'),
    'A violation of a contract is a breach of contract.',['of contract','fixed expression']),
  rule('context-discrete-maths','word-choice',start+target('discreet')+join+words('mathematics|probability'+join+'distribution')+boundary,fixed('discrete'),
    'In mathematics, separate or countable values are discrete; discreet means tactful.',['mathematical term','distinct meanings']),
  rule('context-overdue-payment','word-choice',start+'the'+join+words('payment|invoice|rent|balance')+join+'(?:is|was)'+join+target('overdo')+boundary,fixed('overdue'),
    'A payment or invoice past its due date is overdue.',['payment-related noun','linking verb']),
  rule('context-advice-noun','word-choice',start+words('received|appreciate|appreciated|value|valued')+join+'(?:your|their|his|her|some)'+join+'(?:helpful'+join+'|useful'+join+')?'+target('advise')+boundary,fixed('advice'),
    'For guidance as a noun use “advice”; “advise” is the verb.',['verb of receiving or valuing','possessive or quantity word']),
  rule('context-bear-mind','phrase',start+target('bare')+join+phrase('in mind that')+boundary,fixed('bear'),
    'The expression meaning “remember” is “bear in mind”.',['in mind that','fixed expression']),
  rule('context-bear-with','phrase',start+'please'+join+target('bare')+join+phrase('with me while')+boundary,fixed('bear'),
    'Use “bear with me” when asking for patience.',['please','with me while']),
  // Real-word typos: require grammatical role and neighbouring evidence. These are
  // review-only because the writer may have intended a form, weather report or massage.
  rule('context-mobile-from-origin','word-choice',start+words('came|returned|arrived|heard|replied')+join+target('form')+join+words('the|my|your|our|their|his|her')+join+words('office|shop|customer|client|supplier|station|school|garage|manager|team|house|site')+boundary,
    fixed('from'),'Use “from” to identify an origin or source.',['movement or communication verb','source noun phrase']),
  rule('context-mobile-from-sender','word-choice',start+words('received|got|obtained|collected')+join+words('the|a|an|my|our')+join+words('invoice|message|letter|email|report|document|payment|quote|estimate|receipt|parcel')+join+target('form')+join+words('you|him|her|them|us')+join+words('yesterday|today|earlier|recently')+boundary,
    fixed('from'),'Use “from” to identify who sent or provided something.',['received object','source pronoun','time cue']),
  rule('context-mobile-form-object','word-choice',start+words('complete|completed|submitted|submit|fill|filled|sign|signed|return|returned')+join+'(?:out'+join+')?'+words('the|this|that|your|our')+join+target('from')+boundary+'(?=[ \t]*(?:[.!?,;:]|$)|'+join+words('before|yesterday|today|tomorrow|now|online')+boundary+')',
    fixed('form'),'Use the noun “form” for a document to complete, sign or return.',['document action','determiner','end or time cue']),
  rule('context-mobile-whether-clause','word-choice',start+words('check|confirm|establish|verify|determine|clarify')+join+target('weather')+join+words(pronoun)+join+words('can|could|will|would|should|must|may|might|is|are|was|were|has|have|had|do|does|did')+boundary,
    fixed('whether'),'Use “whether” to introduce an indirect yes-or-no question.',['question or verification verb','pronoun and finite auxiliary']),
  rule('context-mobile-message-communication','word-choice',start+words('forwarded|forward|replied'+join+'to|reply'+join+'to|deleted|delete')+join+words('the|a|this|that|your|my|his|her|their')+join+target('massage')+boundary+'(?=[ \t]*(?:[.!?,;:]|$)|'+join+words('to|from|yesterday|today|earlier|now')+boundary+')',
    fixed('message'),'A piece of correspondence is a “message”.',['communication action','object noun and boundary']),
  rule('context-between-pronoun','phrase',start+phrase('between you and')+join+target('I')+boundary+'(?=[ \t]*(?:[.!?,;:]|$))',fixed('me'),
    'After the preposition “between”, use the object form “me”.',['between','coordinated object pronouns']),
];

/** New review-only findings; never applies edits, treats a phrase as a spelling
 * approval, or crosses a sentence, line break, or masked literal. */
export function contextualGrammarFindings(text:string, options:{language?:string;limit?:number} = {}):ContextFinding[] {
  const limit=options.limit??200;
  if (!Number.isInteger(limit)||limit<1||limit>200) throw new Error('Context finding limit must be 1–200');
  if (!/^en(?:-|$)/i.test(options.language??'en-GB')) return [];
  const masked=maskNonProse(text);
  const out:ContextFinding[]=[];
  for (const [start,end] of sentences(masked)) {
    const sentence=masked.slice(start,end);
    const local:ContextFinding[]=[];
    for (const r of rules) {
      for (const m of sentence.matchAll(r.pattern)) {
        const indices=m.indices?.groups?.target;
        if (!indices||m.index===undefined) continue;
        const contextOffset=start+m.index, contextLength=m[0].length;
        if (!isProseRange(text,masked,contextOffset,contextLength)) continue;
        const offset=start+indices[0],length=indices[1]-indices[0];
        const original=text.slice(offset,offset+length);
        // Avoid recasing titles and identifiers. Sentence-initial and ordinary
        // lowercase/uppercase words are supported; mixed-case targets abstain.
        if (!/^(?:[a-z]+|[A-Z][a-z]*|[A-Z]+)$/.test(original)) continue;
        const replacement=r.id==='context-between-pronoun' ? r.replacement(m) : caseLike(original,r.replacement(m));
        if (replacement===original||local.some(f=>offset<f.offset+f.length&&f.offset<offset+length)) continue;
        local.push({rule:r.id,kind:'grammar',category:r.category,offset,length,original,suggestions:[replacement],message:r.explanation,
          contextOffset,contextLength,evidence:[...r.cues],reviewOnly:true});
      }
    }
    local.sort((a,b)=>a.offset-b.offset||a.length-b.length);
    out.push(...local.slice(0,limit-out.length));
    if(out.length>=limit) break;
  }
  return out;
}
