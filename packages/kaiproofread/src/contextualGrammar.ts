/**
 * KaiProofread 2.0: conservative contextual English checks. These are explicit,
 * bounded linguistic patterns, not a statistical parser or neural model.
 * Evidence is review-only and contains UTF-16 ranges in the original text.
 */
import type { GrammarFinding } from './grammar.js';
import { sentences, COMMON_VERBS, PARTICIPLE } from './sentence.js';
import { isProseRange, maskNonProse } from './spelling.js';
import { englishVariantFor } from './englishVariants.js';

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
  replacement: (m: RegExpMatchArray, language: string) => string;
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
// The preposition in these constructions requires a gerund when followed by
// a verb, not when followed by a noun (e.g. "look forward to work tomorrow").
// A following direct object or distinctive verbal complement is required.
// Explicit forms avoid guessing the spelling of irregular -ing forms.
const gerunds:Readonly<Record<string,string>> = {
  hear:'hearing', meet:'meeting', see:'seeing', receive:'receiving', discuss:'discussing',
  send:'sending', explain:'explaining', confirm:'confirming', cancel:'cancelling',
  forget:'forgetting', provide:'providing', speak:'speaking', take:'taking',
  attend:'attending', complete:'completing', read:'reading', build:'building',
  check:'checking', finish:'finishing', resolve:'resolving', visit:'visiting',
  review:'reviewing', return:'returning', submit:'submitting', prepare:'preparing',
  arrange:'arranging', deliver:'delivering', install:'installing', replace:'replacing',
  repair:'repairing', sign:'signing', share:'sharing', contact:'contacting',
  reply:'replying', respond:'responding', listen:'listening',
};
const gerundForm:Rule['replacement']=(m,language)=>lower(m)==='cancel'&&englishVariantFor(language)==='en-US'?'canceling':gerunds[lower(m)];
const gerundPrefix=words("look|looks|looked|looking")+join+phrase('forward to')+'|'+phrase('thank you for')+'|'+phrase('thanks for')+'|'+words('apologise|apologize|apologises|apologizes|apologised|apologized|apologising|apologizing|apology|apologies')+join+'for';
const gerundObject=Object.keys(gerunds).filter(w=>!['reply','respond','listen','speak'].includes(w)).join('|');
const objectCue='(?:the|a|an|this|that|these|those|my|your|his|her|our|their|me|him|us|them|you|it)';
const infinitiveForms:Readonly<Record<string,string>> = {
  ...base, confirms:'confirm', completes:'complete', delivers:'deliver', provides:'provide',
  reviews:'review', installs:'install', repairs:'repair', replaces:'replace', submits:'submit',
  measures:'measure', books:'book', calls:'call', pays:'pay', receives:'receive', responds:'respond',
};
// "saw" and "fell" are also real base verbs (saw timber, fell trees).
const wrongInfinitive=Object.keys(infinitiveForms).filter(w=>w!=='saw'&&w!=='fell').join('|');
const modalAux="can|could|will|would|should|must|might|may|can['’]t|won['’]t|couldn['’]t|wouldn['’]t|shouldn['’]t|mustn['’]t|mightn['’]t";
const durationQuantity='a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|several|many|a'+join+'few|[0-9]{1,3}';
const durationUnit='seconds?|minutes?|hours?|days?|weeks?|months?|years?';
const professionalRules:readonly Rule[]=[
  rule('context-gerund-object','verb-form',start+words(gerundPrefix)+join+target(gerundObject)+join+objectCue+boundary,
    gerundForm,'After this preposition, use the -ing form when the next word is a verb with an object.',['prepositional expression','base-form verb','direct object']),
  rule('context-gerund-complement','verb-form',start+words(gerundPrefix)+join+target('hear|speak|reply|respond|listen')+join+words('from|to|with|about')+join+objectCue+boundary,
    gerundForm,'After this preposition, use the -ing form of the verb.',['prepositional expression','base-form verb','verbal complement']),
  rule('context-modal-perfect','verb-form',start+words(modalAux)+join+'(?:not'+join+')?have'+join+'(?:'+words(adverb)+join+')?'+target(past)+boundary,
    m=>participle[lower(m)],'A modal followed by have requires the past participle.',['modal auxiliary','perfect have','irregular past form']),
  rule('context-able-infinitive','verb-form',start+'(?:able|unable)'+join+'to'+join+'(?:'+words(adverb)+join+')?'+target(wrongInfinitive)+boundary,
    m=>infinitiveForms[lower(m)],'After able or unable to, use the base form of the verb.',['ability construction','infinitive marker','inflected verb']),
  rule('context-whether-clause','word-choice',start+words('know|knows|knew|check|checks|checked|confirm|confirms|confirmed|ask|asks|asked|decide|decides|decided|determine|determined|wonder|wondered|clarify|clarified|see|find'+join+'out')+join+target('weather')+join+'(?:or'+join+'not'+join+')?'+words(pronoun)+join+words('can|could|will|would|should|must|might|may|is|are|was|were|am|has|have|had|do|does|did')+boundary,
    fixed('whether'),'Use “whether” to introduce an indirect question or alternative; “weather” describes atmospheric conditions.',['question or decision verb','subject pronoun','finite auxiliary']),
  rule('context-lose-access','word-choice',start+words(modalAux+"|don['’]t|doesn['’]t|didn['’]t|want"+join+"to|need"+join+"to|going"+join+"to")+join+'(?:not'+join+')?'+target('loose')+join+phrase('access to')+boundary,
    fixed('lose'),'Use “lose access” when access may be lost; “loose” means not tight.',['verbal construction','access to']),
  rule('context-accept-apology','word-choice',start+words('please|kindly')+join+target('except')+join+words('my|our|their|his|her|the')+join+words('sincere|deepest|heartfelt|humble|profuse')+join+'apolog(?:y|ies)'+boundary,
    fixed('accept'),'Use “accept” when asking someone to receive an apology.',['polite request','apology']),
  rule('context-duration-for','phrase',start+words('have|has')+join+'been'+join+'(?:[a-z]+'+join+'){1,5}'+target('since')+join+words(durationQuantity)+join+words(durationUnit)+boundary+'(?:'+join+'now)?(?=[ \\t]*(?:[.!?]+|$))',
    fixed('for'),'Use “for” with a length of time; “since” introduces a starting point.',['present perfect construction','explicit duration','end of sentence']),
];
// A source complement must finish a clause or be followed by a bounded
// time expression. Do not turn a document noun followed by a relative
// clause ("the invoice form the supplier sent") into a preposition.
const clauseEnd='(?=[ \t]*(?:[.!?;]|$)|'+join+words('today|yesterday|tomorrow|this'+join+words('morning|afternoon|evening|week|month')+'|last'+join+words('week|month|year'))+'[ \t]*(?:[.!?;]|$))';
// Contextual misspellings where both spellings exist in the dictionary. These
// tight grammatical/semantic frames require evidence beyond edit distance.
const contextualSpellingRules: readonly Rule[] = [
  rule('context-spell-from-source','word-choice',start+words('received|collected|obtained|retrieved|downloaded')+join+words('the|our|your|their')+join+words('materials|keys|parts|documents|files|payment|invoice|report|equipment|goods|details|supplies|order|receipt|confirmation')+join+target('form')+join+words('the|our|your|their')+join+words('supplier|office|client|customer|warehouse|manufacturer|contractor|accountant|bank|shop|store|department')+boundary+clauseEnd,
    fixed('from'),'Use “from” to identify the source. “Form” is a document or a shape.',['verb of acquisition','object','source noun']),
  rule('context-spell-form-document','word-choice',start+words('submit|sign|complete|fill'+join+'in|upload')+join+words('the|this|your')+join+target('from')+join+words('by|before|online|and'+join+'return|and'+join+'send|and'+join+'upload')+boundary,
    fixed('form'),'Use “form” for a document that is signed or submitted.',['document action','determiner','submission cue']),
  rule('context-spell-quite-degree','word-choice',start+words('am|is|are|was|were|feel|felt')+join+target('quiet')+join+words('sure|certain|confident|ready|clear')+boundary,
    fixed('quite'),'Use “quite” to modify a degree of certainty or readiness; “quiet” means not noisy.',['linking verb','degree adjective']),
  rule('context-spell-quiet-place','word-choice',start+words('a|the')+join+target('quite')+join+words('room|area|place|office|space|location')+boundary,
    fixed('quiet'),'Use “quiet” for a place without much noise.',['determiner','place noun']),
  rule('context-spell-loose-fitting','word-choice',start+words('a|the')+join+target('lose')+join+words('connection|screw|wire|fitting|hinge|bolt|terminal|handle|clamp|nut|fastener')+boundary,
    fixed('loose'),'Use “loose” to describe something not firmly attached.',['determiner','physical fitting']),
  rule('context-spell-waste-collection','word-choice',start+words('household|building|construction|commercial|general|garden|food')+join+target('waist')+join+words('collection|disposal|recycling|removal')+boundary,
    fixed('waste'),'Use “waste” for discarded material; “waist” refers to the body.',['type of discarded material','disposal action']),
  rule('context-spell-waist-measurement','word-choice',start+words('measure|record|check')+join+words('the|my|your|his|her|their')+join+target('waste')+join+'circumference'+boundary,
    fixed('waist'),'A measurement around the middle of the body is a waist circumference.',['measurement verb','circumference']),
  rule('context-spell-stationery-supplies','word-choice',start+'office'+join+target('stationary')+join+'supplies'+boundary,
    fixed('stationery'),'Writing and office supplies are “stationery”; “stationary” means not moving.',['office','supplies']),
  rule('context-spell-stationary-state','word-choice',start+words('vehicle|car|van|truck|machine|equipment|motor|wheel')+join+words('remained|remains|remain|stayed|stays|stay')+join+target('stationery')+boundary,
    fixed('stationary'),'Something that does not move is “stationary”.',['physical object','state verb']),
  rule('context-spell-brake-part','word-choice',start+words('the|a|its|their|your')+join+target('break')+join+words('pads|pedal|caliper|calliper|fluid|discs|rotors')+boundary,
    fixed('brake'),'Use “brake” for the part of a vehicle that slows or stops it.',['determiner','braking component']),
  rule('context-spell-break-rest','word-choice',start+words('a|the|our|your')+join+words('lunch|coffee|tea|rest')+join+target('brake')+boundary,
    fixed('break'),'Use “break” for a pause or rest.',['determiner','rest activity']),
  // Financial "paid" is distinct from the nautical verb "pay out".
  rule('context-spell-paid-finance','word-choice',start+words('invoice|invoices|bill|bills|fee|fees|deposit|deposits|balance|balances|rent|wages|salary|salaries|payment|payments')+join+words('was|were|is|are|has'+join+'been|have'+join+'been|had'+join+'been')+join+target('payed')+boundary+'(?='+join+words('yesterday|today|already|on'+join+'[a-z]+|in'+join+'full|by'+join+'[a-z]+')+boundary+'|[ \t]*(?:[.!?]+|$))',
    fixed('paid'),'Use “paid” for money and financial obligations; “payed out” also has a nautical meaning.',['financial noun','passive auxiliary','payment time or completion']),
  rule('context-spell-proceed-work','word-choice',start+words('please|kindly|can|could|will|would|should|must|may')+join+target('precede')+join+'with'+join+words('the|our|your|their|this')+join+words('work|installation|delivery|repair|payment|replacement|project|application|booking|order|inspection')+boundary,
    fixed('proceed'),'Use “proceed with” to mean continue or go ahead; “precede” means come before.',['request or modal','with','planned activity']),
  rule('context-spell-compliant-standard','word-choice',start+words('is|are|was|were|remains|remain|remained')+join+target('complaint')+join+'with'+join+'(?:the'+join+')?'+words('regulations|requirements|standard|standards|legislation|rules|specifications')+boundary,
    fixed('compliant'),'Use “compliant with” when something meets requirements.',['state verb','with','regulatory requirement']),
  rule('context-spell-complaint-report','word-choice',start+words('lodged|filed|submitted|received|raised|made')+join+'a'+join+target('compliant')+join+'about'+boundary,
    fixed('complaint'),'A report of dissatisfaction is a complaint.',['reporting verb','indefinite article','about']),
  rule('context-spell-authorised-personnel','word-choice',start+words('authorised|authorized|qualified|trained')+join+target('personal')+join+'only'+boundary,
    fixed('personnel'),'Use “personnel” for a group of authorised or qualified people.',['qualification','only']),
  rule('context-spell-personal-equipment','word-choice',start+target('personnel')+join+phrase('protective equipment')+boundary,
    fixed('personal'),'The established term is personal protective equipment.',['protective equipment','fixed term']),
  rule('context-spell-key-role','word-choice',start+words('plays|play|played|playing|has|have|had')+join+'a'+join+words('key|major|central|significant|leading|crucial|vital')+join+target('roll')+join+'in'+boundary,
    fixed('role'),'Use “role” for a function or contribution, not a physical roll.',['function verb','role descriptor','in']),
  rule('context-spell-material-roll','word-choice',start+'a'+join+target('role')+join+'of'+join+words('wallpaper|vinyl|carpet|cable|wire|tape|fabric|felt|paper')+boundary,
    fixed('roll'),'A length of material wound around a centre is a roll.',['indefinite article','of','rollable material']),
  rule('context-spell-access-portal','word-choice',start+words('gained|gain|gains|obtained|obtain|obtains|provides|provide|provided|grants|grant|granted|allows|allow|allowed')+join+target('excess')+join+'to'+join+words('the|a|an|our|your|their')+join+'(?:'+words('training|online|customer|internal|secure')+join+')?'+words('portal|system|account|database|network|dashboard|website|file|files|records')+boundary,
    fixed('access'),'Use “access to” for permission or the ability to enter a system.',['permission verb','to','digital resource']),
  rule('context-spell-sight-eye','word-choice',start+'loss'+join+'of'+join+target('site')+join+'in'+join+words('one|both|the'+join+words('left|right'))+join+'eyes?'+boundary,
    fixed('sight'),'Loss of vision is loss of sight.',['loss of','eye']),
  rule('context-spell-site-work','word-choice',start+words('surveyor|contractor|engineer|inspector|builder|owner|architect|planner|manager')+join+words('completed|complete|arranged|arrange|conducted|conduct|scheduled|schedule|booked|book')+join+words('the|a|an|our|your')+join+target('sight')+join+words('inspection|visit|survey')+boundary,
    fixed('site'),'For a visit or inspection of a location, use “site”.',['work action','inspection or visit']),
  rule('context-spell-team-morale','word-choice',start+words('team|staff|employee|workforce')+join+target('moral')+join+words('is|was|has|affects|improves|declines|remains')+boundary,
    fixed('morale'),'Use “morale” for the confidence and spirit of a group.',['group of people','state or effect']),

];

// Construct apostrophe repairs from grammatical slot families. Never assume a
// valid word such as "cant", "wont", "ill", "well", "were" or "shed" is
// wrong in isolation: require a subject and a compatible following predicate.
const negativeBase:Readonly<Record<string,string>> = {
  cant:"can't",wont:"won't",couldnt:"couldn't",wouldnt:"wouldn't",shouldnt:"shouldn't",
  mustnt:"mustn't",mightnt:"mightn't",shant:"shan't",dont:"don't",doesnt:"doesn't",didnt:"didn't",
};
const negativePerfect:Readonly<Record<string,string>>={havent:"haven't",hasnt:"hasn't",hadnt:"hadn't"};
const negativeBe:Readonly<Record<string,string>>={isnt:"isn't",arent:"aren't",wasnt:"wasn't",werent:"weren't"};
const subjectBe:Readonly<Record<string,string>>={im:"I'm",youre:"you're",theyre:"they're",hes:"he's",shes:"she's",thats:"that's",whats:"what's",heres:"here's",theres:"there's"};
const subjectPerfect:Readonly<Record<string,string>>={ive:"I've",youve:"you've",weve:"we've",theyve:"they've"};
const subjectModal:Readonly<Record<string,string>>={youll:"you'll",theyll:"they'll",youd:"you'd",theyd:"they'd"};
const keys=(m:Readonly<Record<string,string>>)=>Object.keys(m).join('|');
const restore=(m:Readonly<Record<string,string>>):Rule['replacement']=>(match)=>m[lower(match)];
const contractionVerb=words([...new Set([...COMMON_VERBS,...Object.keys(gerunds),'be','have','do','go','pay','attend','accept','install','repair','replace','submit','arrange','deliver','require','prefer'])].join('|'));
const optionalAdverb='(?:'+words(adverb+'|just|still|even|quite|yet')+join+')?';
const contractedParticiple=words([...PARTICIPLE.keys(),...Object.values(participle),'finished','completed','received','arranged','delivered','installed','repaired','replaced','confirmed','checked','submitted','reviewed','started','approved','attached','booked','called','worked','sent','paid'].join('|'));
const beComplement=words('[a-z]{3,}ing|ready|available|sorry|sure|able|unable|happy|busy|fine|clear|correct|wrong|here|there|late|early|safe|possible|necessary|a|an|the|this|that|my|our|your|their|his|her');
const contractionRules:readonly Rule[]=[
  rule('context-contraction-negative-verb','word-choice',start+words(pronoun)+join+target(keys(negativeBase))+join+optionalAdverb+contractionVerb+boundary,
    restore(negativeBase),'This looks like a negative auxiliary missing an apostrophe.',['subject pronoun','negative auxiliary','base-form predicate']),
  rule('context-contraction-negative-perfect','word-choice',start+words(pronoun)+join+target(keys(negativePerfect))+join+optionalAdverb+contractedParticiple+boundary,
    restore(negativePerfect),'Use an apostrophe in this negative perfect contraction.',['subject pronoun','negative perfect auxiliary','participle']),
  rule('context-contraction-negative-be','word-choice',start+words(pronoun)+join+target(keys(negativeBe))+join+optionalAdverb+beComplement+boundary,
    restore(negativeBe),'Use an apostrophe in this negative form of be.',['subject pronoun','negative be auxiliary','complement']),
  rule('context-contraction-subject-be','word-choice',start+target(keys(subjectBe))+join+optionalAdverb+beComplement+boundary,
    restore(subjectBe),'This subject and form of be appear to be joined without an apostrophe.',['contracted subject','be complement']),
  rule('context-contraction-subject-perfect','word-choice',start+target(keys(subjectPerfect))+join+optionalAdverb+contractedParticiple+boundary,
    restore(subjectPerfect),'Use an apostrophe between the subject and have.',['contracted subject','participle']),
  rule('context-contraction-subject-modal','word-choice',start+target(keys(subjectModal))+join+optionalAdverb+contractionVerb+boundary,
    restore(subjectModal),'Use an apostrophe between the subject and modal auxiliary.',['contracted subject','base-form predicate']),
  // "Ill" and "Id" are ambiguous real words/labels. Only a sentence-initial
  // clause with a distinctive predicate is eligible, and never ALL CAPS.
  rule('context-contraction-i-will','word-choice',head+target('ill')+join+words('be|have|send|check|call|need|arrive|come|go|return')+boundary,
    fixed("I'll"),'This sentence may start with “I’ll”, meaning I will.',['sentence beginning','modal-compatible predicate']),
  rule('context-contraction-i-would','word-choice',head+target('id')+join+words('like|love|prefer|rather')+join+words('to|not|have|be')+boundary,
    fixed("I'd"),'This sentence may start with “I’d”, meaning I would.',['sentence beginning','conditional preference','verb complement']),
];
const contractionTrigger=new RegExp('\\b(?:'+[...Object.keys(negativeBase),...Object.keys(negativePerfect),...Object.keys(negativeBe),...Object.keys(subjectBe),...Object.keys(subjectPerfect),...Object.keys(subjectModal),'ill','id'].join('|')+')\\b','i');

// Clause repair with explicit grammatical slots. This is not a general sentence
// rewrite: return an exact replacement for one word only, and never auto-apply.
// Pronoun + missing auxiliary must begin a clause and have a distinctive
// complement. Do not turn an object/gerund construction into a finite clause.
const subjectCapture='(?<subject>'+pronoun+')';
const presentBe=(m:RegExpMatchArray)=>({i:'am',he:'is',she:'is',it:'is',we:'are',you:'are',they:'are'} as Record<string,string>)[m.groups!.subject.toLowerCase()];
const addBe:Rule['replacement']=m=>presentBe(m)+' '+lower(m);
const baseObject=words([...new Set([...Object.keys(gerunds),'open','close','start','begin','access','attend','meet','work','send','stop','finish','visit','check','pay','inspect','test','discuss','call','ask','explain','complete','continue','find','store'])].join('|'));
// Function words need grammatical evidence, not just a near spelling.
// Reusable classes of determiners, document objects, sources, and verbal
// complements cover different nouns and verbs without a one-phrase table.
const slotDeterminer=words('the|a|an|this|that|these|those|my|your|his|her|our|their|some|any');
const slotNoun=words('materials|keys|parts|documents?|files?|payments?|invoices?|reports?|equipment|goods|details|supplies|orders?|receipts?|confirmations?|quotes?|quotations?|emails?|messages?|certificates?|letters?|estimates?|measurements?|changes?|installations?|repairs?|doors?|proposals?|applications?|contracts?|appointments?|work|forms?|tests?|results?|plans?|products?|instructions?|information|records?');
const slotObject=words('me|you|him|her|it|us|them|'+slotDeterminer+join+'(?:new|updated|signed|completed|final|original)'+join+slotNoun+'|'+slotDeterminer+join+slotNoun);
const slotSource=words('me|you|him|her|us|them|home|'+slotDeterminer+join+words('supplier|office|client|customer|warehouse|manufacturer|contractor|accountant|bank|shop|store|department|manager|team|site|factory|workshop'));
const slotVerb=words(Object.keys(gerunds).concat(['lift','drive','accept','attach','open','close','start','begin','access','pay','test','measure','book','call','ask','read','write','install','make','check','finish','keep','wait','go','continue','use','visit']).join('|'));
const infinitiveComplement=words(slotVerb+join+objectCue+'|'+words('hear|speak|reply|respond|listen|travel|return|go')+join+words('from|to|with|about')+join+objectCue);
const wordSlotRules:readonly Rule[]=[
  rule('context-spell-from-motion','word-choice',start+words(pronoun)+join+words('came|come|comes|arrived|arrive|arrives|returned|return|returns|travelled|traveled|heard|hear|hears')+join+target('form')+join+slotSource+boundary+clauseEnd,
    fixed('from'),'Use “from” to identify where someone came, returned or heard something from.',['subject','movement or hearing verb','source complement']),
  rule('context-spell-from-acquisition','word-choice',start+words(pronoun)+join+words('got|gets|get|received|receives|receive|collected|collects|collect|obtained|obtains|obtain|retrieved|downloaded|requested|bought|buy|buys|borrowed')+join+slotObject+join+target('form')+join+slotSource+boundary+clauseEnd,
    fixed('from'),'Use “from” to identify the origin of the received item.',['subject and acquisition verb','object','source complement']),
  rule('context-spell-to-infinitive','word-choice',start+words(pronoun)+join+words('need|needs|needed|want|wants|wanted|hope|hopes|hoped|intend|intends|intended|forgot|forget|forgets|decide|decides|decided|expect|expects|expected|agree|agrees|agreed|plan|plans|planned|try|tries|tried|would'+join+'like')+join+target('too')+join+infinitiveComplement+boundary,
    fixed('to'),'Use “to” before the base form of a verb in an infinitive. “Too” expresses addition or degree.',['subject and infinitive-taking verb','base verb','object or verbal complement']),
  // Exclude adjective/base-verb homographs such as fast, light and slow:
  // “The plan was to fast to prepare” is a valid be-to construction.
  rule('context-spell-too-degree','word-choice',start+words('am|is|are|was|were|feel|feels|felt|be|been')+join+target('to')+join+words('heavy|tired|busy|difficult|easy|expensive|cheap|hot|cold|high|late|early|large|small|tall|weak|strong')+join+'to'+join+slotVerb+boundary,
    fixed('too'),'Use “too” for excessive degree in a “too … to …” construction.',['linking verb','degree adjective','infinitive complement']),
  rule('context-spell-to-recipient','word-choice',start+words('send|sent|sends|deliver|delivered|delivers|forward|forwarded|forwards|give|gave|gives|return|returned|returns|email|emailed|emails|pass|passed|passes|bring|brought|brings|hand|handed|hands')+join+slotObject+join+target('too')+join+slotSource+boundary+clauseEnd,
    fixed('to'),'Use “to” to indicate the recipient or destination.',['transfer verb','direct object','recipient complement']),
  rule('context-spell-there-existential','word-choice',head+target('their')+join+words('will|would|may|might|can|could|should|must')+join+'be'+join+words('a|an|no|some|many|several|two|three|four|five')+join+'[a-z]{3,}'+boundary,
    fixed('there'),'Use “there” to introduce an existential clause, not the possessive determiner “their”.',['clause beginning','modal plus be','quantified noun phrase']),
  rule('context-spell-their-possessive','word-choice',start+words('need|needs|needed|received|receives|receive|check|checked|review|reviewed|await|awaiting|request|requested|send|sent|contact|contacted|spoke'+join+'to|speak'+join+'to|ask'+join+'for|asked'+join+'for')+join+target('there')+join+words('approval|advice|quotations?|estimates?|payments?|documents?|details|responses?|replies|feedback|permissions?|appointments?|managers?|accountants?|suppliers?|contractors?|certificates?|invoices?|reports?|files?|proposals?|instructions?|records?|applications?|signatures?|support|assistance')+boundary,
    fixed('their'),'Use “their” as a possessive determiner before a noun. “There” refers to a place or introduces a clause.',['verb or preposition','possessive determiner slot','object noun']),
  rule('context-spell-then-sequence','word-choice',start+words('check|finish|review|make|close|complete|inspect|test|prepare|attach|open|sign|submit|send|approve|update|confirm')+join+slotObject+join+'and'+join+target('them|than')+join+words(pronoun)+join+words('can|could|will|would|should|must|may|might')+join+slotVerb+join+objectCue+boundary,
    fixed('then'),'Use “then” to connect two successive actions. “Them” is an object pronoun and “than” introduces a comparison.',['first action and object','conjunction','second subject, modal, verb and object']),
];
const wordSlotTrigger=/\b(?:form|too|there|their|Their|them|than|to[ \t]+(?:heavy|tired|busy|difficult|easy|expensive|cheap|hot|cold|high|late|early|large|small|tall|weak|strong))\b/;
const reconstructionRules:readonly Rule[]=[
  rule('context-reconstruct-possessive-thanks','word-choice',start+phrase('thank you for')+join+target('you')+join+words('patience|help|assistance|support|cooperation|time|feedback|payment|consideration')+boundary,
    fixed('your'),'A possessive determiner belongs before the thing you are thanking someone for.',['expression of thanks','object noun']),
  rule('context-reconstruct-possessive-appreciate','word-choice',head+words(pronoun)+join+words('appreciate|appreciated|value|valued')+join+target('you')+join+words('assistance|cooperation|patience|support|feedback|consideration')+boundary,
    fixed('your'),'Use “your” before a noun meaning something belonging to the recipient.',['clause subject','verb of appreciation','noun']),
  rule('context-reconstruct-possessive-request','word-choice',head+words('please|kindly')+join+words('provide|submit|attach|upload')+join+target('you')+join+words('details|documents|cv|passport|identification|certificate|certificates|application|references|credentials')+boundary,
    fixed('your'),'This request appears to refer to the recipient’s document or details.',['polite imperative','document verb','document noun']),
  rule('context-reconstruct-where-modal','word-choice',head+target('were')+join+'(?<cue>can|could|should|will|would|may|might|must)'+join+words(pronoun)+join+words(contractionVerb+'|'+baseObject)+boundary+'[^!?\\n]*\\?',
    fixed('where'),'Use “where” when asking about a place; “were” is a past form of be.',['question beginning','modal','subject and verb']),
  rule('context-reconstruct-were-question','word-choice',head+target('where')+join+'(?<cue>you|we|they)'+join+words('able|unable|ready')+join+'to'+join+baseObject+boundary+'[^!?\\n]*\\?',
    fixed('were'),'Did you mean to ask a yes/no question with “were”? Review if a location question was intended.',['question beginning','plural subject','adjective with infinitive']),
  rule('context-reconstruct-progressive-be','verb-form',head+subjectCapture+join+target('waiting')+join+'for'+join+objectCue+boundary,
    addBe,'A progressive clause with this subject needs a form of be.',['sentence subject','waiting for','object']),
  rule('context-reconstruct-progressive-on','verb-form',head+subjectCapture+join+target('working')+join+'on'+join+objectCue+boundary,
    addBe,'A progressive clause with this subject needs a form of be.',['sentence subject','working on','object']),
  rule('context-reconstruct-progressive-forward','verb-form',head+subjectCapture+join+target('looking')+join+phrase('forward to')+join+words('[a-z]{3,}ing|my|your|our|their|the|a|an')+boundary,
    addBe,'A progressive clause with this subject needs a form of be.',['sentence subject','looking forward to','complement']),
  rule('context-reconstruct-progressive-plan','verb-form',head+subjectCapture+join+target('planning|preparing')+join+'to'+join+baseObject+boundary,
    addBe,'A progressive clause with this subject needs a form of be.',['sentence subject','planning or preparing','infinitive']),
  rule('context-reconstruct-adjective-in','verb-form',head+subjectCapture+join+target('interested')+join+'in'+join+objectCue+boundary,
    addBe,'A subject followed by this adjective needs a linking verb.',['sentence subject','interested in','object']),
  rule('context-reconstruct-adjective-to','verb-form',head+subjectCapture+join+target('unable|ready')+join+'to'+join+baseObject+boundary,
    addBe,'A subject followed by this adjective needs a linking verb.',['sentence subject','adjective','infinitive']),
  rule('context-reconstruct-infinitive-like','phrase',start+phrase('would like')+join+target(baseObject)+join+objectCue+boundary,
    m=>'to '+lower(m),'Use “to” before the verb in this construction.',['would like','base-form verb','direct object']),
  rule('context-reconstruct-infinitive-able','phrase',start+words('am|is|are|was|were|be')+join+words('able|unable')+join+target(baseObject)+join+words(objectCue+'|on|at|by|before|after')+boundary,
    m=>'to '+lower(m),'Use “to” between able or unable and a base-form verb.',['linking verb','ability adjective','base-form verb with object']),
  rule('context-reconstruct-forward-to','phrase',start+words('look|looks|looked|looking')+join+'forward'+join+target('hearing|meeting|receiving|discussing|seeing|reviewing')+join+words('from|you|the|your|our|their|this|that')+boundary,
    m=>'to '+lower(m),'Use the preposition “to” in “look forward to”.',['fixed expression','gerund','verbal complement']),
  rule('context-reconstruct-bear-in-mind','phrase',start+words('please|kindly|must|should|could')+join+target('bare')+join+phrase('in mind')+join+words('that|the|this|these|those|our|your|their')+boundary,
    fixed('bear'),'The conventional expression is “bear in mind”.',['request or modal','in mind','complement']),
  rule('context-reconstruct-bear-with','phrase',start+words('please|kindly|could'+join+'you|would'+join+'you')+join+target('bare')+join+'with'+join+words('me|us')+join+words('while|for')+boundary,
    fixed('bear'),'Use “bear with me/us” when requesting patience.',['polite request','with a person','duration or circumstance']),
];
const reconstructTrigger=/\b(?:you|were|where|waiting|working|looking|planning|preparing|interested|unable|ready|like|able|forward|bare)\b/i;

// Bounded noun-phrase subjects and explicit complement frames. Review only:
// do not change a clinical term (e.g. content/consent) based on plausibility.
const professionalSubject=words('the|this|that|our|your|their|my|his|her|these|those')+join+
  '(?:'+words('care|support|project|service|office|site|customer|team|senior|junior|maintenance|clinical|shift|housing')+join+')?'+
  words('worker|workers|manager|managers|team|teams|resident|residents|customer|customers|technician|technicians|contractor|contractors|supplier|suppliers|staff|engineer|engineers|assistant|assistants|coordinator|coordinators|employee|employees|colleague|colleagues|supervisor|supervisors');
const extended230:readonly Rule[]=[
  rule('context-professional-perfect','verb-form',head+professionalSubject+join+words('has|have|had')+join+words(adverb)+join+target(past)+boundary,
    m=>participle[lower(m)],'Use the past participle after a perfect auxiliary.',['bounded occupational subject','perfect auxiliary','adverb','irregular past form']),
  rule('context-responsible-for','phrase',start+words('am|is|are|was|were|be|been|remains|remain|remained')+join+'responsible'+join+target('of')+join+words(objectCue+'|maintaining|managing|checking|recording|reviewing|providing|ensuring|organising|organizing|supervising|coordinating|completing')+boundary,
    fixed('for'),'Use “responsible for” before a duty or responsibility.',['linking verb','responsible','noun or gerund complement']),
  rule('context-comparison-than','word-choice',start+words('am|is|are|was|were|seems|seem|seemed|became|becomes')+join+'(?:'+words('much|far|slightly|considerably|significantly')+join+')?'+words(
    '(?:more|less)'+join+'(?:reliable|expensive|efficient|effective|accurate|suitable|convenient|comfortable|accessible|flexible|practical|complex|difficult|durable)|cheaper|larger|smaller|faster|slower|better|worse|easier|harder|longer|shorter')+join+target('then')+join+words('the|this|that|these|those|our|your|their|my|his|her')+join+words('old|new|original|previous|current|alternative|other|earlier|existing|proposed|former')+boundary,
    fixed('than'),'Use “than” when introducing the other item in a comparison.',['linking verb','comparative','explicit comparison item']),
  rule('context-copy-of-document','phrase',start+words('keep|received|receive|send|sent|request|requested|provide|provided|retain|retained|attach|attached|include|included')+join+'a'+join+'copy'+join+target('off')+join+words('the|this|your|our|their')+join+'(?:'+words('signed|completed|original|revised|updated|final')+join+')?'+words('document|invoice|report|agreement|contract|quotation|estimate|certificate|form|receipt')+boundary,
    fixed('of'),'Use “a copy of” to describe a duplicate of a document.',['document action','a copy','document noun']),
];
const extended230Trigger=/\b(?:has|have|had|responsible|then|copy)\b/i;
// New professional frames are suppressed in every sentence touching a quote,
// including multi-sentence or unfinished quotations. Straight apostrophes
// inside words do not open or close a quotation.
function quoteSpans230(text:string):Array<[number,number]> {
  const spans:Array<[number,number]>=[];
  let opened=-1, closing='';
  for(const m of text.matchAll(/["“”‘’']/g)){
    const at=m.index!, mark=m[0];
    const internal=/\p{L}/u.test(text[at-1]??'')&&/\p{L}/u.test(text[at+1]??'');
    if(opened>=0){
      if(mark===closing&&(!internal||mark==='"'||mark==='”')){
        spans.push([opened,at+1]);opened=-1;closing='';
      }
    }else if(mark==='"'||mark==='“'||mark==='‘'||(mark==="'"&&!internal&&(at===0||/[\s(]/.test(text[at-1])))){
      opened=at;closing=mark==='“'?'”':mark==='‘'?'’':mark;
    }
  }
  if(opened>=0)spans.push([opened,text.length]);
  return spans;
}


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
  rule('context-spell-advice-verb','word-choice',start+words('please|kindly|need'+join+'to|needs'+join+'to|needed'+join+'to|will|should|can|could|would|must')+join+target('advice')+join+words('the|a|an|our|your|them|him|her|me|us|you')+boundary,
    fixed('advise'),'Use “advise” as a verb when asking someone to provide guidance.',['verb position','direct object']),
  rule('context-spell-advise-request','word-choice',start+words('asked'+join+'for|request|requested|seek|sought')+join+words('your|their|his|her|some|professional|medical|legal|expert')+join+target('advise')+boundary,
    fixed('advice'),'Use “advice” as the noun for guidance.',['request or search for guidance','possessive or modifier']),
  rule('context-spell-side-affect','word-choice',start+'side'+join+target('affect')+join+words('was|is|has|occurred')+boundary,
    fixed('effect'),'The established expression for an unintended consequence is “side effect”.',['side','finite verb']),
  rule('context-advice-noun','word-choice',start+words('received|appreciate|appreciated|value|valued')+join+'(?:your|their|his|her|some)'+join+'(?:helpful'+join+'|useful'+join+')?'+target('advise')+boundary,fixed('advice'),
    'For guidance as a noun use “advice”; “advise” is the verb.',['verb of receiving or valuing','possessive or quantity word']),
  rule('context-bear-mind','phrase',start+target('bare')+join+phrase('in mind that')+boundary,fixed('bear'),
    'The expression meaning “remember” is “bear in mind”.',['in mind that','fixed expression']),
  rule('context-bear-with','phrase',start+'please'+join+target('bare')+join+phrase('with me while')+boundary,fixed('bear'),
    'Use “bear with me” when asking for patience.',['please','with me while']),
  rule('context-between-pronoun','phrase',start+phrase('between you and')+join+target('I')+boundary+'(?=[ \t]*(?:[.!?,;:]|$))',fixed('me'),
    'After the preposition “between”, use the object form “me”.',['between','coordinated object pronouns']),
  ...professionalRules,
];

/** New review-only findings; never applies edits, treats a phrase as a spelling
 * approval, or crosses a sentence, line break, or masked literal. */
export function contextualGrammarFindings(text:string, options:{language?:string;limit?:number} = {}):ContextFinding[] {
  const limit=options.limit??200;
  if (!Number.isInteger(limit)||limit<1||limit>200) throw new Error('Context finding limit must be 1–200');
  const language=options.language??'en-GB';
  if (!/^en(?:-|$)/i.test(language)) return [];
  const masked=maskNonProse(text);
  const out:ContextFinding[]=[];
  const quotes=quoteSpans230(masked);let quoteIndex=0;
  for (const [start,end] of sentences(masked)) {
    const sentence=masked.slice(start,end);
    const local:ContextFinding[]=[];
    const activeRules = /\b(?:form|from|quiet|quite|lose|waist|waste|stationary|stationery|break|brake|payed|precede|complaint|compliant|personal|personnel|roll|role|excess|site|sight|moral)\b/.test(sentence) ? [...rules, ...contextualSpellingRules] : rules;
    // The grammar-slot families are only considered for relevant tokens.
    const withSlots=wordSlotTrigger.test(sentence)?[...activeRules,...wordSlotRules]:activeRules;
    const withContractions=contractionTrigger.test(sentence)?[...withSlots,...contractionRules]:withSlots;
    const withReconstruction=reconstructTrigger.test(sentence)?[...withContractions,...reconstructionRules]:withContractions;
    // Do not rewrite literal quotations in these newly introduced frames.
    while(quoteIndex<quotes.length&&quotes[quoteIndex][1]<=start)quoteIndex++;
    const touchesQuote=quoteIndex<quotes.length&&quotes[quoteIndex][0]<end;
    const withExtended=extended230Trigger.test(sentence)&&!touchesQuote&&!/["“”‘’]/.test(sentence)&&!/(?:^|\s)'/.test(sentence)?[...withReconstruction,...extended230]:withReconstruction;
    for (const r of withExtended) {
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
        // New professional patterns only change ordinary lowercase verb/word targets.
        if ((professionalRules.includes(r) || contextualSpellingRules.includes(r) || wordSlotRules.includes(r) || extended230.includes(r)) && !/^[a-z]+$/.test(original) && !(r.id==='context-spell-there-existential' && original==='Their')) continue;
        if (contractionRules.includes(r) && !/^(?:[a-z]+|[A-Z][a-z]+)$/.test(original)) continue;
        if (reconstructionRules.includes(r) && (!/^(?:[a-z]+|[A-Z][a-z]+)$/.test(original) || (m.groups?.cue && m.groups.cue!==m.groups.cue.toLowerCase()))) continue;
        const replacement=r.id==='context-between-pronoun' ? r.replacement(m,language) : caseLike(original,r.replacement(m,language));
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
