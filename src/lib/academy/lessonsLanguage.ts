/**
 * KaiAcademy language intelligence lessons (KaiProofread Phase 15).
 *
 * Grammar, British English, word forms, words that sound alike, context, personal
 * dictionaries, terminology packs and One-click Fix All. Each lesson's examples are run
 * through KaiProofread by `languageLessons.test.ts`: a lesson can only say a mistake is
 * caught if the engine really catches it, and each mistake a lesson says is not caught yet
 * is checked to still be missed, so the lesson is updated when KaiProofread improves.
 * Example sentences are invented.
 */
import type { Lesson } from './courses';

const CHECKED = { version: '1.0.0', date: '2026-12-29' };
const FIRST = [{ version: 1, date: '2026-12-29', note: 'First version.' }];
type Draft = Omit<Lesson, 'version' | 'checkedOn' | 'revisions' | 'kind' | 'needs' | 'prerequisites'> & Partial<Pick<Lesson, 'needs' | 'prerequisites' | 'kind'>>;
const lesson = (d: Draft): Lesson => ({ version: 1, kind: 'lesson', needs: [], prerequisites: [], checkedOn: CHECKED, revisions: FIRST, ...d });
const REVIEW_CHECK = { at: 'document' as const, tab: 'Review' as const, title: 'Spelling & Grammar (F7)' };

export const LANGUAGE_LESSONS: Lesson[] = [
  lesson({
    id: 'pr-grammar', title: 'Common grammar mistakes and how KaiProofread explains them', courseId: 'proofreading', level: 1, featureIds: ['spelling-grammar'], minutes: 4,
    objective: 'Recognise the grammar mistakes KaiProofread underlines and understand why each one is wrong.',
    explanation: 'Grammar and spelling mistakes are underlined with a red wavy line as you type; a blue double line is a style suggestion you can ignore. Click one to see the correction and a short reason. Everything is checked on this device. KaiProofread catches many common mistakes, but not all of them, so still read important letters through yourself.',
    steps: [
      { text: 'Type or open your text. Mistakes get a red wavy underline; style suggestions get a blue double line.' },
      { text: 'Click an underlined word to see the correction and why.' },
      { text: 'Select the correction to use it, or Ignore if your wording is right.' },
      { text: 'To go through the whole document, open the Review tab and select Spelling & Grammar (F7).' },
    ],
    example: '“We could of finished sooner” becomes “could have”; “an new socket” becomes “a new socket”; “Their going to start” becomes “They’re going to start”; “We have went” becomes “We have gone”.',
    exercise: 'Fix the four grammar mistakes in the practice document.',
    expected: 'No red underlines remain and each sentence reads correctly.',
    mistakes: [
      'Thinking no underline means no mistake. KaiProofread does not catch everything yet: for example “The materials has arrived”, “the cupboard and it’s door”, “I will be their at nine” and “the site is to small” are not underlined today.',
      'Accepting a correction inside a quotation: KaiProofread leaves quoted words alone on purpose.',
    ],
    troubleshooting: ['If nothing is underlined, check that spelling and grammar are switched on: select the language name in the status bar and make sure “Do not check spelling or grammar” is not ticked.'],
    shortcuts: ['F7'],
    check: [
      { question: 'Why is “could of” wrong?', options: ['It should be “could have”: “of” only sounds like the short form “could’ve”', 'It should be “could off”', 'It is correct'], answer: 0, why: 'Spoken “could’ve” sounds like “could of”, but the word is “have”.' },
      { question: 'Does KaiProofread catch every grammar mistake?', options: ['No, so read important letters yourself', 'Yes, always'], answer: 0, why: 'It catches many common mistakes, not all of them.' },
    ],
    next: ['pr-british', 'pr-meanings'],
    practice: { lines: ['We could of finished sooner if the van had arrived.', 'The kitchen needs an new socket by the window.', 'Their going to start on Monday morning.', 'We have went to the site twice this week.'] },
    ui: [REVIEW_CHECK],
  }),
  lesson({
    id: 'pr-british', title: 'British English: choosing it and what changes', courseId: 'proofreading', level: 1, featureIds: ['english-variants'], minutes: 3,
    objective: 'Set British English and recognise British spellings such as colour, organise and practise.',
    explanation: 'KaiWriter checks spelling in the language shown in the status bar below the page. In English (United Kingdom), American spellings are underlined with the British spelling offered: color becomes colour. Both organise and organize are accepted, as both are correct British spellings. British English also keeps two spellings apart: practice is the noun and practise is the verb, licence the noun and license the verb. The choice applies to all your documents.',
    steps: [
      { text: 'In a document, select the language name in the status bar below the page, for example English (United Kingdom).' },
      { text: 'Choose English (United Kingdom) in the list and select OK.' },
      { text: 'American spellings are now underlined. Click one to change it to the British spelling, or leave it if you meant it.' },
    ],
    example: 'In British English, “a light color” is underlined with “colour” offered, and “We need to practice the fire drill” is underlined with “practise” (the verb).',
    exercise: 'Switch to English (United Kingdom) and correct the American spellings in the practice document.',
    expected: 'The status bar shows English (United Kingdom) and the text uses colour and practise.',
    mistakes: [
      'Expecting KaiWriter to change spellings by itself. It only underlines them; Fix All leaves regional spellings for you to decide.',
      'Thinking -ize is American only. British English accepts both “organise” and “organize” (the -ize form is Oxford spelling), so neither is underlined. Words that are always -ise, such as advise, revise and surprise, are still checked: “advize” is underlined.',
    ],
    troubleshooting: ['If British spellings such as “colour” are underlined, the language is set to English (United States). Change it in the status bar.'],
    shortcuts: [],
    check: [
      { question: 'Where do you choose British English?', options: ['The language name in the status bar below the page', 'Settings on the dashboard', 'The Home tab'], answer: 0, why: 'The status bar shows the language and opens the Language window.' },
      { question: 'In British English, which is right in “We need to ___ the drill”?', options: ['practise', 'practice'], answer: 0, why: 'Practise is the verb; practice is the noun.' },
    ],
    next: ['pr-context'],
    practice: { lines: ['We will paint the walls a light color before the handover.', 'We need to practice the fire drill on Friday.'] },
    ui: [{ at: 'document', title: 'Proofing language' }],
  }),
  lesson({
    id: 'pr-morphology', title: 'Word forms: how KaiProofread knows rewire, rewired and rewiring', courseId: 'proofreading', level: 2, featureIds: ['spelling-grammar'], minutes: 3,
    objective: 'Understand how word forms are recognised and why a mistyped form gets the right suggestion.',
    explanation: 'KaiProofread knows a word together with its forms: plurals, -ing, -ed and the like. So “rewiring” and “rewired” are accepted, and a slip such as “rewirred” is offered “rewired”, the form that fits. Some words made from two words, such as trade terms, are not known in every form yet.',
    steps: [
      { text: 'Type a sentence using different forms of the same word, such as rewire, rewired and rewiring.' },
      { text: 'Notice that the correct forms are not underlined.' },
      { text: 'Mistype one form and click it: the suggestion keeps the same ending.' },
    ],
    example: '“The electrician rewirred the kitchen” is underlined with “rewired” first.',
    exercise: 'Find and correct the mistyped word form in the practice document.',
    expected: 'Only the mistyped form was underlined, and it now reads “rewired”.',
    mistakes: ['Adding a mistyped form to your dictionary: it will then never be underlined again. Add only words you are sure of.'],
    troubleshooting: ['A correct trade word or plural is underlined, for example “plasterboards” or “studwork”: KaiWriter does not know that form yet. Add it to your personal dictionary.'],
    shortcuts: [],
    check: [{ question: '“rewirred” is underlined. What does KaiProofread offer first?', options: ['rewired', 'rewire', 'wired'], answer: 0, why: 'It offers the form with the same ending as the word you typed.' }],
    next: ['pr-dictionary'],
    practice: { lines: ['The rewiring was finished on Tuesday.', 'The electrician rewirred the kitchen and the hall.'] },
  }),
  lesson({
    id: 'pr-meanings', title: 'Words that sound alike: affect and effect, lose and loose, advice and advise', courseId: 'proofreading', level: 2, featureIds: ['spelling-grammar'], minutes: 4,
    objective: 'Choose the right word from pairs that sound alike, using what each one means.',
    explanation: 'Some words are spelt correctly but used in the wrong place. KaiProofread looks at the words around them to spot these. Affect is usually the verb (“will affect the price”) and effect the noun (“the effect on the price”). Lose means to no longer have; loose means not tight. In British English, advice is the noun and advise the verb.',
    steps: [
      { text: 'Write normally. A correctly spelt word in the wrong place gets a red wavy underline.' },
      { text: 'Click it: the card says which word fits and why.' },
      { text: 'Use the suggestion, or Ignore it if you meant the word you wrote.' },
    ],
    example: '“The delay will effect the price” becomes “affect”; “not to loose the keys” becomes “lose”; “thank you for the advise” becomes “advice”, while “please advise us” is left alone.',
    exercise: 'Correct the three words used in the wrong place in the practice document.',
    expected: 'The sentences read “affect”, “lose” and “advice”, and “advise us” is unchanged.',
    mistakes: ['Changing a word just because it sounds like another: check the meaning first.'],
    troubleshooting: ['Not every pair is checked yet: “their” and “there” after “be” (“I will be their at nine”) and “to” and “too” before an adjective (“to small”) are not underlined today.'],
    shortcuts: [],
    check: [
      { question: 'Which is right: “The delay will ___ the price”?', options: ['affect', 'effect'], answer: 0, why: 'Affect is the verb here.' },
      { question: 'In British English, which is the noun?', options: ['advice', 'advise'], answer: 0, why: 'Advice is the noun; advise is the verb.' },
    ],
    next: ['pr-context'],
    practice: { lines: ['The delay will effect the price of the job.', 'Be careful not to loose the keys to the site.', 'Please advise us of the new price, and thank you for the advise.'] },
  }),
  lesson({
    id: 'pr-context', title: 'Context: why the same word can be right in one sentence and wrong in the next', courseId: 'proofreading', level: 3, featureIds: ['spelling-grammar', 'english-variants'], minutes: 4,
    objective: 'Understand how the surrounding words decide what KaiProofread suggests.',
    explanation: 'KaiProofread reads the words around a word before suggesting anything. In British English “practise” after “to” is the verb and “the practice” is the noun, so each is underlined only where it does not fit. The same is true of advice and advise. Context also helps choose the best spelling suggestion. Word suggestions while you type are not switched on in KaiWriter: KaiProofread can already guess a next word, but it is right too rarely to be useful yet.',
    steps: [
      { text: 'Write the same word in two different sentences.' },
      { text: 'See that only the one that does not fit is underlined.' },
      { text: 'Click it to read why the context needs a different form.' },
    ],
    example: '“We need to practice the fire drill” is underlined with “practise”; “The practise is open on Monday” is underlined with “practice”.',
    exercise: 'In the practice document, correct the word in each sentence that does not fit its context.',
    expected: 'The sentences read “to practise the drill” and “the practice is open”.',
    mistakes: ['Assuming a word underlined in one sentence is wrong everywhere: it may be right in another.'],
    troubleshooting: ['If neither sentence is underlined, the language may be English (United States), where practice is used for both.'],
    shortcuts: [],
    check: [{ question: 'Why is “practice” underlined in “We need to practice the drill” in British English?', options: ['After “to” it is the verb, spelt practise', 'It is misspelt everywhere', 'It is American'], answer: 0, why: 'British English uses practise for the verb and practice for the noun.' }],
    next: ['pr-fix-all'],
    practice: { lines: ['We need to practice the fire drill before the inspection.', 'The practise is open on Monday morning.'] },
  }),
  lesson({
    id: 'pr-dictionary', title: 'Teach KaiWriter your trade words and names', courseId: 'proofreading', level: 1, featureIds: ['personal-dictionary'], minutes: 3,
    objective: 'Stop correct specialist words being marked as mistakes, and manage the words you have added.',
    explanation: 'KaiWriter does not know every trade term. When a correct word is underlined, add it to your personal dictionary and it is never marked again. KaiWriter never adds a word by itself, and it also remembers which correction you chose for a word you mistype often. Your dictionary stays on this device and is included in workspace backups.',
    steps: [
      { text: 'Click the underlined word, for example “studwork”.' },
      { text: 'Select Add to dictionary on the suggestion card.' },
      { text: 'To see, edit or remove your words, open the Review tab, select Writing Suggestions and open Personal dictionary.' },
    ],
    example: '“studwork” is underlined in “We screwed the plasterboard to the studwork” until it is added to the dictionary.',
    exercise: 'Add “studwork” from the practice document to your dictionary, then find it in Personal dictionary.',
    expected: '“studwork” is no longer underlined and appears in your list of words.',
    mistakes: ['Adding a misspelling: it will never be marked again. Check the spelling before you add it. You can remove a word from Personal dictionary.'],
    troubleshooting: ['Names that start with a capital letter, such as a customer’s surname, are usually not underlined anyway.'],
    shortcuts: [],
    check: [{ question: 'Does KaiWriter add words to your dictionary by itself?', options: ['No, only when you choose Add to dictionary', 'Yes, after you type a word twice'], answer: 0, why: 'Only words you add are in your dictionary.' }],
    next: ['pr-packs'],
    practice: { lines: ['We screwed the plasterboard to the studwork in the back bedroom.'] },
    ui: [{ at: 'document', tab: 'Review', button: 'Writing Suggestions' }],
  }),
  lesson({
    id: 'pr-packs', title: 'Install a terminology pack for your trade', courseId: 'proofreading', level: 2, featureIds: ['terminology-packs'], minutes: 3,
    objective: 'Add a whole list of trade or subject words at once from a file.',
    explanation: 'A terminology pack (dictionary add-on) is a word list for a trade or subject. Once installed, its words are not marked as mistakes. You can import a plain list with one word per line, or a KaiWriter dictionary file. Up to ten packs can be installed, each switched on or off. Only import lists you made yourself or have permission to use.',
    steps: [
      { text: 'Open the Review tab and select Writing Suggestions.' },
      { text: 'Open Proofreading settings & add-ons, then Dictionary add-ons.' },
      { text: 'Select Import dictionary add-on… and choose the file, or paste the list into the box.' },
    ],
    example: 'A list containing studwork, dwang and kerbline stops those words being underlined in every document.',
    exercise: 'Make a short list of three words from your trade and import it as a pack.',
    expected: 'The pack appears under Dictionary add-ons and its words are no longer underlined.',
    mistakes: ['Importing a list copied from a commercial dictionary without permission. Use your own lists or ones you are allowed to share.'],
    troubleshooting: ['If the import is refused, check the file is plain text with one word per line.'],
    shortcuts: [],
    check: [{ question: 'Which lists should you import?', options: ['Your own, or ones you have permission to use', 'Any list found online'], answer: 0, why: 'Word lists can be copyrighted.' }],
    next: ['pr-fix-all'],
    ui: [{ at: 'document', tab: 'Review', button: 'Writing Suggestions' }],
  }),
  lesson({
    id: 'pr-fix-all', title: 'One-click Fix All: what it changes, what it leaves for you, and one Undo', courseId: 'proofreading', level: 2, featureIds: ['fix-all'], minutes: 4,
    objective: 'Correct the certain mistakes in one go and know which suggestions are left for you to decide.',
    explanation: 'Fix All changes only the mistakes KaiWriter is sure about, such as “could of”, a word typed twice or “will effect the price”. It leaves for you anything less certain: a spelling with several possible corrections, a regional spelling such as color or colour, and style suggestions about wording. It never touches numbers, amounts, addresses or quoted words. A message says how many it fixed, and one Undo puts every change back.',
    steps: [
      { text: 'Open the Review tab and select Fix All.' },
      { text: 'Read the message: it says how many mistakes were fixed and how many are left for you.' },
      { text: 'Go through the rest with Spelling & Grammar (F7).' },
      { text: 'To put every Fix All change back, select Undo once (Ctrl+Z).' },
    ],
    example: '“We could of left earlier. Please send the the report. The delay will effect the price.” becomes “could have”, “the report” and “affect” in one click.',
    exercise: 'Use Fix All on the practice document, then undo it in one go.',
    expected: 'All three mistakes were corrected together and came back together with one Undo.',
    mistakes: ['Expecting Fix All to correct every underline: spelling guesses, regional spellings and style suggestions are left for you on purpose.'],
    troubleshooting: ['If Fix All says nothing was fixed, the remaining underlines all need your choice. Use Spelling & Grammar to go through them.'],
    shortcuts: ['Ctrl+Z'],
    check: [
      { question: 'Does Fix All change “color” to “colour” in British English?', options: ['No, regional spellings are left for you', 'Yes'], answer: 0, why: 'A spelling can be correct in another variety of English, so you decide.' },
      { question: 'How do you put back everything Fix All changed?', options: ['Undo once', 'Undo once for each change', 'You cannot'], answer: 0, why: 'Fix All is one action, so one Undo reverses it.' },
    ],
    next: ['pr-suggestions'],
    practice: { lines: ['We could of left earlier.', 'Please send the the report.', 'The delay will effect the price.'] },
    ui: [{ at: 'document', tab: 'Review', button: 'Fix All' }],
  }),
];
