/**
 * Vocabulary checks: misheard phrases ("for all intensive purposes"),
 * words confused only where the context makes the mistake clear ("to
 * loose the game", "less people"), and repeated words ("the the").
 * Each pattern is narrow on purpose, so correct writing is rarely flagged.
 */
import type { GrammarFinding } from './grammar.js';
import { maskNonProse, isProseRange } from './spelling.js';

function keepCase(original: string, replacement: string): string {
  if (original === original.toUpperCase() && /\p{Lu}/u.test(original)) return replacement.toUpperCase();
  if (/^\p{Lu}/u.test(original)) return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  return replacement;
}

/** Phrases that are almost always a mishearing of a fixed expression. */
const MISHEARD: Array<[string, string]> = [
  ['for all intensive purposes', 'for all intents and purposes'],
  ['free reign', 'free rein'],
  ['case and point', 'case in point'],
  ['baited breath', 'bated breath'],
  ['tow the line', 'toe the line'],
  ['wreck havoc', 'wreak havoc'],
  ['sneak peak', 'sneak peek'],
  ['peaked my interest', 'piqued my interest'],
  ['peaked my curiosity', 'piqued my curiosity'],
  ['one in the same', 'one and the same'],
  ['nip it in the butt', 'nip it in the bud'],
  ['per say', 'per se'],
  ['make due with', 'make do with'],
  ['should of', 'should have'],
  ['irregardless', 'regardless'],
  ['supposably', 'supposedly'],
  ['could care less', 'couldn’t care less'],
  ['deep seeded', 'deep-seated'],
  ['hone in on', 'home in on'],
  ['mute point', 'moot point'],
  ['damp squid', 'damp squib'],
  ['escape goat', 'scapegoat'],
  ['beckon call', 'beck and call'],
  ['old timers disease', 'Alzheimer’s disease'],
  ['through the ringer', 'through the wringer'],
  ['statue of limitations', 'statute of limitations'],
  ['tongue and cheek', 'tongue in cheek'],
  ['without further adieu', 'without further ado'],
  ['in lieu of the fact', 'in light of the fact'],
  ['first come first serve', 'first come, first served'],
  ['slight of hand', 'sleight of hand'],
  ['shoe-in', 'shoo-in'],
  ['butt naked', 'buck naked'],
  ['chomping at the bit', 'champing at the bit'],
  ['jive with', 'jibe with'],
  ['phase me', 'faze me'],
  ['doesn’t phase', 'doesn’t faze'],
  ["doesn't phase", "doesn't faze"],
  ['all of the sudden', 'all of a sudden'],
  ['heighth', 'height'],
  ['expresso', 'espresso'],
  ['nucular', 'nuclear'],
  ['acrost', 'across'],
  ['another thing coming', 'another think coming'],
];

/** Confusions flagged only in a context that settles the meaning. */
interface ContextRule { pattern: RegExp; group: number; fix: string; message: string }
const CONTEXT_RULES: ContextRule[] = [
  // "loose" is an adjective; after "to", a modal or "don't" it is the verb "lose".
  { pattern: /\b(?:to|will|won['’]t|would|could|should|might|may|can|can['’]t|don['’]t|didn['’]t|not|never)\s+(loose)\b(?=\s+(?:the|my|your|his|her|their|our|its|a|an|weight|track|control|money|interest|sleep|touch|time|sight|heart|hope|it|them|him|me|us|everything)\b)/giu, group: 1, fix: 'lose', message: 'To mislay or be defeated is “lose”; “loose” means not tight.' },
  // "less" with a plural you can count.
  { pattern: /\b(less)\s+(?=(?:people|persons|items|cars|mistakes|words|errors|options|employees|students|questions|problems|days|hours|weeks|months|years|calories|books|pages|users|customers|members|cases|steps|times)\b)/giu, group: 1, fix: 'fewer', message: 'Use “fewer” with things you can count.' },
  // “Affect” is also a legitimate noun describing emotional expression. The
  // generic “affect of X” pattern formerly flagged clinical and literary text.
  // Require an explicit impact construction or a clearly non-clinical cause.
  { pattern: /\b(?:an?|the|no|any|positive|negative|significant|little|big|huge|major|side|full)\s+(affect)\s+(?=(?:on\b|of[ \t]+(?:(?:the|a|an|this|that|our|your|their)[ \t]+)?(?:delay|decision|policy|change|changes|plan|proposal|budget|price|cost|contract|installation|repair|system|weather|rain|tax|inflation|regulation|legislation|technology|process|procedure|schedule|outage)\b))/giu, group: 1, fix: 'effect', message: 'Use “effect” for an impact or consequence; “affect” can also describe emotional expression.' },
  // "effect" as a verb after "will"/"can": "it will effect the results". Things people really do
  // bring about ("will effect the changes", "effect a repair") are left alone.
  { pattern: /\b(?:will|would|could|can|may|might|does|did|doesn['’]t|didn['’]t|won['’]t)\s+(effect)\s+(?=(?:(?:the|my|your|his|her|their|our|its)\s+(?!(?:(?:necessary|required|proposed|planned|agreed|same|following|new)\s+)?(?:changes?|reforms?|transfers?|transformation|cures?|rescue|escape|entry|settlement|compromise|repairs?|improvements?|payments?|merger|turnaround|recovery|transition|handover|sale|purchase|release|withdrawal|closure|reconciliation)\b)[\p{L}]+|everyone|people|us|them|you|me|him|how|whether)\b)/giu, group: 1, fix: 'affect', message: 'To influence is “affect”; “effect” as a verb means to bring about.' },
  // "then" vs "than" after a comparative is handled by the grammar rules; "who's" before a noun.
  { pattern: /\b(who['’]s)\s+(?=(?:car|house|book|phone|idea|fault|turn|job|name|bag|coat|dog|cat|account|responsibility)\b)/giu, group: 1, fix: 'whose', message: 'For ownership use “whose”; “who’s” means “who is”.' },
  // "there" directly before a possessed noun after a verb of having: "they left there bags".
  { pattern: /\b(?:left|lost|forgot|brought|took|packed|sold|parked|did|finished|made|received|sent|checked|reviewed)\s+(there)\s+(?=(?:bags|keys|car|cars|coats|homework|books|phones|money|work|beds|lunch|own|payment|payments|invoice|invoices|quotation|quotations|order|orders|report|reports|application|tools|equipment|van|vans|kit|materials|belongings|things|ladders)\b)/giu, group: 1, fix: 'their', message: 'For belonging use “their”; “there” is a place.' },
  // "of" for "off" in phrasal verbs. Clear verbs count anywhere except after "the", "a" and so on
  // ("Turn of the lights", "he took of his coat"). Words that are also nouns ("the fall of",
  // "back of the house", "sign of the times", "the first drop of the season") count only after a
  // word that makes them verbs ("we drop of the keys", "please sign of the job").
  { pattern: /(?<!\b(?:the|a|an|this|that|its|his|her|their|our|my|your|whose|first|last|next)[ \t]+)\b(?:turn|turned|switch|switched|shut|log|logged|signed|take|took|get|got|fell|dropped|paid|showed|kicked|called|wrote|laid)[ \t]+(of)[ \t]+(?=(?:the|your|my|his|her|their|our|a|an|it|work|now|soon|today|tomorrow|early|later)\b)/giu, group: 1, fix: 'off', message: 'In this phrasal verb the word is “off”.' },
  { pattern: /(?<=\b(?:I|you|we|they|he|she|please|to|will|would|can|could|should|must|did|didn['’]t|don['’]t|just|then|and|never|always)[ \t]+)(?:sign|fall|drop|pay|set|show|cut|kick|call|write|lay)[ \t]+(of)[ \t]+(?=(?:the|your|my|his|her|their|our|a|an|it|work|now|soon|today|tomorrow|early|later)\b)/giu, group: 1, fix: 'off', message: 'In this phrasal verb the word is “off”.' },
  { pattern: /\b(?:log|logged|sign|signed)\s+(of)\b(?=\s*(?:[.!?]|$))/giu, group: 1, fix: 'off', message: 'Use “off” when ending a session.' },
  // A physical liquid can be poured over something; only flag the reading sense.
  { pattern: /\b(pour)\s+over\s+the\s+(?:report|reports|document|documents|records|manual|manuals|notes|figures|evidence|data|accounts)\b/giu, group: 1, fix: 'pore', message: 'To study something closely, use “pore over”.' },
  { pattern: /\b(?:customer|client|buyer|customer's representative)\s+(excepted)\s+(?:the|our|your|a)\s+(?:quotation|quote|estimate|offer|proposal)\b/giu, group: 1, fix: 'accepted', message: 'To agree to an offer, use “accepted”; “excepted” means excluded.' },
  { pattern: /\b(?:please|can you|could you|would you|will you)\s+(advice)\b(?=\s+(?:on|whether|if|how|when|what|where)\b)/giu, group: 1, fix: 'advise', message: '“Advise” is the verb; “advice” is the noun.' },
  // Contextual pairs: each rule has explicit lexical boundaries and narrow usage,
  // so real words are not replaced just because they resemble another word.
  { pattern: /\b(weather)\s+or\s+not\b/giu, group: 1, fix: 'whether', message: 'Use “whether” for alternatives; “weather” describes atmospheric conditions.' },
  { pattern: /\b(?:not sure|unsure|wonder(?:ing|ed)?|decide|decided|determine)\s+(weather)\s+(?=(?:to|I|you|we|they|he|she|it)\b)/giu, group: 1, fix: 'whether', message: 'Use “whether” when considering alternatives.' },
  { pattern: /\b(?:in|over|during|for)\s+the\s+(passed)\s+(?=(?:few|several|couple of|week|weeks|month|months|year|years|decade|decades|hour|hours|day|days)\b)/giu, group: 1, fix: 'past', message: 'Use “past” for time already gone by; “passed” is the verb.' },
  { pattern: /\b(?:take|took|takes|taking)\s+a\s+deep\s+(breathe)\b/giu, group: 1, fix: 'breath', message: 'A “breath” is a noun; “breathe” is the action.' },
  { pattern: /\b(?:unable|struggling|trying|hard|difficult)\s+to\s+(breath)\b/giu, group: 1, fix: 'breathe', message: 'Use “breathe” for the action.' },
  { pattern: /\b(?:please|kindly)\s+(except)\s+(?:our|my|their|the)\s+(?:apology|apologies|thanks|condolences)\b/giu, group: 1, fix: 'accept', message: 'To receive or agree to something, use “accept”.' },
  { pattern: /\b(?:construction|building|work)\s+(sight)\b(?=\s*(?:[.!?,;]|$|today\b|tomorrow\b|on\b|in\b|during\b))/giu, group: 1, fix: 'site', message: 'A location where work is carried out is a “site”.' },
  { pattern: /\b(?:buy|bought|order|ordered|purchase|purchased)\s+(?:some\s+)?office\s+(stationary)\b(?=\s*(?:[.!?,;]|$|for\b|from\b))/giu, group: 1, fix: 'stationery', message: 'Office supplies are “stationery”; “stationary” means not moving.' },
  { pattern: /\b(?:for|provide|provides|giving|give|gives)\s+(?:your|our|my|their|you|us|me|them)?\s*(piece)\s+of\s+mind\b/giu, group: 1, fix: 'peace', message: 'Reassurance is “peace of mind”.' },
  { pattern: /\b(?:in|from|refer to|see)\s+the\s+(pervious)\s+(?:invoice|quotation|estimate|report|email|document|message|chapter|version|page)\b/giu, group: 1, fix: 'previous', message: 'Use “previous” for something that came before; “pervious” means permeable.' },
  // "everyday" (adjective) used as an adverb: "I run everyday."
  { pattern: /\b(?:it|this|that|them|run|runs|walk|walks|work|works|train|trains|practise|practice|practices|study|studies|happens|happen|eat|eats|use|uses|do|does|call|calls)\s+(everyday)(?=\s*[.,;!?]|\s+(?:at|in|for|before|after|until|and|but)\b)/giu, group: 1, fix: 'every day', message: '“Everyday” means ordinary; for each day write “every day”.' },
  // Phase 4 confused words. Each fires only where the words around it settle the meaning;
  // test/confusedWords.test.ts holds the mistakes, the correct uses and where each stays quiet.
  // "I think there going to be late", "said their happy": "they're" before "going to" or a state
  // that ends the phrase ("their happy hour", "their late father" are left alone).
  { pattern: /\b(?:think|hope|sure|said|says|know|knew|guess|believe|because|if|when|unless)[ \t]+(there|their)[ \t]+(?=(?:going[ \t]+to|gonna|not(?![-\p{L}]))\b|(?:happy|sure|ready|late|coming|leaving)(?=[ \t]*(?:[.,!?;:]|$)|[ \t]+(?:about|with|now|today|again|for|to[ \t]+(?:go|start|help|come|see|do))\b))/giu, group: 1, fix: "they're", message: '“They’re” means “they are”.' },
  // "if your available on Monday": "you're" before a state ("if your free trial ends" is left alone).
  { pattern: /\b(?:if|when|whether|because|hope|think|know|sure|unless|once)[ \t]+(your)[ \t]+(?=(?:available|free|happy|interested|ready|able|unable|welcome|aware)(?=[ \t]*(?:[.,!?;:]|$)|[ \t]+(?:to|on|for|in|at|with|this|next|tomorrow|today|now)\b)|(?:right|correct)(?=[ \t]*(?:[.,!?;:]|$)|[ \t]+about\b)|(?:going[ \t]+to|coming|not(?![-\p{L}]))\b|still[ \t]+(?:available|interested|happy)\b)/giu, group: 1, fix: "you're", message: '“You’re” means “you are”.' },
  // "Thank you for you're payment": "your" before a thing that belongs to you.
  { pattern: /\b(you['’]re)[ \t]+(?=(?:payment|payments|invoice|invoices|order|orders|account|email|e-mail|message|letter|quote|quotation|booking|enquiry|inquiry|feedback|details|address|reply|patience|understanding|cooperation|co-operation|property|kitchen|bathroom|deposit|receipt|appointment)\b)/giu, group: 1, fix: 'your', message: 'For belonging use “your”; “you’re” means “you are”.' },
  // "I think its going to rain": "it's" before "going to", "not" or a state that ends the phrase
  // ("its important features", "its true value" are left alone).
  { pattern: /\b(its)[ \t]+(?=(?:going[ \t]+to|not(?![-\p{L}]))\b|(?:ok|okay|fine|true|important|possible|likely|unlikely|clear|hard|easy|worth[ \t]+it)(?=[ \t]*(?:[.,!?;:]|$)|[ \t]+(?:to|that)\b))/giu, group: 1, fix: "it's", message: '“It’s” means “it is” or “it has”.' },
  // "our advise is to wait", "thank you for your advise.": the noun is "advice"
  // ("let her advise on", "staff that advise on pensions" are verbs and left alone).
  { pattern: /\b(?:my|your|our|their|the|some|good|expert|professional|legal|any|free)[ \t]+(advise)\b(?=[ \t]*(?:[.,!?;:]|$)|[ \t]+(?:is|was|on|about|from|and|would)\b)/giu, group: 1, fix: 'advice', message: '“Advice” is the noun; “advise” is the verb.' },
  // "one of the wires was lose": not fastened is "loose" ("nothing to lose", "win or lose" are left alone).
  { pattern: /\b(?:is|was|were|are|came|come|comes|got|gets|getting|been|feels?|felt|too|very|bit|slightly)[ \t]+(lose)\b(?=[ \t]*(?:[.,!?;:]|$)|[ \t]+(?:and|again)\b)/giu, group: 1, fix: 'loose', message: 'Not fastened is “loose”; “lose” means to misplace or fail to keep.' },
  // "the principle contractor": the main one is "principal" ("the principle of" is left alone).
  { pattern: /\b(principle)[ \t]+(?=(?:contractor|contractors|designer|reason|reasons|cause|source|investor|owner|role|aim|objective|concern|focus|sum|amount|residence|office|partner)\b)/giu, group: 1, fix: 'principal', message: 'The main one is “principal”; a “principle” is a rule or belief.' },
  // "a matter of principal", "agreed in principal": a rule or belief is "principle"
  // ("paid in principal and interest" is left alone).
  { pattern: /\b(?:(?:matter|question|point|man|woman|person|people)[ \t]+of|in)[ \t]+(principal)\b(?=[ \t]*(?:[.,!?;:]|$)|[ \t]+but\b)/giu, group: 1, fix: 'principle', message: 'A rule or belief is a “principle”; “principal” means main.' },
  // "thank you for the kind complement": praise is a "compliment"
  // ("a full complement of staff", "a complement to the dish", "find the complement" are left alone).
  { pattern: /\b(?:a|kind|nice|lovely|great|big|huge|real|backhanded|for[ \t]+the|for[ \t]+your|for[ \t]+that)[ \t]+(complements?)\b(?=[ \t]*(?:[.,!?;:]|$)|[ \t]+(?:on|from|about)\b)/giu, group: 1, fix: 'compliment', message: 'Praise is a “compliment”; to “complement” is to complete or go well with.' },
  // "we except card payments": to take or agree to is "accept".
  { pattern: /\b(?:we|I|they|you|do|does|don['’]t|doesn['’]t|will|can|cannot|can['’]t|not)[ \t]+(except)[ \t]+(?=(?:card|cards|cash|cheques?|payments?|bookings?|orders?|returns?|deliveries|responsibility|liability|all[ \t]+major)\b)/giu, group: 1, fix: 'accept', message: 'To take or agree to something is “accept”; “except” means apart from.' },
  // "all rooms are finished accept the kitchen": apart from is "except"
  // ("Once finished, accept the changes" is an instruction and left alone).
  { pattern: /\b(?:(?:is|are|was|were)[ \t]+(?:all[ \t]+)?(?:finished|done|complete|completed|ready|fine|good|correct|ok|okay)|everything)[ \t]+(accept)[ \t]+(?=(?:the|for|one|my|your|our|that|this|when|on)\b)/giu, group: 1, fix: 'except', message: '“Except” means apart from; “accept” means to take or agree to.' },
];

const REPEATED_WORD = /(?<![\p{L}\p{N}'’-])(\p{L}{1,})([ \t]+)(\1)(?![\p{L}\p{N}'’-])/giu;
// Compile once, not once per document. Match original-text offsets instead of
// lowercasing the input (Unicode case folding may change its UTF-16 length).
const MISHEARD_PATTERNS = MISHEARD.map(([wrong, right]) => {
  const escaped = wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu');
  return { right, pattern };
});

/** The misheard phrases as [wrong, right], for apps that load the word lists as data. */
export const MISHEARD_PHRASES: ReadonlyArray<readonly [string, string]> = MISHEARD;

/** Repeats that are normal English. */
export const REPEAT_OK = new Set(['that', 'had', 'is', 'very', 'so', 'bye', 'no', 'yes', 'ha', 'la', 'knock', 'can', 'do', 'tut', 'go', 'well', 'blah', 'really', 'chop', 'night', 'pom', 'tick', 'ding', 'boo', 'hush', 'there', 'now', 'far', 'more', 'over', 'on', 'round', 'again', 'yada', 'quack', 'woof', 'oh']);

/** Vocabulary findings in document order. `repeatedWords: false` leaves out "the the" (for callers that check it already). */
export function vocabularyFindings(text: string, options: { repeatedWords?: boolean } = {}): GrammarFinding[] {
  const out: GrammarFinding[] = [];
  const masked = maskNonProse(text);
  for (const { right, pattern } of MISHEARD_PATTERNS) {
    for (const m of text.matchAll(pattern)) {
      const original = m[0], at = m.index!;
      if (/^should\s+of$/i.test(original) && /^\s+course\b/i.test(text.slice(at + original.length))) continue;
      out.push({ rule: 'misheard-phrase', kind: 'grammar', message: `The usual expression is “${right}”.`, offset: at, length: original.length, original, suggestions: [keepCase(original, right)] });
    }
  }
  for (const rule of CONTEXT_RULES) {
    for (const m of text.matchAll(rule.pattern)) {
      if (!isProseRange(text, masked, m.index ?? 0, m[0].length)) continue;
      const word = m[rule.group];
      const offset = (m.index ?? 0) + m[0].lastIndexOf(word);
      out.push({ rule: 'confused-word', kind: 'grammar', message: rule.message, offset, length: word.length, original: word, suggestions: [keepCase(word, rule.fix)] });
    }
  }
  if (options.repeatedWords !== false) for (const m of text.matchAll(REPEATED_WORD)) {
    if (REPEAT_OK.has(m[1].toLowerCase())) continue;
    out.push({ rule: 'repeated-word', kind: 'grammar', message: `“${m[1]}” is repeated.`, offset: m.index ?? 0, length: m[0].length, original: m[0], suggestions: [m[1]] });
  }
  return out.filter((f) => isProseRange(text, masked, f.offset, f.length)).sort((a, b) => a.offset - b.offset);
}
