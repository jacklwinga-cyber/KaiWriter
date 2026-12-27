/**
 * Offline clarity and tone suggestions, and a tone summary for the whole text.
 * Every rule is a plain word list or pattern that runs on this device: no text leaves it.
 * Rules aim to be precise: they suggest, they never change text on their own.
 */
export type ToneGoal = 'neutral' | 'formal' | 'friendly' | 'confident' | 'diplomatic';
export type StyleKind = 'clarity' | 'style' | 'tone';

export interface StyleFinding {
  offset: number;
  length: number;
  original: string;
  suggestions: string[];
  message: string;
  kind: StyleKind;
}

export const TONE_GOALS: Array<{ id: ToneGoal; label: string; hint: string }> = [
  { id: 'neutral', label: 'No particular tone', hint: 'Only flags shouting in capitals.' },
  { id: 'formal', label: 'Formal', hint: 'Flags contractions, slang and exclamation marks.' },
  { id: 'friendly', label: 'Friendly', hint: 'Flags wording that can sound demanding or curt.' },
  { id: 'confident', label: 'Confident', hint: 'Flags hedges and needless apologies.' },
  { id: 'diplomatic', label: 'Diplomatic', hint: 'Flags blame, absolutes and demanding wording.' },
];

/* ---------- helpers ---------- */

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Matches a phrase with either apostrophe and flexible spaces. */
const phrase = (s: string) => escape(s).replace(/'/g, "['’]").replace(/ /g, '\\s+');

/** Gives the replacement the same capitalisation as the text it replaces. */
export function matchCase(original: string, replacement: string): string {
  if (!replacement) return replacement;
  const letters = original.replace(/[^\p{L}]/gu, '');
  if (letters.length > 1 && letters === letters.toUpperCase() && /\p{Lu}/u.test(letters)) return replacement.toUpperCase();
  if (/^\p{Lu}/u.test(original)) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

function atSentenceStart(text: string, offset: number): boolean {
  const before = text.slice(0, offset).trimEnd();
  return before === '' || /[.!?:\n]["'’”)]*$/.test(before);
}

interface Rule { pattern: RegExp; replace: (m: RegExpMatchArray) => string[]; message: string; kind: StyleKind; limit?: number }

function phraseRules(table: Array<[string, string | string[], string?]>, message: string, kind: StyleKind): Rule[] {
  return table.map(([from, to, own]) => to === '' ? { ...removalRules([[from, own ?? message]], kind)[0] } : ({
    pattern: new RegExp(`(?<![\\p{L}\\p{N}'’-])${phrase(from)}(?![\\p{L}\\p{N}-])`, 'giu'),
    replace: (m) => (Array.isArray(to) ? to : [to]).map((t) =>
      // An abbreviation ("ASAP") is not shouting: keep the replacement in normal case.
      /\p{Ll}/u.test(from) ? matchCase(m[0], t) : atSentenceStart(m.input ?? '', m.index!) ? t[0].toUpperCase() + t.slice(1) : t),
    message: own ?? message,
    kind,
  }));
}

/**
 * Rules that remove a phrase ("I think", "just"): when it starts a sentence the next
 * letter is included so the suggestion keeps the sentence capitalised.
 */
function removalRules(table: Array<[string, string]>, kind: StyleKind): Rule[] {
  return table.map(([from, message]) => ({
    pattern: new RegExp(`(?<![\\p{L}\\p{N}'’-])${phrase(from)},?\\s+(?=\\p{L})`, 'giu'),
    replace: () => [''],
    message,
    kind,
  }));
}

function run(text: string, rules: Rule[], out: StyleFinding[], cap = 200) {
  for (const rule of rules) {
    let count = 0;
    for (const m of text.matchAll(rule.pattern)) {
      if (out.length >= cap) return;
      if (rule.limit && count >= rule.limit) break;
      const offset = m.index!;
      let original = m[0], suggestions = rule.replace(m);
      // A removal at the start of a sentence: capitalise the word that moves up.
      if (suggestions.length === 1 && suggestions[0] === '' && atSentenceStart(text, offset)) {
        const next = text.slice(offset + original.length).match(/^\p{L}[\p{L}'’-]*/u)?.[0];
        if (next) { original += next; suggestions = [next[0].toUpperCase() + next.slice(1)]; }
      }
      out.push({ offset, length: original.length, original, suggestions, message: rule.message, kind: rule.kind });
      count++;
    }
  }
}

/* ---------- clarity ---------- */

const WORDY: Array<[string, string | string[], string?]> = [
  ['in order to', 'to'], ['due to the fact that', 'because'], ['owing to the fact that', 'because'],
  ['in light of the fact that', 'because'], ['for the reason that', 'because'], ['on the grounds that', 'because'],
  ['in spite of the fact that', 'although'], ['despite the fact that', 'although'], ['regardless of the fact that', 'although'],
  ['at this point in time', 'now'], ['at the present time', 'now'], ['at this moment in time', 'now'],
  ['in the near future', 'soon'], ['in the event that', 'if'], ['in the event of', 'if there is'],
  ['until such time as', 'until'], ['prior to', 'before'], ['subsequent to', 'after'],
  ['in close proximity to', 'near'], ['has the ability to', 'can'], ['have the ability to', 'can'],
  ['is able to', 'can'], ['are able to', 'can'], ['on a daily basis', 'daily'], ['on a weekly basis', 'weekly'],
  ['on a monthly basis', 'monthly'], ['on a regular basis', 'regularly'], ['in a timely manner', 'promptly'],
  ['with the exception of', 'except'], ['in the absence of', 'without'], ['a sufficient amount of', 'enough'],
  ['a large number of', 'many'], ['a great deal of', 'much'], ['the majority of', 'most'], ['a majority of', 'most'],
  ['with regard to', 'about'], ['with respect to', 'about'], ['in regard to', 'about'], ['in reference to', 'about'],
  ['in relation to', 'about'], ['pertaining to', 'about'], ['for the purpose of', 'to'], ['as a means of', 'to'],
  ['in an effort to', 'to'], ['so as to', 'to'], ['each and every', 'every'], ['first and foremost', 'first'],
  ['it is important to note that', 'note that'], ['it should be noted that', 'note that'],
  ['it is worth noting that', 'note that'], ['the reason why is that', 'because'], ['the reason is because', 'because'],
  ['in the process of', ''], ['at all times', 'always'], ['in many cases', 'often'], ['in most cases', 'usually'],
  ['in some cases', 'sometimes'], ['on the other hand', ['however', 'but']], ['by means of', 'by'],
  ['in terms of', ['for', 'in']], ['take into consideration', 'consider'], ['take into account', 'consider'],
  ['along the lines of', 'like'], ['in accordance with', ['under', 'following']], ['as of yet', 'yet'],
  ['as to whether', 'whether'], ['in the amount of', 'for'], ['during the course of', 'during'],
  ['as a result of the fact that', 'because'], ['in the vicinity of', 'near'], ['on the basis of', ['based on', 'from']],
  ['with the aim of', 'to'], ['in a situation where', 'when'], ['is in agreement with', 'agrees with'],
  ['are in agreement with', 'agree with'], ['has a tendency to', 'tends to'], ['have a tendency to', 'tend to'],
  ['give rise to', 'cause'], ['gives rise to', 'causes'], ['make reference to', 'refer to'], ['makes reference to', 'refers to'],
  ['is indicative of', 'indicates'], ['are indicative of', 'indicate'], ['in the course of', 'during'],
  ['at a later date', 'later'], ['in the not too distant future', 'soon'], ['on the occasion of', 'at'],
  ['utilise', 'use'], ['utilize', 'use'], ['utilisation', 'use'], ['utilization', 'use'],
  ['commence', ['begin', 'start']], ['facilitate', 'help'], ['endeavour', 'try'], ['endeavor', 'try'],
  ['I am writing to inform you that', 'please note that', 'A more direct opening. Check that the tone fits your audience.'],
  ['please do not hesitate to contact me', 'please contact me if you have questions', 'A warmer, more direct invitation.'],
  ['I would like to take this opportunity to thank you', 'thank you', 'A shorter way to express your thanks.'],
];

const REDUNDANT: Array<[string, string]> = [
  ['end result', 'result'], ['final outcome', 'outcome'], ['past history', 'history'], ['past experience', 'experience'],
  ['free gift', 'gift'], ['future plans', 'plans'], ['advance planning', 'planning'], ['plan ahead', 'plan'],
  ['added bonus', 'bonus'], ['completely finished', 'finished'], ['completely eliminate', 'eliminate'],
  ['absolutely essential', 'essential'], ['basic fundamentals', 'fundamentals'], ['unexpected surprise', 'surprise'],
  ['repeat again', 'repeat'], ['repeat that again', 'repeat that'], ['repeat it again', 'repeat it'], ['repeat this again', 'repeat this'], ['revert back', 'revert'], ['return back', 'return'], ['refer back', 'refer'],
  ['each individual', 'each'], ['true fact', 'fact'], ['joint collaboration', 'collaboration'],
  ['new innovation', 'innovation'], ['still remains', 'remains'], ['ATM machine', 'ATM'], ['PIN number', 'PIN'],
  ['period of time', 'period'], ['brief summary', 'summary'], ['consensus of opinion', 'consensus'],
  ['mutual cooperation', 'cooperation'], ['collaborate together', 'collaborate'], ['merge together', 'merge'],
  ['combine together', 'combine'], ['join together', 'join'], ['first began', 'began'], ['postpone until later', 'postpone'],
  ['close proximity', 'proximity'], ['exact same', 'same'], ['general consensus', 'consensus'], ['over-exaggerate', 'exaggerate'],
  ['sum total', 'total'], ['new beginning', 'beginning'], ['actual fact', 'fact'], ['personal opinion', 'opinion'],
  ['advance warning', 'warning'], ['final conclusion', 'conclusion'],
  ['completely unanimous', 'unanimous'], ['empty space', 'space'], ['estimated at about', 'estimated at'], ['still continues', 'continues'],
  ['current status', 'status'], ['various different', 'various'], ['twelve noon', 'noon'], ['twelve midnight', 'midnight'],
];

/** Weak intensifier + adjective, with a stronger single word. */
const INTENSIFIED: Array<[string, string[]]> = [
  ['important', ['essential', 'crucial']], ['big', ['huge']], ['large', ['enormous']], ['small', ['tiny']],
  ['good', ['excellent', 'great']], ['bad', ['terrible', 'poor']], ['happy', ['delighted']], ['tired', ['exhausted']],
  ['difficult', ['challenging']], ['hard', ['challenging']], ['clear', ['obvious']], ['quick', ['rapid']], ['fast', ['rapid']],
  ['angry', ['furious']], ['sad', ['unhappy']], ['interesting', ['fascinating']], ['cold', ['freezing']], ['hot', ['scorching']],
  ['often', ['frequently']], ['busy', ['swamped']], ['pretty', ['beautiful']], ['beautiful', ['stunning']],
  ['scared', ['terrified']], ['surprised', ['astonished']], ['sure', ['certain']], ['necessary', ['essential']],
];

/** Light verb + noun ("make a decision") that a single verb says better. Forms: base, -s, past, -ing. */
const NOMINAL: Array<[string[], string, string[]]> = [
  [['make', 'makes', 'made', 'making'], 'a decision', ['decide', 'decides', 'decided', 'deciding']],
  [['make', 'makes', 'made', 'making'], 'an assumption', ['assume', 'assumes', 'assumed', 'assuming']],
  [['make', 'makes', 'made', 'making'], 'an improvement', ['improve', 'improves', 'improved', 'improving']],
  [['make', 'makes', 'made', 'making'], 'a recommendation', ['recommend', 'recommends', 'recommended', 'recommending']],
  [['make', 'makes', 'made', 'making'], 'a payment', ['pay', 'pays', 'paid', 'paying']],
  [['make', 'makes', 'made', 'making'], 'a suggestion', ['suggest', 'suggests', 'suggested', 'suggesting']],
  [['make', 'makes', 'made', 'making'], 'an attempt', ['try', 'tries', 'tried', 'trying']],
  [['come', 'comes', 'came', 'coming'], 'to a conclusion', ['conclude', 'concludes', 'concluded', 'concluding']],
  [['give', 'gives', 'gave', 'giving'], 'consideration to', ['consider', 'considers', 'considered', 'considering']],
  [['give', 'gives', 'gave', 'giving'], 'an explanation of', ['explain', 'explains', 'explained', 'explaining']],
  [['conduct', 'conducts', 'conducted', 'conducting'], 'an investigation into', ['investigate', 'investigates', 'investigated', 'investigating']],
  [['conduct', 'conducts', 'conducted', 'conducting'], 'an analysis of', ['analyse', 'analyses', 'analysed', 'analysing']],
  [['perform', 'performs', 'performed', 'performing'], 'an analysis of', ['analyse', 'analyses', 'analysed', 'analysing']],
  [['provide', 'provides', 'provided', 'providing'], 'assistance to', ['help', 'helps', 'helped', 'helping']],
  [['provide', 'provides', 'provided', 'providing'], 'assistance', ['help', 'helps', 'helped', 'helping']],
  [['have', 'has', 'had', 'having'], 'a discussion about', ['discuss', 'discusses', 'discussed', 'discussing']],
  [['have', 'has', 'had', 'having'], 'a discussion', ['discuss', 'discusses', 'discussed', 'discussing']],
  [['reach', 'reaches', 'reached', 'reaching'], 'an agreement', ['agree', 'agrees', 'agreed', 'agreeing']],
  [['take', 'takes', 'took', 'taking'], 'action', ['act', 'acts', 'acted', 'acting']],
  [['make', 'makes', 'made', 'making'], 'a contribution to', ['contribute to', 'contributes to', 'contributed to', 'contributing to']],
  [['make', 'makes', 'made', 'making'], 'a comparison between', ['compare', 'compares', 'compared', 'comparing']],
  [['make', 'makes', 'made', 'making'], 'an adjustment to', ['adjust', 'adjusts', 'adjusted', 'adjusting']],
  [['make', 'makes', 'made', 'making'], 'a request for', ['request', 'requests', 'requested', 'requesting']],
  [['reach', 'reaches', 'reached', 'reaching'], 'a decision', ['decide', 'decides', 'decided', 'deciding']],
  [['take', 'takes', 'took', 'taking'], 'a decision', ['decide', 'decides', 'decided', 'deciding']],
  [['give', 'gives', 'gave', 'giving'], 'approval to', ['approve', 'approves', 'approved', 'approving']],
  [['hold', 'holds', 'held', 'holding'], 'a meeting with', ['meet', 'meets', 'met', 'meeting']],
  [['perform', 'performs', 'performed', 'performing'], 'an evaluation of', ['evaluate', 'evaluates', 'evaluated', 'evaluating']],
  [['carry', 'carries', 'carried', 'carrying'], 'out an evaluation of', ['evaluate', 'evaluates', 'evaluated', 'evaluating']],
];

const LITOTES: Array<[string, string]> = [
  ['not uncommon', 'common'], ['not unusual', 'usual'], ['not unlike', 'like'], ['not impossible', 'possible'],
  ['not insignificant', 'significant'], ['not unimportant', 'important'], ['not unreasonable', 'reasonable'],
  ['not dissimilar', 'similar'], ['not inconsiderable', 'considerable'], ['not unhelpful', 'helpful'],
];

const CLICHES: Array<[string, string | string[]]> = [
  ['at the end of the day', 'ultimately'], ['think outside the box', 'think creatively'], ['low-hanging fruit', 'easy wins'],
  ['move the needle', 'make a difference'], ['touch base', ['talk', 'check in']], ['circle back', ['return to this', 'follow up']],
  ['going forward', ['from now on', 'in future']], ['paradigm shift', 'major change'], ['game changer', 'breakthrough'],
  ['it goes without saying', ''], ['needless to say', ''], ['last but not least', 'finally'], ['in this day and age', 'today'],
  ['few and far between', 'rare'], ['par for the course', 'normal'], ['take it to the next level', 'improve it'],
['a perfect storm', 'a crisis'], ['best of both worlds', 'both benefits'],
  ['tip of the iceberg', 'only the beginning'], ['the bottom line is', 'in short,'], ['leverage synergies', 'work together'],
];

/** Past participles that do not end in -ed. */
const IRREGULAR_PARTICIPLES = 'awoken beaten become begun bent bitten blown broken brought built bought caught chosen come cut dealt done drawn driven drunk eaten fallen fed felt fought found flown forbidden forgotten forgiven frozen given gone grown hung heard hidden hit held hurt kept known laid led left lent let lost made meant met paid put read ridden rung risen run said seen sought sold sent set shaken shown shut sung sunk sat slept spoken spent spread stood stolen struck sworn swept swum taken taught torn told thought thrown understood woken worn won withdrawn written'.split(' ');
/** "is located", "was born": passive in form, but the natural way to say it. */
const STATIVE = new Set('born based located situated supposed used interested concerned married tired bored excited pleased surprised worried scared involved related required allowed expected known called named prepared dressed finished done gone made complicated limited detailed advanced experienced qualified dedicated committed talented skilled sophisticated outdated crowded naked wicked ragged rugged sacred hundred'.split(' '));
const PASSIVE = new RegExp(`\\b(am|is|are|was|were|be|been|being)\\s+(?:(?:not|also|often|always|never|being|already|then|now|usually)\\s+)?([a-z]+ed|${IRREGULAR_PARTICIPLES.join('|')})\\b(\\s+by\\s+(?:the\\s+|a\\s+|an\\s+)?[\\p{L}-]+)?`, 'giu');

function sentences(text: string) {
  const out: Array<{ offset: number; text: string; words: number }> = [];
  for (const m of text.matchAll(/[^.!?\n]+(?:[.!?]+["'’”)]*|$)/g)) {
    const raw = m[0], lead = raw.length - raw.trimStart().length, t = raw.trim();
    if (t) out.push({ offset: m.index! + lead, text: t, words: t.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length });
  }
  return out;
}

export function clarityFindings(text: string, options: { style?: string; strict?: boolean; language?: string } = {}): StyleFinding[] {
  const out: StyleFinding[] = [];
  const uk = (options.language ?? 'en-GB') !== 'en-US';
  const rules: Rule[] = [
    ...phraseRules(WORDY, '', 'clarity').map((r) => ({ ...r, message: r.message || 'A shorter phrase says the same.' })),
    ...phraseRules(REDUNDANT.map(([a, b]) => [a, b]), 'Redundant: the extra word repeats the meaning.', 'clarity'),
    ...phraseRules(LITOTES.map(([a, b]) => [a, b]), 'A double negative is harder to read. Say it positively.', 'clarity'),
    ...phraseRules(CLICHES, 'A cliché. Plain wording is clearer and fresher.', 'style'),
  ];
  // Very / really / extremely + adjective → one stronger word.
  rules.push({
    pattern: new RegExp(`\\b(?:very|really|extremely|incredibly|so)\\s+(${INTENSIFIED.map(([a]) => a).join('|')})\\b`, 'gi'),
    replace: (m) => (INTENSIFIED.find(([a]) => a === m[1].toLowerCase())?.[1] ?? []).map((w) => matchCase(m[0], w)),
    message: 'A single stronger word is more vivid than “very” plus an adjective.',
    kind: 'style',
  });
  // Light verb + noun → verb.
  for (const [lights, noun, verbs] of NOMINAL) {
    rules.push({
      pattern: new RegExp(`\\b(${lights.join('|')})\\s+${phrase(noun)}\\b`, 'gi'),
      replace: (m) => {
        let v = verbs[lights.indexOf(m[1].toLowerCase())];
        if (!uk) v = v.replace(/analys/, 'analyz');
        return [matchCase(m[0], v)];
      },
      message: 'A noun phrase can often be a single verb, which reads more directly.',
      kind: 'clarity',
    });
  }
  // Double negatives with "nothing", "nobody"… → "anything", "anybody"…
  const ANY: Record<string, string> = { nothing: 'anything', nobody: 'anybody', 'no one': 'anyone', none: 'any', nowhere: 'anywhere', never: 'ever' };
  rules.push({
    pattern: /\b(don['’]t|doesn['’]t|didn['’]t|won['’]t|can['’]t|couldn['’]t|wouldn['’]t|isn['’]t|aren['’]t|wasn['’]t|haven['’]t|hasn['’]t)\s+((?:have|do|know|see|get|want|need|say|find|go|tell|hear)\s+)?(nothing|nobody|no one|nowhere|never)\b/gi,
    replace: (m) => [`${m[1]} ${m[2] ?? ''}${ANY[m[3].toLowerCase()]}`.replace(/\s+/g, ' ')],
    message: 'Double negative: two negatives can cancel out. Use “any…” after a negative verb.',
    kind: 'clarity',
  });
  run(text, rules, out);

  // Passive voice: at most five in a document, and not the natural "is located".
  let passives = 0;
  for (const m of text.matchAll(PASSIVE)) {
    if (passives >= 5) break;
    const participle = m[2].toLowerCase();
    if (STATIVE.has(participle) || /^(need|feed|speed|seed|bleed|breed|indeed|exceed|proceed|succeed|red|bed|shed|wed)$/.test(participle)) continue;
    const agent = m[3]?.replace(/^\s+by\s+/i, '').trim();
    out.push({
      offset: m.index!, length: m[0].length, original: m[0], suggestions: [], kind: 'clarity',
      message: agent
        ? `Passive voice. Active voice is usually clearer: start with who acts (“${agent} ${participle}…”).`
        : 'Passive voice. Active voice is usually clearer; say who does the action.',
    });
    passives++;
  }

  // Long sentences and "There is … that" openings.
  const limit = options.strict || options.style === 'academic' ? 25 : 30;
  for (const s of sentences(text)) {
    if (s.words > limit) {
      out.push({
        offset: s.offset, length: s.text.length, original: s.text, suggestions: [], kind: 'clarity',
        message: s.words > 40
          ? `Very long sentence (${s.words} words). Split it into two or three sentences.`
          : `Long sentence (${s.words} words). Consider splitting it to make the meaning easier to follow.`,
      });
    }
    const weak = s.text.match(/^There\s+(?:is|are|was|were)\s+[^.!?,;]{1,50}?\s+(?:that|who|which)\s/i);
    if (weak) out.push({
      offset: s.offset, length: weak[0].trimEnd().length, original: weak[0].trimEnd(), suggestions: [], kind: 'clarity',
      message: 'An opening with “There is … that” can usually be shorter: start with the subject.',
    });
  }
  return out;
}

/* ---------- tone ---------- */

const CONTRACTIONS: Record<string, string> = {
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'cannot', "won't": 'will not',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not', "haven't": 'have not',
  "hasn't": 'has not', "hadn't": 'had not', "wouldn't": 'would not', "shouldn't": 'should not', "couldn't": 'could not',
  "I'm": 'I am', "you're": 'you are', "we're": 'we are', "they're": 'they are', "I've": 'I have', "we've": 'we have',
  "you've": 'you have', "they've": 'they have', "I'll": 'I will', "we'll": 'we will', "you'll": 'you will',
  "they'll": 'they will', "I'd": 'I would', "we'd": 'we would', "let's": 'let us', "that's": 'that is',
  "there's": 'there is', "it's": 'it is', "what's": 'what is', "who's": 'who is', "here's": 'here is',
};

const SLANG: Array<[string, string | string[]]> = [
  ['gonna', 'going to'], ['wanna', 'want to'], ['gotta', 'have to'], ['kinda', 'somewhat'], ['sorta', 'somewhat'],
  ['yeah', 'yes'], ['yep', 'yes'], ['nope', 'no'], ['okay', ['acceptable', 'agreed']], ['OK', ['acceptable', 'agreed']],
  ['stuff', ['material', 'items']], ['guys', 'everyone'], ['awesome', 'excellent'], ['tons of', 'many'],
  ['loads of', 'many'], ['a lot of', ['many', 'much']], ['lots of', ['many', 'much']], ['kids', 'children'],
  ['get rid of', 'remove'], ['figure out', 'determine'], ['find out', 'discover'], ['check out', 'review'],
  ['put off', 'postpone'], ['come up with', 'develop'], ['FYI', 'for your information'], ['ASAP', 'as soon as possible'],
  ['BTW', 'incidentally'], ['pretty much', 'largely'], ['pretty sure', 'fairly sure'], ['super easy', 'very easy'],
  ['no worries', 'not at all'], ['cheers', 'thank you'], ['hey', 'hello'], ['folks', 'everyone'], ['bunch of', 'number of'],
];

const DEMANDING: Array<[string, string | string[], string]> = [
  ['ASAP', 'as soon as you can', 'Can sound abrupt. A softer request is friendlier.'],
  ['you must', ['please', 'you will need to'], 'Can sound like an order. A request is friendlier.'],
  ['you need to', ['could you', 'please'], 'Can sound like an order. A request is friendlier.'],
  ['I need you to', ['could you', 'please'], 'Can sound like an order. A request is friendlier.'],
  ['per my last email', 'as I mentioned', 'Often reads as irritated.'],
  ['as per my last email', 'as I mentioned', 'Often reads as irritated.'],
  ['as I already said', 'as mentioned', 'Can sound impatient.'],
  ['as I told you', 'as mentioned', 'Can sound impatient.'],
  ['as previously stated', 'as mentioned', 'Can sound impatient.'],
  ['obviously', '', 'Can sound condescending if it is not obvious to the reader.'],
  ['clearly,', '', 'Can sound condescending if it is not clear to the reader.'],
  ['no offence, but', '', 'Usually signals that offence is coming.'],
  ['no offense, but', '', 'Usually signals that offence is coming.'],
  ['with all due respect', '', 'Often reads as the opposite of respectful.'],
  ['calm down', '', 'Rarely calms anyone; acknowledge the concern instead.'],
];

const BLAME: Array<[string, string | string[], string]> = [
  ['you failed to', ['it seems you did not', 'we did not receive'], 'Can sound like blame. Describe the situation instead.'],
  ['you forgot to', ['it looks like we still need'], 'Can sound like blame. Describe the situation instead.'],
  ['your mistake', ['the mistake', 'this error'], 'Can sound like blame. Focus on the issue.'],
  ['you should have', ['it would have helped to', 'next time, please'], 'Can sound like blame. Look forward instead.'],
  ['unacceptable', ['concerning', 'not what we expected'], 'A strong word. A measured one keeps the conversation open.'],
  ['you always', ['you often', 'sometimes'], 'Absolutes like “always” invite disagreement.'],
  ['you never', ['you rarely', 'sometimes you do not'], 'Absolutes like “never” invite disagreement.'],
  ['ridiculous', ['surprising', 'hard to understand'], 'A strong word. A measured one keeps the conversation open.'],
  ['that is wrong', ['I see it differently', 'I think there may be an error'], 'Direct contradiction can put readers on the defensive.'],
];

const HEDGES: Array<[string, string]> = [
  ['I think that', 'Hedging. Stating your point directly sounds more confident.'],
  ['I think', 'Hedging. Stating your point directly sounds more confident.'],
  ['I believe that', 'Hedging. Stating your point directly sounds more confident.'],
  ['I feel like', 'Hedging. Stating your point directly sounds more confident.'],
  ['I feel that', 'Hedging. Stating your point directly sounds more confident.'],
  ['I guess', 'Hedging. Stating your point directly sounds more confident.'],
  ['in my opinion', 'Usually unneeded: the reader knows it is your view.'],
  ['I\'m no expert, but', 'Undermines what follows. Make the point on its merits.'],
  ['I might be wrong, but', 'Undermines what follows. Make the point on its merits.'],
  ['I may be wrong, but', 'Undermines what follows. Make the point on its merits.'],
  ['sorry to bother you', 'An unneeded apology. Thank the reader instead, or start with your point.'],
  ['sorry for the inconvenience', 'Consider thanking the reader for their patience instead.'],
  ['hopefully', 'Sounds unsure. Say what will happen.'],
  ['basically', 'Usually adds nothing.'],
];

const HEDGE_REPLACE: Array<[string, string | string[], string]> = [
  ['I was wondering if you could', 'could you', 'A direct request sounds more confident.'],
  ['I was just wondering if', 'could', 'A direct request sounds more confident.'],
  ['would it be possible to', ['could you', 'please'], 'A direct request sounds more confident.'],
  ['if that makes sense', '', 'Undermines your point. Trust that it makes sense, and invite questions instead.'],
  ['does that make sense?', 'let me know if you have questions.', 'Can sound unsure. Invite questions instead.'],
  ['I just wanted to', 'I want to', 'Undermines the message. Say what you want.'],
  ['just wanted to', 'want to', 'Undermines the message. Say what you want.'],
  ['maybe we could', 'we could', 'Sounds tentative. Make the suggestion directly.'],
  ['a bit of a', 'a', 'A softener that weakens the point.'],
];

export function toneFindings(text: string, goal: ToneGoal): StyleFinding[] {
  const out: StyleFinding[] = [];
  const rules: Rule[] = [];
  if (goal === 'formal') {
    rules.push(...phraseRules(Object.entries(CONTRACTIONS), 'A contraction. Formal writing usually spells it out.', 'tone'));
    rules.push(...phraseRules(SLANG, 'Informal wording. A more formal word suits this tone.', 'tone'));
    rules.push({ pattern: /(?<=\p{L})!(?!!)/gu, replace: () => ['.'], message: 'Exclamation marks can seem informal in formal writing.', kind: 'tone', limit: 10 });
  }
  if (goal === 'friendly' || goal === 'diplomatic') {
    rules.push(...DEMANDING.flatMap(([from, to, msg]) => phraseRules([[from, to]], msg, 'tone')));
  }
  if (goal === 'diplomatic') rules.push(...BLAME.flatMap(([from, to, msg]) => phraseRules([[from, to]], msg, 'tone')));
  if (goal === 'confident') {
    rules.push(...HEDGE_REPLACE.flatMap(([from, to, msg]) => phraseRules([[from, to]], msg, 'tone')));
    // Longer hedges first, so "I think that" wins over "I think".
    rules.push(...removalRules(HEDGES, 'tone'));
    // "just", "kind of" and "sort of" only where they hedge ("I just…", "it's kind of…"), not "this kind of problem".
    rules.push({
      pattern: /\b(I|we)\s+just\s+(?=\p{L})/giu, replace: (m) => [`${m[1]} `], kind: 'tone', limit: 8,
      message: '“Just” undermines the request. Remove it to sound more confident.',
    });
    rules.push({
      pattern: /\b((?:I|we|it['’]s|it is|that['’]s|that is|was|is|are|feel|feels|seems?)\s+)(?:kind|sort)\s+of\s+(?=\p{L})/giu,
      replace: (m) => [m[1]], kind: 'tone', message: 'A hedge that weakens the point.',
    });
    rules.push(...phraseRules([['maybe', ''], ['perhaps', '']], 'Sounds tentative. State it, or say what would make it certain.', 'tone').map((r) => ({ ...r, limit: 6 })));
  }
  run(text, rules, out);
  // Whatever the goal: three or more words in capitals read as shouting.
  for (const m of text.matchAll(/\b(?:\p{Lu}{2,}[\s,]+){2,}\p{Lu}{2,}\b/gu)) {
    const words = m[0].split(/[\s,]+/);
    if (words.every((w) => w.length <= 4)) continue; // a run of acronyms
    const sentence = m[0].toLowerCase().replace(/^\p{L}/u, (c) => (atSentenceStart(text, m.index!) ? c.toUpperCase() : c));
    out.push({ offset: m.index!, length: m[0].length, original: m[0], suggestions: [sentence], kind: 'tone', message: 'Writing in capitals can read as shouting.' });
  }
  // Remove overlaps: keep the first and longest.
  out.sort((a, b) => a.offset - b.offset || b.length - a.length);
  return out.filter((f, i) => !out.slice(0, i).some((g) => f.offset < g.offset + g.length && f.offset + f.length > g.offset));
}

/* ---------- tone summary ---------- */

const POSITIVE = new Set('thank thanks thankful grateful appreciate appreciated pleased glad happy delighted excellent great good wonderful fantastic success successful welcome enjoy enjoyed love benefit improve improved progress positive opportunity excited exciting helpful well congratulations confident proud support agree achieved win'.split(' '));
const NEGATIVE = new Set('problem problems issue issues fail failed failure unfortunately sorry regret concern concerned complaint complain disappointed disappointing poor bad wrong error errors delay delayed unable cannot loss risk worried difficult unacceptable angry frustrated frustrating annoyed mistake reject rejected bug broken late missing hate terrible awful'.split(' '));
const HEDGE_WORDS = /\b(?:I think|I believe|I feel|I guess|maybe|perhaps|possibly|hopefully|sort of|kind of|just|might|probably|seems?|somewhat|I'm not sure|not sure)\b/gi;
const INFORMAL = new RegExp(`(?<![\\p{L}'’])(?:${SLANG.map(([a]) => phrase(a)).join('|')})(?![\\p{L}])`, 'giu');
const CONTRACTION = /\b\p{L}+['’](?:t|re|ve|ll|d|m|s)\b/giu;

export interface ToneProfile {
  words: number;
  formality: 'Formal' | 'Neutral' | 'Informal';
  confidence: 'Confident' | 'Balanced' | 'Tentative';
  sentiment: 'Positive' | 'Neutral' | 'Negative';
  /** Short notes on what the labels are based on. */
  notes: string[];
  /** Set when the text does not match the chosen goal. */
  advice?: string;
}

export function toneProfile(text: string, goal: ToneGoal = 'neutral'): ToneProfile | null {
  const words = text.match(/\p{L}[\p{L}'’-]*/gu) ?? [];
  if (words.length < 12) return null;
  const n = words.length, per100 = (c: number) => (c * 100) / n;
  const contractions = (text.match(CONTRACTION) ?? []).filter((w) => !/['’]s$/i.test(w) || /^(it|that|there|what|who|here|let)['’]s$/i.test(w)).length;
  const informal = (text.match(INFORMAL) ?? []).length;
  const exclaims = (text.match(/!/g) ?? []).length;
  const hedges = (text.match(HEDGE_WORDS) ?? []).length;
  const longWords = words.filter((w) => w.length >= 9).length;
  const ss = sentences(text), avg = ss.length ? ss.reduce((a, s) => a + s.words, 0) / ss.length : n;
  const firstPerson = words.filter((w) => /^(I|me|my)$/.test(w)).length;
  let formality = 60 + Math.min(15, (avg - 15) * 0.8) + per100(longWords) * 1.2 - per100(contractions) * 6 - per100(informal) * 9 - per100(exclaims) * 6 - per100(firstPerson) * 0.8;
  formality = Math.max(0, Math.min(100, formality));
  const hedgeRate = per100(hedges);
  const lower = words.map((w) => w.toLowerCase());
  const pos = lower.filter((w) => POSITIVE.has(w)).length, neg = lower.filter((w) => NEGATIVE.has(w)).length;
  const balance = (pos - neg) / (pos + neg + 2);
  const profile: ToneProfile = {
    words: n,
    formality: formality >= 62 ? 'Formal' : formality < 45 ? 'Informal' : 'Neutral',
    confidence: hedgeRate < 0.8 ? 'Confident' : hedgeRate < 2 ? 'Balanced' : 'Tentative',
    sentiment: balance > 0.25 ? 'Positive' : balance < -0.25 ? 'Negative' : 'Neutral',
    notes: [],
  };
  const notes = profile.notes;
  if (contractions) notes.push(`${contractions} contraction${contractions === 1 ? '' : 's'}`);
  if (informal) notes.push(`${informal} informal word${informal === 1 ? '' : 's'}`);
  if (exclaims) notes.push(`${exclaims} exclamation mark${exclaims === 1 ? '' : 's'}`);
  if (hedges) notes.push(`${hedges} hedge${hedges === 1 ? '' : 's'} such as “maybe” or “I think”`);
  notes.push(`${Math.round(avg)} words per sentence on average`);
  if (pos || neg) notes.push(`${pos} positive and ${neg} negative word${pos + neg === 1 ? '' : 's'}`);
  if (goal === 'formal' && profile.formality !== 'Formal') profile.advice = 'This reads less formal than your goal. The tone suggestions below show what to change.';
  if (goal === 'confident' && profile.confidence !== 'Confident') profile.advice = 'This reads less confident than your goal. Removing hedges helps most.';
  if ((goal === 'friendly' || goal === 'diplomatic') && profile.sentiment === 'Negative') profile.advice = 'This reads as negative. Acknowledge what went well, and frame problems as next steps.';
  if (goal === 'friendly' && profile.formality === 'Formal') profile.advice = profile.advice ?? 'This reads quite formal for a friendly tone. Shorter sentences and plain words feel warmer.';
  return profile;
}
