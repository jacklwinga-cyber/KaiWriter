/**
 * Contextual grammar (KaiProofread 3.0): rules that read the words around a word, and sometimes
 * the whole sentence, before deciding anything. They fill gaps the earlier rules leave: agreement
 * across "of" phrases, plurals after numbers, tense after a past time, modals, prepositions that go
 * with a word, fragments, run-on sentences, comma splices, apostrophes, word order, double
 * negatives, conditionals, homophones and words people misspell as regular forms.
 *
 * Every rule is narrow on purpose. A rule fires only where the surrounding words settle the
 * meaning, and leaves names, numbers, technical words and the writer's style alone. Each rule
 * gives a suggestion; nothing is applied without the person choosing it.
 */
import type { GrammarFinding } from './grammar.js';
import type { WritingIssueKind } from './types.js';
import { BASE, COMMON_VERBS, PARTICIPLE, PAST, sentences, thirdPerson, tokenize, type Token } from './sentence.js';

// ---------------------------------------------------------------- word lists

/** More verbs in their base form, beyond the sentence rules' common list. */
const MORE_VERBS = ['check', 'fix', 'send', 'pay', 'install', 'test', 'replace', 'repair', 'clean', 'paint', 'order', 'book', 'email', 'print', 'sign',
  'read', 'write', 'speak', 'drive', 'buy', 'sell', 'bring', 'build', 'cut', 'fill', 'pick', 'post', 'reply', 'review', 'save', 'share', 'update',
  'upload', 'download', 'deliver', 'collect', 'measure', 'quote', 'invoice', 'prepare', 'organise', 'organize', 'arrange', 'confirm', 'cancel',
  'complete', 'continue', 'explain', 'follow', 'improve', 'include', 'keep', 'mention', 'offer', 'pass', 'prefer', 'provide', 'reach', 'receive',
  'reduce', 'remove', 'repeat', 'require', 'sleep', 'solve', 'spend', 'suggest', 'support', 'teach', 'understand', 'win', 'lose', 'eat', 'drink',
  'meet', 'leave', 'stop', 'carry', 'cry', 'fly', 'hurry', 'marry', 'apply', 'copy', 'tidy', 'bake', 'climb', 'dig', 'draw', 'fight', 'hang',
  'hurt', 'kick', 'kiss', 'knock', 'land', 'lift', 'mend', 'miss', 'park', 'push', 'pull', 'rain', 'reply', 'ring', 'rush', 'shout', 'sit',
  'stand', 'swim', 'throw', 'wash', 'wear', 'wake', 'cook', 'drop', 'fail', 'fit', 'hand', 'lock', 'note', 'phone', 'text', 'type', 'visit'];
const VERBS = new Set([...COMMON_VERBS, ...MORE_VERBS]);
/** Base forms that are just as often nouns or adjectives ("the work", "is open"), so a rule that turns them into verbs needs more care. */
const ALSO_NOUN_OR_ADJ = new Set(['open', 'close', 'like', 'mean', 'live', 'love', 'hate', 'wait', 'plan', 'report', 'change', 'answer', 'help',
  'use', 'show', 'turn', 'return', 'smile', 'wish', 'hope', 'worry', 'study', 'watch', 'visit', 'cook', 'dance', 'travel', 'order', 'book', 'email',
  'print', 'sign', 'post', 'reply', 'review', 'quote', 'invoice', 'note', 'phone', 'text', 'type', 'hand', 'land', 'lock', 'park', 'ring', 'fit',
  'kiss', 'kick', 'rush', 'drop', 'test', 'cut', 'fill', 'pick', 'paint', 'clean', 'repair', 'update', 'share', 'support', 'offer', 'pass',
  'record', 'cost', 'work', 'call', 'look', 'move', 'start', 'talk', 'walk', 'need', 'try', 'rain', 'win', 'fight', 'push', 'pull', 'lift', 'copy']);

/** Regular past tense: "call" → "called", "stop" → "stopped", "try" → "tried". */
const DOUBLE = new Set(['stop', 'plan', 'drop', 'shop', 'chat', 'fit', 'grab', 'hug', 'jog', 'nod', 'pat', 'rob', 'rub', 'skip', 'slip', 'step', 'tap', 'trip', 'beg', 'ban', 'chop', 'clap', 'dig', 'grin', 'hop', 'map', 'mop', 'nap', 'pin', 'plug', 'rip', 'scan', 'ship', 'shrug', 'sip', 'spot', 'stir', 'swap', 'tip', 'wrap', 'admit', 'commit', 'occur', 'prefer', 'refer', 'regret', 'submit', 'travel', 'control', 'permit']);
function pastOf(base: string): string | null {
  const irregular = BASE.get(base);
  if (irregular) return irregular[0];
  if (IRREGULAR_EXTRA[base]) return IRREGULAR_EXTRA[base][0];
  if (base === 'travel') return 'travelled';
  if (DOUBLE.has(base)) return `${base}${base.slice(-1)}ed`;
  if (base.endsWith('e')) return `${base}d`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ied`;
  return `${base}ed`;
}
/** "-ing" form: "work" → "working", "make" → "making", "run" → "running". */
function ingOf(base: string): string {
  if (['run', 'swim', 'sit', 'get', 'put', 'begin', 'win', 'cut', 'dig', 'hit', 'set', 'stop', 'plan', 'shop', 'drop', 'chat', 'jog'].includes(base)) return `${base}${base.slice(-1)}ing`;
  if (base === 'be' || base === 'see' || base === 'agree' || base === 'free') return `${base}ing`;
  if (base.endsWith('ie')) return `${base.slice(0, -2)}ying`;
  if (/[^e]e$/.test(base)) return `${base.slice(0, -1)}ing`;
  return `${base}ing`;
}
/** Irregular verbs the sentence rules don't list. */
const IRREGULAR_EXTRA: Record<string, [string, string]> = {
  sleep: ['slept', 'slept'], spend: ['spent', 'spent'], cut: ['cut', 'cut'], dig: ['dug', 'dug'], fight: ['fought', 'fought'],
  hang: ['hung', 'hung'], hurt: ['hurt', 'hurt'], sit: ['sat', 'sat'], stand: ['stood', 'stood'], swim: ['swam', 'swum'],
  throw: ['threw', 'thrown'], wear: ['wore', 'worn'], wake: ['woke', 'woken'], ring: ['rang', 'rung'], fit: ['fitted', 'fitted'],
};

/** Regular forms people write for irregular verbs, comparatives and plurals. None is an English word. */
const OVERREGULAR: Record<string, string> = {
  buyed: 'bought', runned: 'ran', goed: 'went', thinked: 'thought', bringed: 'brought', teached: 'taught', catched: 'caught', eated: 'ate',
  drinked: 'drank', swimmed: 'swam', writed: 'wrote', speaked: 'spoke', knowed: 'knew', growed: 'grew', throwed: 'threw', falled: 'fell',
  feeled: 'felt', keeped: 'kept', leaved: 'left', sleeped: 'slept', maked: 'made', taked: 'took', gived: 'gave', comed: 'came', sayed: 'said',
  builded: 'built', sended: 'sent', spended: 'spent', standed: 'stood', sitted: 'sat', winned: 'won', losed: 'lost', holded: 'held',
  telled: 'told', finded: 'found', getted: 'got', meeted: 'met', hitted: 'hit', cutted: 'cut', hurted: 'hurt', shutted: 'shut', beginned: 'began',
  choosed: 'chose', drawed: 'drew', drived: 'drove', flyed: 'flew', forgetted: 'forgot', hided: 'hid', rided: 'rode', shaked: 'shook',
  sinked: 'sank', stealed: 'stole', teared: 'tore', weared: 'wore', freezed: 'froze', bited: 'bit', breaked: 'broke', understanded: 'understood',
  digged: 'dug', fighted: 'fought', feeded: 'fed', leaded: 'led', lended: 'lent', meaned: 'meant', selled: 'sold', shooted: 'shot',
  striked: 'struck', sweeped: 'swept', swinged: 'swung', bended: 'bent', blowed: 'blew', bleeded: 'bled', breeded: 'bred', creeped: 'crept',
  dealed: 'dealt', forbidded: 'forbade', forgived: 'forgave', hanged_: 'hung', kneeled_: 'knelt', layed: 'laid', readed: 'read', seeked: 'sought',
  shined_: 'shone', speeded_: 'sped', spinned: 'spun', stinged: 'stung', stricked: 'struck', swored: 'swore', weeped: 'wept', wringed: 'wrung',
  gooder: 'better', goodest: 'best', badder: 'worse', baddest: 'worst', worser: 'worse', bestest: 'best', littler_: 'less', manyer: 'more',
  childs: 'children', mans: 'men', womans: 'women', foots: 'feet', tooths: 'teeth', mouses_: 'mice', persons_: 'people', sheeps: 'sheep',
  fishs: 'fish', informations: 'information', advices: 'advice', furnitures: 'furniture', equipments: 'equipment', luggages: 'luggage',
};
for (const k of Object.keys(OVERREGULAR)) if (k.endsWith('_')) delete OVERREGULAR[k];
/** Contractions written without their apostrophe that are not English words on their own. */
const NO_APOSTROPHE: Record<string, string> = {
  dont: "don't", doesnt: "doesn't", didnt: "didn't", isnt: "isn't", arent: "aren't", wasnt: "wasn't", werent: "weren't", havent: "haven't",
  hasnt: "hasn't", hadnt: "hadn't", wouldnt: "wouldn't", shouldnt: "shouldn't", couldnt: "couldn't", mustnt: "mustn't", neednt: "needn't",
  youre: "you're", theyre: "they're", thats: "that's", whats: "what's", theres: "there's", wheres: "where's", ive: "I've", youve: "you've",
  weve: "we've", theyve: "they've", youll: "you'll", theyll: "they'll", im: "I'm", youd: "you'd", theyd: "they'd", shouldve: "should've",
  wouldve: "would've", couldve: "could've", hes: "he's", shes: "she's", wont_: "won't", cant_: "can't", aint: "isn't",
};
for (const k of Object.keys(NO_APOSTROPHE)) if (k.endsWith('_')) delete NO_APOSTROPHE[k];

/** Countable nouns and their plurals, for "three chair" and "many reason". */
const COUNTABLE: Record<string, string> = {
  chair: 'chairs', table: 'tables', reason: 'reasons', child: 'children', person: 'people', man: 'men', woman: 'women', minute: 'minutes',
  hour: 'hours', day: 'days', week: 'weeks', month: 'months', year: 'years', room: 'rooms', item: 'items', page: 'pages', book: 'books',
  car: 'cars', van: 'vans', house: 'houses', job: 'jobs', door: 'doors', window: 'windows', socket: 'sockets', light: 'lights', switch: 'switches',
  pipe: 'pipes', tap: 'taps', radiator: 'radiators', boiler: 'boilers', invoice: 'invoices', quote: 'quotes', customer: 'customers',
  client: 'clients', friend: 'friends', student: 'students', teacher: 'teachers', worker: 'workers', employee: 'employees', member: 'members',
  question: 'questions', problem: 'problems', idea: 'ideas', option: 'options', step: 'steps', thing: 'things', time: 'times', box: 'boxes',
  bag: 'bags', bottle: 'bottles', cup: 'cups', glass: 'glasses', plate: 'plates', apple: 'apples', egg: 'eggs', key: 'keys', phone: 'phones',
  computer: 'computers', laptop: 'laptops', file: 'files', letter: 'letters', email: 'emails', message: 'messages', photo: 'photos',
  picture: 'pictures', mile: 'miles', metre: 'metres', meter: 'meters', kilometre: 'kilometres', kilometer: 'kilometers', pound: 'pounds',
  dollar: 'dollars', euro: 'euros', foot: 'feet', tooth: 'teeth', mouse: 'mice', dog: 'dogs', cat: 'cats', sister: 'sisters', brother: 'brothers',
  son: 'sons', daughter: 'daughters', bedroom: 'bedrooms', bathroom: 'bathrooms', floor: 'floors', wall: 'walls', site: 'sites', visit: 'visits',
  mistake: 'mistakes', error: 'errors', country: 'countries', city: 'cities', company: 'companies', language: 'languages', game: 'games',
};
const NUMBER_WORDS = new Set(['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'fifteen', 'twenty', 'thirty', 'forty', 'fifty', 'hundred', 'several', 'many', 'few', 'these', 'those', 'both', 'various', 'numerous']);
/** Words after a noun that show the noun phrase has ended (so "five minute walk" is left alone). */
const PHRASE_END = new Set(['ago', 'later', 'earlier', 'outside', 'inside', 'away', 'long', 'left', 'each', 'altogether', 'now', 'today', 'yesterday', 'tomorrow', 'here', 'there', 'to', 'for', 'at', 'in', 'on', 'of', 'with', 'and', 'or', 'but', 'from', 'before', 'after', 'by', 'that', 'which', 'who', 'are', 'were', 'have', 'had']);

/** Nouns for people's jobs and roles, for "she is engineer". */
const ROLES = new Set(['engineer', 'electrician', 'plumber', 'doctor', 'nurse', 'teacher', 'student', 'lawyer', 'solicitor', 'accountant', 'manager',
  'builder', 'architect', 'designer', 'developer', 'programmer', 'carpenter', 'joiner', 'driver', 'chef', 'cook', 'artist', 'writer', 'journalist',
  'scientist', 'surveyor', 'decorator', 'painter', 'mechanic', 'pilot', 'farmer', 'dentist', 'pharmacist', 'police officer', 'officer', 'cleaner',
  'consultant', 'director', 'secretary', 'receptionist', 'assistant', 'apprentice', 'tradesman', 'gardener', 'roofer', 'tiler', 'plasterer',
  'student', 'graduate', 'volunteer', 'owner', 'employee', 'actor', 'singer', 'musician', 'photographer', 'translator', 'technician']);
/** Nouns that take no "a"/"an": "a advice" → "advice". */
const UNCOUNTABLE = new Set(['advice', 'information', 'furniture', 'equipment', 'luggage', 'baggage', 'evidence', 'feedback', 'research',
  'knowledge', 'homework', 'machinery', 'traffic', 'progress', 'software', 'hardware', 'clothing', 'jewellery', 'jewelry', 'rubbish', 'garbage', 'news']);
/** People nouns for "my fathers car" → "my father's car". */
const PEOPLE = new Set(['father', 'mother', 'brother', 'sister', 'friend', 'wife', 'husband', 'son', 'daughter', 'boss', 'client', 'customer',
  'neighbour', 'neighbor', 'uncle', 'aunt', 'cousin', 'partner', 'grandmother', 'grandfather', 'teacher', 'doctor', 'landlord', 'manager',
  'colleague', 'dad', 'mum', 'mom', 'nan', 'baby', 'parent', 'company', 'child']);
const IRREGULAR_PLURAL_POSSESSIVE: Record<string, string> = { childrens: "children's", womens: "women's", mens: "men's", peoples: "people's" };
/** Nouns that are owned, for "it's paw" → "its paw". */
const OWNED = new Set(['paw', 'paws', 'tail', 'collar', 'head', 'leg', 'legs', 'wing', 'wings', 'name', 'owner', 'owners', 'value', 'price',
  'colour', 'color', 'shape', 'size', 'roof', 'door', 'doors', 'lid', 'battery', 'screen', 'engine', 'purpose', 'own', 'surface', 'handle',
  'base', 'eyes', 'ears', 'nest', 'fur', 'feathers', 'leaves', 'branches', 'contents', 'meaning', 'history', 'website', 'staff', 'members',
  'customers', 'origin', 'origins', 'weight', 'length', 'width', 'height', 'mouth', 'nose', 'teeth', 'claws', 'cage', 'bed', 'food', 'bowl']);
const LANGUAGES = new Set(['english', 'french', 'spanish', 'german', 'italian', 'portuguese', 'chinese', 'mandarin', 'cantonese', 'japanese',
  'arabic', 'russian', 'welsh', 'dutch', 'greek', 'turkish', 'hindi', 'urdu', 'punjabi', 'bengali', 'swahili', 'korean', 'vietnamese', 'irish',
  'gaelic', 'swedish', 'norwegian', 'danish', 'finnish', 'hungarian', 'romanian', 'ukrainian', 'czech', 'hebrew', 'persian', 'farsi', 'latin']);
const DAYS_MONTHS = new Set(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december']);
const SUBJ = new Set(['i', 'you', 'he', 'she', 'we', 'they']);
const OBJ_TO_SUBJ: Record<string, string> = { me: 'I', him: 'he', her: 'she', us: 'we', them: 'they' };
const NEGATIVES = new Set(["don't", "doesn't", "didn't", "can't", "cannot", "won't", "wouldn't", "couldn't", "shouldn't", "isn't", "aren't",
  "wasn't", "weren't", "haven't", "hasn't", "hadn't", 'not', 'never', "mustn't", "ain't"]);
const NEG_WORD: Record<string, string> = { no: 'any', nothing: 'anything', nobody: 'anybody', 'no-one': 'anyone', none: 'any', nowhere: 'anywhere', noone: 'anyone' };
const FREQUENCY = new Set(['always', 'never', 'often', 'usually', 'sometimes', 'rarely', 'seldom', 'also', 'just', 'still', 'already', 'normally', 'generally']);
const BE_FORMS: Record<string, true> = { am: true, is: true, are: true, was: true, were: true };
const WH = new Set(['what', 'where', 'when', 'why', 'how', 'who', 'which', 'whose']);
const DETS = new Set(['a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'some', 'any', 'every', 'each', 'no']);
/** Prepositions that go with a word: [words, wrong preposition, right one, condition on the next word]. */
const COLLOCATIONS: Array<{ words: RegExp; wrong: RegExp; right: string | ((next: Token | undefined) => string); skipNext?: RegExp }> = [
  { words: /^(?:married|engaged)$/, wrong: /^with$/, right: 'to', skipNext: /^(?:children|kids|\d+|two|three|four|a\s+family)$/ },
  { words: /^(?:depends?|depended|depending|dependent|reliant|rely|relies|relied|relying)$/, wrong: /^(?:of|from)$/, right: 'on' },
  { words: /^(?:interested|interest|interests)$/, wrong: /^(?:about|for|on)$/, right: 'in' },
  { words: /^(?:arrive|arrived|arrives|arriving)$/, wrong: /^to$/, right: (n) => (n && /^\p{Lu}/u.test(n.text) ? 'in' : 'at'), skipNext: /^(?:a|an)$/ },
  { words: /^(?:afraid|scared|frightened|terrified|proud|aware|capable|fond|tired|ashamed|jealous)$/, wrong: /^(?:from|about|for|on)$/, right: 'of', skipNext: /^(?:it|that)$/ },
  { words: /^(?:responsible)$/, wrong: /^(?:of|about)$/, right: 'for' },
  { words: /^(?:similar|identical)$/, wrong: /^with$/, right: 'to' },
  { words: /^(?:consist|consists|consisted|consisting)$/, wrong: /^(?:from|by)$/, right: 'of' },
  { words: /^(?:participate|participated|participates|participating)$/, wrong: /^(?:to|at)$/, right: 'in' },
  { words: /^(?:insist|insisted|insists|insisting)$/, wrong: /^(?:to|for)$/, right: 'on', skipNext: /^(?:that)$/ },
  { words: /^(?:congratulate|congratulated|congratulations)$/, wrong: /^for$/, right: 'on' },
  { words: /^(?:comply|complied|complies|complying|compliance)$/, wrong: /^to$/, right: 'with' },
  { words: /^(?:satisfied|pleased|bored|fed)$/, wrong: /^(?:from|of)$/, right: 'with', skipNext: /^up$/ },
  { words: /^(?:different)$/, wrong: /^of$/, right: 'from' },
];

// ---------------------------------------------------------------- rules

type Add = (from: Token, to: Token, suggestion: string, message: string, rule: string, kind?: WritingIssueKind) => void;
type Rule = (t: Token[], add: Add, text: string) => void;
const cap = (like: string, word: string) => (/^\p{Lu}/u.test(like) ? word.charAt(0).toUpperCase() + word.slice(1) : word);
const word = (t: Token | undefined) => !!t && t.tag !== 'PUNCT';
const isEnd = (t: Token | undefined) => !t || t.tag === 'PUNCT';
/** A finite verb: one that can be a sentence's main verb ("was", "lives", "called", "paid"). */
const finite = (x: Token | undefined) => !!x && (x.tag === 'VERB_PAST' || x.tag === 'VERB_S' || x.tag === 'MODAL'
  || ['is', 'are', 'was', 'were', 'am', 'has', 'have', 'had', 'do', 'does', 'did'].includes(x.lower) || PAST.has(x.lower)
  || (x.tag === 'WORD' && /[^e]ed$|ied$/.test(x.lower) && x.lower.length > 4) || /n't$/.test(x.lower));
/** Looks like a verb of some kind (so it isn't taken for a noun). */
const verbish = (x: Token | undefined) => !!x && (finite(x) || x.tag === 'VERB_BASE' || x.tag === 'VERB_ING' || x.tag === 'VERB_PART' || VERBS.has(x.lower) || PARTICIPLE.has(x.lower) || /(?:ed|ing)$/.test(x.lower));
const lowerCase = (x: Token) => /^\p{Ll}/u.test(x.text);
const singularNoun = (x: Token | undefined) => !!x && x.tag === 'WORD' && lowerCase(x) && !/(?:s|ly|ing|ed)$/.test(x.lower) && x.lower.length > 2 && !verbish(x);
const COLLECTIVE = new Set(['police', 'staff', 'team', 'people', 'family', 'government', 'crew', 'committee', 'public', 'cattle', 'management', 'board', 'majority', 'council', 'audience', 'class', 'group', 'company', 'firm', 'jury', 'band', 'media', 'press', 'youth', 'clergy', 'elderly', 'poor', 'rich', 'young', 'british', 'french', 'english', 'chinese', 'japanese', 'swiss']);

const RULES: Rule[] = [
  // Subject–verb agreement at the start of a sentence: "The manager want the report" → "wants".
  (t, add) => {
    const d = t[0], n = t[1], v = t[2];
    if (!d || !n || !v || !['the', 'this', 'that', 'my', 'your', 'his', 'her', 'our', 'their', 'every', 'each'].includes(d.lower)) return;
    if (!singularNoun(n) || COLLECTIVE.has(n.lower) || v.tag !== 'VERB_BASE' || !COMMON_VERBS.has(v.lower) || ['be', 'let', 'have', 'do'].includes(v.lower)) return;
    const after = t[3];
    if (!after || !(DETS.has(after.lower) || after.lower === 'to' || after.tag === 'PRON_OBJ')) return;
    add(v, v, thirdPerson(v.lower), `“${d.text} ${n.text}” is one person or thing, so the verb is “${thirdPerson(v.lower)}”.`, 'agreement-singular-subject');
  },
  // "The results of the survey shows" → "show": a plural noun before "of …" decides the verb.
  (t, add) => {
    if (t[0]?.lower !== 'the' || !t[1] || t[2]?.lower !== 'of') return;
    const head = t[1];
    if (!(head.tag === 'WORD' && /[^su'’]s$/.test(head.lower) && head.lower.length > 3 && !/(?:ss|us|is|ics|news|series|species|ness)$/.test(head.lower))) return;
    for (let i = 3; i < Math.min(t.length, 8); i += 1) {
      const v = t[i];
      if (v.tag === 'PUNCT' || v.tag === 'CONJ' || v.tag === 'SUBORD') return;
      if (v.tag !== 'VERB_S' || ['is', 'has', 'was'].includes(v.lower)) continue;
      const base = [...COMMON_VERBS].find((b) => thirdPerson(b) === v.lower);
      if (!base || isEnd(t[i + 1]) && false) return;
      if (!(DETS.has(t[i + 1]?.lower ?? '') || ['that', 'to', 'how', 'what', 'no', 'little', 'much'].includes(t[i + 1]?.lower ?? ''))) return;
      add(v, v, base, `The subject is “${t[0].text} ${head.text}” (plural), so the verb is “${base}”.`, 'agreement-of-phrase');
      return;
    }
  },
  // "My brother and my sister lives" → "live": two people joined by "and" take a plural verb.
  (t, add) => {
    if (t.length < 6 || !DETS.has(t[0].lower) || !singularNoun(t[1]) || t[2]?.lower !== 'and' || !DETS.has(t[3]?.lower ?? '') || !singularNoun(t[4])) return;
    const v = t[5];
    if (v.tag !== 'VERB_S' || ['is', 'has', 'was'].includes(v.lower)) return;
    const base = [...COMMON_VERBS].find((b) => thirdPerson(b) === v.lower);
    if (!base) return;
    add(v, v, base, `Two subjects joined by “and” take the plural verb “${base}”.`, 'agreement-compound');
  },
  // "three new chair" / "many reason" → plural.
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const q = t[i];
      const isNumber = NUMBER_WORDS.has(q.lower) || (/^\d+$/.test(q.lower) && +q.lower > 1 && +q.lower < 1000);
      if (!isNumber) continue;
      if (i > 0 && ['the', 'one', 'of', '£', '$', '€', '-'].includes(t[i - 1].lower)) continue; // "one of those days", "£40"
      let k = i + 1;
      if (t[k] && t[k].tag === 'WORD' && !COUNTABLE[t[k].lower] && /^(?:new|old|big|small|large|little|young|good|other|more|extra|different|separate|whole|full|empty|spare|nice|long|short)$/.test(t[k].lower)) k += 1;
      const n = t[k];
      if (!n || !COUNTABLE[n.lower] || !lowerCase(n)) continue;
      const next = t[k + 1];
      if (!(isEnd(next) || PHRASE_END.has(next!.lower))) continue;
      if (next && next.text === '-') continue;
      add(n, n, COUNTABLE[n.lower], `After “${q.text}”, use the plural “${COUNTABLE[n.lower]}”.`, 'plural-after-number');
    }
  },
  // "She is engineer" → "an engineer"; "a advice" → "advice".
  (t, add) => {
    for (let i = 1; i + 1 < t.length; i += 1) {
      const be = t[i], n = t[i + 1];
      if (!BE_FORMS[be.lower] || !t[i - 1] || !['i', 'he', 'she', 'you', 'it'].includes(t[i - 1].lower) || !ROLES.has(n.lower) || !lowerCase(n)) continue;
      const next = t[i + 2];
      if (next && !(next.tag === 'PUNCT' || next.tag === 'PREP' || next.lower === 'and') || next?.text === '-') continue;
      const article = /^[aeiou]/.test(n.lower) ? 'an' : 'a';
      add(n, n, `${article} ${n.text}`, `A job or role needs “${article}” in front: “${article} ${n.text}”.`, 'article-role');
    }
    for (let i = 0; i + 1 < t.length; i += 1) {
      if (!['a', 'an'].includes(t[i].lower) || !UNCOUNTABLE.has(t[i + 1].lower)) continue;
      if (t[i + 1].lower === 'news' && t[i + 2]?.lower !== '.' && word(t[i + 2])) continue; // "a news story"
      if (word(t[i + 2]) && !['about', 'on', 'for', 'from', 'to', 'that', 'and', 'in', 'of', 'with'].includes(t[i + 2].lower)) continue; // "a research project"
      add(t[i], t[i + 1], cap(t[i].text, t[i + 1].text), `“${t[i + 1].text}” has no plural, so it takes no “${t[i].text}”. Write “${t[i + 1].text}”, or “some ${t[i + 1].text}”, “a piece of ${t[i + 1].text}”.`, 'article-uncountable');
    }
  },
  // "Yesterday I go" / "Last week she call" / "Two years ago we move" → past tense.
  (t, add) => {
    let i: number;
    if (t[0]?.lower === 'yesterday') i = 1;
    else if (t[0]?.lower === 'last' && /^(?:week|month|year|night|time|summer|winter|spring|autumn|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.test(t[1]?.lower ?? '')) i = 2;
    else if (t[2]?.lower === 'ago' && (NUMBER_WORDS.has(t[0]?.lower ?? '') || /^(?:a|an|\d+)$/.test(t[0]?.lower ?? ''))) i = 3;
    else return;
    if (t[i]?.text === ',') i += 1;
    const s = t[i], v = t[i + 1];
    if (!s || !v || !SUBJ.has(s.lower) || !(v.tag === 'VERB_BASE' || VERBS.has(v.lower)) || v.tag === 'VERB_PAST' || PAST.has(v.lower)) return;
    if (['will', 'can', 'must'].includes(v.lower)) return;
    const past = pastOf(v.lower);
    if (!past) return;
    add(v, v, past, `This happened in the past, so use “${past}”.`, 'tense-past-time');
  },
  // "was froze" → "was frozen" (a passive needs the past participle).
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const be = t[i], v = t[i + 1];
      if (!['was', 'were', 'been', 'be', 'is', 'are', 'being'].includes(be.lower) || v.tag !== 'VERB_PAST') continue;
      if (['broke', 'came', 'went', 'ran'].includes(v.lower)) continue; // "I was broke"
      const base = PAST.get(v.lower)!;
      const part = BASE.get(base)![1];
      if (part === v.lower) continue;
      add(v, v, part, `After “${be.text}”, use the past participle “${part}”.`, 'passive-participle');
    }
  },
  // "should to check" → "should check"; "can speaks" is handled by the sentence rules, "might comes" here.
  (t, add) => {
    for (let i = 0; i + 2 < t.length; i += 1) {
      const m = t[i];
      if (!['should', 'must', 'can', 'could', 'might', 'may', 'will', 'would', 'shall'].includes(m.lower)) continue;
      if (t[i + 1].lower === 'to' && (VERBS.has(t[i + 2].lower) || t[i + 2].tag === 'VERB_BASE')) {
        add(t[i + 1], t[i + 2], t[i + 2].text, `After “${m.text}”, the verb follows directly, without “to”.`, 'modal-to');
      }
      const v = t[i + 1];
      if (v.tag === 'VERB_S' && !['is', 'has', 'does', 'was'].includes(v.lower)) {
        const base = [...COMMON_VERBS].find((b) => thirdPerson(b) === v.lower);
        if (base && (i === 0 || t[i - 1].tag !== 'DET')) add(v, v, base, `After “${m.text}”, use the base form “${base}”.`, 'modal-base');
      }
    }
  },
  // Pronouns: "Him and his wife run" → "He"; "… their own laptop and they badge." → "their".
  (t, add) => {
    const first = t[0];
    if (first && OBJ_TO_SUBJ[first.lower] && first.lower !== 'me' && t[1]?.lower === 'and') {
      const verbAt = t.findIndex((x, k) => k > 2 && k < 8 && (x.tag === 'VERB_BASE' || x.tag === 'VERB_PAST' || x.tag === 'VERB_PART' || finite(x)));
      if (verbAt > 0 && !t.slice(2, verbAt).some((x) => x.tag === 'PREP' || x.tag === 'PUNCT')) {
        add(first, first, cap(first.text, OBJ_TO_SUBJ[first.lower]), `As the subject, use “${OBJ_TO_SUBJ[first.lower]}”, not “${first.text}”.`, 'pronoun-subject');
      }
    }
    for (let i = 2; i + 1 < t.length; i += 1) {
      if (t[i].lower !== 'they' || t[i - 1].lower !== 'and' || !t.slice(0, i).some((x) => x.lower === 'their')) continue;
      const n = t[i + 1];
      if (!singularNoun(n) && !(n.tag === 'WORD' && /[^s]s$/.test(n.lower) && !verbish(n))) continue;
      if (!isEnd(t[i + 2])) continue;
      add(t[i], t[i], 'their', 'For belonging use “their”; “they” is the subject.', 'pronoun-their');
    }
  },
  // Prepositions that belong with a word: "married with" → "married to", "depends of" → "depends on".
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      for (const c of COLLOCATIONS) {
        if (!c.words.test(t[i].lower) || !c.wrong.test(t[i + 1].lower)) continue;
        const next = t[i + 2];
        if (c.skipNext && next && c.skipNext.test(next.lower)) continue;
        const right = typeof c.right === 'function' ? c.right(next) : c.right;
        add(t[i + 1], t[i + 1], right, `With “${t[i].text}”, the preposition is “${right}”.`, 'preposition-collocation');
      }
    }
  },
  // Fragments: "Because the boiler was broken." on its own is half a sentence.
  (t, add, text) => {
    const first = t[0], last = t[t.length - 1];
    if (!first || !last || last.text !== '.' || t.length < 4 || t.some((x) => x.text === ',' || x.text === ';' || x.text === ':')) return;
    const fromStart = text.slice(0, first.start).trimEnd();
    if (fromStart && !/[.!?]$/.test(fromStart)) return; // mid-line: not a sentence start
    if (first.lower === 'which' && t[1]?.lower === 'is' && t[2]?.lower === 'why') {
      add(first, first, 'That', 'A sentence can’t start with “Which is why”: write “That is why”, or join it to the sentence before.', 'fragment-which');
    }
  },
  // Run-on: "I finished the wiring I tested every socket." Two sentences with nothing between.
  (t, add) => {
    if (!t[0] || !(SUBJ.has(t[0].lower) || (DETS.has(t[0].lower) && word(t[1])))) return;
    if (t.some((x) => x.tag === 'SUBORD' || x.tag === 'CONJ' || x.text === ',' || x.text === ';' || ['that', 'which', 'who', 'whom', 'whose', 'where', 'when'].includes(x.lower))) return;
    const firstVerb = t.findIndex((x) => finite(x));
    if (firstVerb < 0 || firstVerb > 3) return;
    for (let i = firstVerb + 1; i + 2 < t.length; i += 1) {
      const x = t[i], s = t[i + 1], v = t[i + 2];
      if (!['i', 'he', 'she', 'we', 'they'].includes(s.lower) || !finite(v)) continue;
      const particle = ['down', 'up', 'out', 'off', 'away', 'back', 'home', 'today', 'yesterday', 'now', 'again', 'there', 'here', 'later', 'early', 'late', 'quickly'].includes(x.lower);
      if (WH.has(x.lower) || ['if', 'whether', 'than', 'because', 'so', 'as', 'what', 'ago'].includes(x.lower)) continue; // "I don't know why I chose her"
      const noun = ((x.tag === 'WORD' && !verbish(x)) || (/ing$/.test(x.lower) && DETS.has(t[i - 1].lower))) && !['day', 'time', 'moment', 'year', 'week', 'night', 'way', 'reason', 'place', 'one', 'thing', 'things', 'person', 'people', 'man', 'woman'].includes(x.lower);
      if (!particle && !noun) continue;
      const objectFilled = DETS.has(t[i + 3]?.lower ?? '') || t[i + 3]?.tag === 'PRON_OBJ' || t[i + 3]?.tag === 'POSS';
      if (!particle && !objectFilled) continue; // "the wiring I tested was fine" is one sentence
      if (t[t.length - 2]?.tag === 'PREP') continue; // "the man I gave the book to"
      add(x, s, `${x.text}. ${cap('X', s.lower === 'i' ? 'I' : s.lower)}`, 'Two sentences run together here. End the first with a full stop (or add “and”).', 'run-on', 'punctuation');
      return;
    }
  },
  // Comma splice: "It was raining, we stayed inside." (wider than the sentence rule's verb list).
  (t, add) => {
    const commas = t.filter((x) => x.text === ',');
    if (commas.length !== 1 || !t[0] || t[0].tag === 'SUBORD' || t.some((x) => x.tag === 'SUBORD' || x.tag === 'CONJ' || ['which', 'who', 'where', 'when', 'that'].includes(x.lower))) return;
    if (!(SUBJ.has(t[0].lower) || t[0].lower === 'it' || DETS.has(t[0].lower))) return;
    const c = t.indexOf(commas[0]);
    if (c < 2 || !t.slice(1, c).some(finite)) return;
    const s = t[c + 1], v = t[c + 2];
    if (!s || !v || !['i', 'he', 'she', 'we', 'they', 'it'].includes(s.lower) || !finite(v)) return;
    if (/ly$/.test(t[c - 1].lower) || ['yes', 'no', 'please', 'thanks', 'however', 'indeed', 'instead', 'meanwhile', 'too', 'though'].includes(t[c - 1].lower)) return;
    add(commas[0], commas[0], ';', 'Two complete sentences are joined by only a comma. Use a full stop, a semicolon or a joining word (“and”, “so”).', 'comma-splice-clause', 'punctuation');
  },
  // Apostrophes: "We sell apple's and pear's" / "three car's" → plurals.
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const q = t[i], n = t[i + 1];
      if (!/^\p{Ll}+['’]s$/u.test(n.text) || n.lower.length < 5) continue;
      const trigger = NUMBER_WORDS.has(q.lower) || /^\d+$/.test(q.lower) || ['sell', 'sells', 'sold', 'selling', 'buy', 'buys', 'bought', 'stock', 'stocks', 'some', 'all', 'lots'].includes(q.lower);
      if (!trigger) continue;
      const after = t[i + 2];
      if (after && !(after.tag === 'PUNCT' || after.tag === 'PREP' || after.tag === 'CONJ')) continue; // "the dog's bowl" style: owner + thing
      const stem = n.text.replace(/['’]s$/, '');
      let to = n, fix = `${stem}s`;
      // "apple's and pear's" → both at once
      const other = t[i + 3];
      if (after?.lower === 'and' && other && /^\p{Ll}+['’]s$/u.test(other.text) && isEnd(t[i + 4])) { to = other; fix = `${stem}s and ${other.text.replace(/['’]s$/, '')}s`; }
      add(n, to, fix, 'A plural takes no apostrophe: write “apples”, not “apple’s”.', 'apostrophe-plural');
      return;
    }
  },
  // Possessives without an apostrophe: "my fathers car" → "my father's car"; "the childrens toys" → "children's".
  (t, add) => {
    for (let i = 0; i + 2 < t.length; i += 1) {
      const d = t[i], n = t[i + 1], thing = t[i + 2];
      if (!DETS.has(d.lower) || ['a', 'an', 'these', 'those', 'some', 'any', 'no', 'every', 'each'].includes(d.lower)) continue;
      const irregular = IRREGULAR_PLURAL_POSSESSIVE[n.lower];
      const stem = n.lower.endsWith('s') ? n.lower.slice(0, -1) : '';
      if (!irregular && !PEOPLE.has(stem)) continue;
      if (!singularNoun(thing) && !(thing.tag === 'WORD' && /s$/.test(thing.lower) && !verbish(thing))) continue;
      if (verbish(thing) || thing.tag !== 'WORD' || !lowerCase(thing)) continue;
      const fix = irregular ?? `${n.text.slice(0, -1)}'s`;
      const alt = irregular ? [] : [`${n.text}'`];
      add(n, n, [fix, ...alt].join('\u0000'), `To show belonging, add an apostrophe: “${fix}”${alt.length ? ` (one person) or “${alt[0]}” (more than one)` : ''}.`, 'possessive-apostrophe');
    }
  },
  // Capitals: the first word of a sentence, and languages after "speak", "in", "learn".
  (t, add, text) => {
    const first = t[0];
    if (first && /^\p{Ll}+$/u.test(first.text) && first.text.length > 1) {
      const before = text.slice(0, first.start).trimEnd();
      const prevWord = /(\S+)$/.exec(before)?.[1] ?? '';
      const startOfText = before === '' || /\n\s*$/.test(text.slice(0, first.start));
      const afterFullStop = /[.!?]$/.test(before) && !/^(?:e\.g\.|i\.e\.|etc\.|vs\.|approx\.|no\.|cf\.|p\.|pp\.|\p{L}\.)$/iu.test(prevWord) && !/\.\.$/.test(before) && /\p{L}{3,}[.!?]$|\d[.!?]$|[)”"'][.!?]$/u.test(prevWord);
      if ((startOfText || afterFullStop) && !/[@/\\_]/.test(text.slice(first.start, first.end + 1))) {
        add(first, first, first.text.charAt(0).toUpperCase() + first.text.slice(1), 'Start a sentence with a capital letter.', 'capital-sentence-start');
      }
    }
    for (let i = 1; i < t.length; i += 1) {
      const w = t[i];
      if (!/^\p{Ll}/u.test(w.text)) continue;
      const before = t[i - 1].lower;
      if (LANGUAGES.has(w.lower) && ['speak', 'speaks', 'spoke', 'speaking', 'learn', 'learns', 'learnt', 'learned', 'learning', 'study', 'studies', 'studying', 'in', 'into', 'teach', 'teaches', 'fluent', 'native'].includes(before)
        && !(before === 'in' && w.lower === 'english' && false)) {
        if (word(t[i + 1]) && !['and', 'or', 'but', 'too', 'well', 'fluently', 'very', 'at', 'to', 'with', 'for', 'as', 'every', 'every'].includes(t[i + 1].lower)) continue; // "french fries", "in french toast"
        add(w, w, w.text.charAt(0).toUpperCase() + w.text.slice(1), 'Names of languages take a capital letter.', 'capital-language');
      } else if (DAYS_MONTHS.has(w.lower)) {
        add(w, w, w.text.charAt(0).toUpperCase() + w.text.slice(1), 'Days and months take a capital letter.', 'capital-day-month', 'spelling');
      }
    }
  },
  // A question ending in a full stop: "What time does the shop open." → "?".
  (t, add) => {
    const last = t[t.length - 1];
    if (!last || last.text !== '.' || t.length < 4 || t.some((x) => x.text === ',')) return;
    const first = t[0].lower;
    let question = false;
    if (WH.has(first)) {
      const k = ['is', 'are', 'was', 'were', 'do', 'does', 'did', 'can', 'could', 'will', 'would', 'should', 'has', 'have'].includes(t[1].lower) ? 1
        : (t[1].tag === 'WORD' && ['is', 'are', 'was', 'were', 'do', 'does', 'did', 'can', 'could', 'will', 'would', 'should'].includes(t[2]?.lower ?? '') ? 2 : -1);
      if (k > 0) {
        const subject = t[k + 1];
        const laterVerb = t.slice(k + 2, -1).some((x) => ['is', 'are', 'was', 'were', 'has', 'have'].includes(x.lower) || x.tag === 'VERB_S' || x.tag === 'VERB_PAST');
        question = !!subject && (subject.tag === 'PRON_SUBJ' || DETS.has(subject.lower) || subject.tag === 'POSS' || (subject.tag === 'WORD' && k === 1 && false)) && !laterVerb;
      }
    } else if (['do', 'does', 'did', 'is', 'are', 'can', 'could', 'would', 'will', 'should', 'was', 'were'].includes(first) && /^\p{Lu}/u.test(t[0].text)) {
      question = t[1].tag === 'PRON_SUBJ' && t[1].lower !== 'i' || (first !== 'do' && first !== 'will' && DETS.has(t[1].lower) && t[1].lower !== 'no');
      if (first === 'will' && t[1].lower === 'you') question = false; // "Will you please close the door." is a polite request
    }
    if (!question) return;
    add(last, last, '?', 'This is a question, so end it with a question mark.', 'question-mark', 'punctuation');
  },
  // Word order: "I always am" → "I am always"; "drives very carefully her car" → "drives her car very carefully";
  // "tell me where is the station" → "where the station is".
  (t, add) => {
    for (let i = 0; i + 2 < t.length; i += 1) {
      if (SUBJ.has(t[i].lower) && FREQUENCY.has(t[i + 1].lower) && BE_FORMS[t[i + 2].lower]) {
        add(t[i + 1], t[i + 2], `${t[i + 2].text} ${t[i + 1].text}`, `Put “${t[i + 1].text}” after “${t[i + 2].text}”: “${t[i].text} ${t[i + 2].text} ${t[i + 1].text}”.`, 'word-order-adverb-be');
      }
    }
    for (let i = 1; i + 3 < t.length; i += 1) {
      const v = t[i];
      if (!(v.tag === 'VERB_S' || v.tag === 'VERB_PAST' || (t[i - 1].tag === 'PRON_SUBJ' && (v.tag === 'VERB_BASE' || PAST.has(v.lower))))) continue;
      let a = i + 1;
      const intensifier = ['very', 'really', 'quite', 'too', 'so'].includes(t[a].lower);
      if (intensifier) a += 1;
      const adv = t[a];
      if (!adv || !/\p{L}{3,}ly$/u.test(adv.lower) || ['only', 'early', 'daily', 'weekly', 'monthly', 'family', 'likely', 'friendly', 'lovely', 'ugly', 'holy', 'supply', 'apply', 'reply', 'rely'].includes(adv.lower)) continue;
      const d = t[a + 1], n = t[a + 2];
      if (!d || !n || !(d.tag === 'POSS' || ['the', 'a', 'an', 'this', 'her'].includes(d.lower)) || n.tag !== 'WORD' || verbish(n) || !isEnd(t[a + 3])) continue;
      const adverb = t.slice(i + 1, a + 1).map((x) => x.text).join(' ');
      add(t[i + 1], n, `${d.text} ${n.text} ${adverb}`, `Put the object straight after the verb: “${v.text} ${d.text} ${n.text} ${adverb}”.`, 'word-order-adverb-object');
    }
    for (let i = 0; i + 4 < t.length; i += 1) {
      if (!['me', 'you', 'know', 'wonder', 'wondered', 'ask', 'asked', 'idea', 'sure', 'remember', 'forgot', 'understand'].includes(t[i].lower)) continue;
      const w = t[i + 1], be = t[i + 2];
      if (!['where', 'what', 'when', 'why', 'how', 'who'].includes(w.lower) || !BE_FORMS[be.lower]) continue;
      let e = i + 3;
      if (!DETS.has(t[e]?.lower ?? '')) continue;
      e += 1;
      while (t[e] && t[e].tag === 'WORD' && !verbish(t[e])) e += 1;
      if (e === i + 4 || !isEnd(t[e])) continue;
      const subject = t.slice(i + 3, e).map((x) => x.text).join(' ');
      add(be, t[e - 1], `${subject} ${be.text}`, `Inside a sentence, a question keeps statement order: “${w.text} ${subject} ${be.text}”.`, 'word-order-embedded-question');
    }
  },
  // "She is work on the report" → "working"; "I am agree" is handled by the sentence rules.
  (t, add) => {
    for (let i = 1; i + 1 < t.length; i += 1) {
      const s = t[i - 1], be = t[i], v = t[i + 1];
      if (!SUBJ.has(s.lower) || !BE_FORMS[be.lower] || !VERBS.has(v.lower) || ALSO_NOUN_OR_ADJ.has(v.lower) && !['work', 'call', 'look', 'move', 'start', 'talk', 'walk', 'try', 'wait', 'plan', 'study', 'travel', 'cook', 'watch', 'help', 'use'].includes(v.lower)) continue;
      if (['be', 'agree', 'mean', 'like', 'love', 'hate', 'need', 'want', 'know', 'seem', 'believe', 'understand', 'live', 'open', 'close', 'free'].includes(v.lower)) continue;
      const next = t[i + 2];
      if (!next || !(next.tag === 'PREP' || DETS.has(next.lower) || next.tag === 'PRON_OBJ' || next.text === '.' || ['hard', 'late', 'now', 'today', 'tomorrow', 'home', 'here', 'there', 'again'].includes(next.lower))) continue;
      if (v.lower === 'work' && next.tag !== 'PREP' && !['hard', 'late', 'today', 'now', 'tomorrow', 'from', 'here', 'there'].includes(next.lower)) continue;
      add(v, v, ingOf(v.lower), `After “${be.text}”, use “${ingOf(v.lower)}”.`, 'progressive-ing');
    }
  },
  // Confused words in context.
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      const a = t[i], b = t[i + 1];
      if (['to', 'can', 'cannot', "can't", 'could', "couldn't", 'must', 'should', 'will', 'not', 'just'].includes(a.lower) && b.lower === 'breath' && !(a.lower === 'to' && DETS.has(t[i - 1]?.lower ?? ''))) {
        add(b, b, 'breathe', '“Breathe” is the verb; “breath” is the noun.', 'confused-breathe');
      }
      if (['to', 'will', 'can', 'could', 'would', 'should', 'i', 'we', 'they', "i'd", "we'd"].includes(a.lower) && b.lower === 'advice'
        && ['you', 'him', 'her', 'them', 'us', 'me', 'that', 'on', 'against', 'all', 'everyone', 'people', 'customers', 'clients'].includes(t[i + 2]?.lower ?? '')) {
        add(b, b, 'advise', '“Advise” is the verb; “advice” is the noun.', 'confused-advise');
      }
      if (b.lower === 'weather' && t[i + 2]?.lower === 'or' && ['not', 'no'].includes(t[i + 3]?.lower ?? '') || (a.text === ',' && b.lower === 'weather' && t[i + 2]?.lower === 'or')) {
        add(b, b, cap(b.text, 'whether'), '“Whether” introduces a choice; “weather” is rain and sun.', 'confused-whether');
      }
      if (['to', 'will', "won't", 'not', 'never', "don't", "didn't", 'might', 'could'].includes(a.lower) && b.lower === 'loose' && ['some', 'any', 'all', 'more', 'less', 'their', 'our', 'the'].includes(t[i + 2]?.lower ?? '')) {
        add(b, b, 'lose', 'To mislay or be defeated is “lose”; “loose” means not tight.', 'confused-lose');
      }
      // "I would like to here" → "hear".
      if (['to', 'can', "can't", 'could', "couldn't", 'cannot', 'will'].includes(a.lower) && b.lower === 'here' && ['your', 'you', 'from', 'about', 'that', 'the', 'it', 'him', 'her', 'them', 'what', 'more', 'back'].includes(t[i + 2]?.lower ?? '')) {
        add(b, b, 'hear', '“Hear” is listening; “here” is a place.', 'homophone-hear');
      }
      // "Please right your name" → "write".
      if (['please', 'to', 'can', 'could', 'will', 'should', 'must', 'i', 'we', 'you'].includes(a.lower) && b.lower === 'right'
        && (DETS.has(t[i + 2]?.lower ?? '')) && /^(?:name|names|address|details|email|letter|report|essay|note|number|story|book|message|review|answer|answers|article|code|list|cheque|signature|postcode)$/.test(t[i + 3]?.lower ?? '')) {
        add(b, b, cap(b.text, 'write'), '“Write” is putting words down; “right” means correct.', 'homophone-write');
      }
      // "We past the shop" → "passed".
      if (SUBJ.has(a.lower) && b.lower === 'past' && (DETS.has(t[i + 2]?.lower ?? '') || ['it', 'them', 'him', 'her'].includes(t[i + 2]?.lower ?? ''))) {
        add(b, b, 'passed', 'The verb is “passed”; “past” is time gone by or “beyond”.', 'homophone-passed');
      }
      // "hurt it's paw" → "its paw".
      if ((a.lower === "it's" || a.text === 'it’s') && OWNED.has(b.lower) && i > 0 && (isEnd(t[i + 2]) || t[i + 2].tag === 'PREP' || t[i + 2].lower === 'and')) {
        if (b.lower === 'own' || !['time', 'fine', 'true'].includes(b.lower)) add(a, a, 'its', '“Its” (no apostrophe) shows belonging; “it’s” means “it is”.', 'homophone-its');
      }
    }
  },
  // Double negatives: "don't need no help" → "any help"; "can't hardly" → "can hardly".
  (t, add) => {
    for (let i = 0; i + 1 < t.length; i += 1) {
      if (!NEGATIVES.has(t[i].lower.replace('’', "'"))) continue;
      if (['hardly', 'barely', 'scarcely'].includes(t[i + 1].lower) && /n't$/.test(t[i].lower)) {
        const positive = t[i].lower.replace("n't", '').replace(/^ca$/, 'can').replace(/^wo$/, 'will').replace(/^ai$/, 'am');
        add(t[i], t[i], cap(t[i].text, positive), `“${t[i + 1].text}” is already negative, so use “${positive}”.`, 'double-negative-hardly');
        continue;
      }
      for (let k = i + 1; k < Math.min(t.length, i + 5); k += 1) {
        const x = t[k];
        if (x.tag === 'PUNCT' || x.tag === 'CONJ' || x.tag === 'SUBORD') break;
        if (!NEG_WORD[x.lower]) continue;
        if (x.lower === 'no' && (isEnd(t[k + 1]) || ['to', 'one', 'longer', 'more', 'less', 'doubt', 'matter', 'way', 'idea'].includes(t[k + 1].lower))) break; // "can't say no", "no longer"
        if (['say', 'says', 'said', 'take', 'took'].includes(t[k - 1].lower) && x.lower === 'no') break;
        add(x, x, cap(x.text, NEG_WORD[x.lower]), `“${t[i].text}” is already negative, so use “${NEG_WORD[x.lower]}”.`, 'double-negative');
        break;
      }
    }
  },
  // Conditionals: "If he will call" → "If he calls"; "If I was you" → "If I were you".
  (t, add) => {
    for (let i = 0; i + 3 < t.length; i += 1) {
      if (t[i].lower !== 'if') continue;
      const s = t[i + 1], w = t[i + 2], v = t[i + 3];
      if (SUBJ.has(s.lower) && w.lower === 'will' && VERBS.has(v.lower) && !['excuse', 'allow', 'permit', 'help', 'agree', 'be'].includes(v.lower)) {
        const present = ['he', 'she'].includes(s.lower) ? thirdPerson(v.lower) : v.lower;
        add(w, v, present, `After “if”, use the present tense for the future: “if ${s.text} ${present}”.`, 'conditional-will');
      }
      if (['i', 'he', 'she'].includes(s.lower) && w.lower === 'was' && ['you', 'him', 'her', 'me'].includes(v.lower) && (isEnd(t[i + 4]) || t[i + 4].text === ',')) {
        add(w, w, 'were', 'In “if I were you”, use “were”.', 'conditional-were');
      }
    }
  },
];

/** Whole-word replacements for words that aren't English (overregular forms, contractions without apostrophes). */
function nonwordFindings(text: string, out: GrammarFinding[]): void {
  for (const m of text.matchAll(/(?<![\p{L}\p{N}'’-])(\p{L}+)(?![\p{L}\p{N}'’-])/gu)) {
    const raw = m[1];
    const lower = raw.toLowerCase();
    const offset = m.index ?? 0;
    let fix = OVERREGULAR[lower];
    let message = '';
    if (fix) message = `“${raw}” isn’t a standard English word. Did you mean “${fix}”?`;
    else if (NO_APOSTROPHE[lower] && !(lower === 'im' && raw !== 'im' && raw !== 'Im')) { fix = NO_APOSTROPHE[lower]; message = `“${raw}” needs an apostrophe: “${fix}”.`; }
    if (!fix) continue;
    if (/^\p{Lu}{2,}$/u.test(raw)) continue; // ACRONYMS
    const suggestion = fix.startsWith('I') ? fix : cap(raw, fix);
    out.push({ rule: 'nonword-form', kind: 'spelling', message, offset, length: raw.length, original: raw, suggestions: [suggestion] });
  }
  // "I cant" / "he wont" → "can't" / "won't" (both are words on their own, so only after a subject).
  for (const m of text.matchAll(/\b(I|you|he|she|we|they|it)\s+(cant|wont)\b/giu)) {
    const raw = m[2];
    const offset = (m.index ?? 0) + m[0].length - raw.length;
    out.push({ rule: 'nonword-form', kind: 'spelling', message: `“${raw}” needs an apostrophe here.`, offset, length: raw.length, original: raw, suggestions: [raw.toLowerCase() === 'cant' ? "can't" : "won't"] });
  }
}

/** Contextual (3.0) grammar findings for `text`, with offsets into `text`. */
export function contextGrammarFindings(text: string): GrammarFinding[] {
  const out: GrammarFinding[] = [];
  nonwordFindings(text, out);
  for (const [start, end] of sentences(text)) {
    const tokens = tokenize(text.slice(start, end), start);
    if (tokens.length < 2 || tokens.length > 120) continue;
    for (const rule of RULES) {
      rule(tokens, (from, to, suggestion, message, name, kind = 'grammar') => {
        if (out.some((f) => from.start < f.offset + f.length && to.end > f.offset)) return;
        out.push({ rule: name, kind, message, offset: from.start, length: to.end - from.start, original: text.slice(from.start, to.end), suggestions: suggestion.split('\u0000') });
      }, text);
    }
  }
  return out;
}
