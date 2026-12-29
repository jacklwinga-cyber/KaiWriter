# KaiAcademy as a language and quality platform (Phase 15), 29 December 2026

## 15.1 Feature information corrected

| Was | Now |
|---|---|
| The KaiAcademy entry said guided tutorials, Help, learning paths, assessments and the AI tutor were "still to come", although all of them exist | Marked **available**. Help, learning paths and assessments, and Ask Kai each have their own registry entry. |
| "Three tutorials so far", while four existed | No count. It says that guides with a tutorial show **Guide me in the app**. |
| UK and US English: "Settings ▸ language". Settings has no language control. | "The language name in the status bar at the bottom of a document" |
| The spelling lesson said to set UK English "in Settings" | It now names the status bar |
| The Language window said "Mark selected text as:" but sets the language for every document | "Check spelling and grammar in:", plus a note that the choice applies to all your documents |
| F1 opened Help but was missing from the Keyboard Shortcuts list | Added to the list |

A new test (`kaiacademyLanguage.test.ts`) reads every feature description and lesson. It fails if any sentence says an available feature is missing.

Planned features are still shown as planned. For example, word suggestions while typing say plainly why they are off: in the last measurement a word was offered at about 1 place in 300.

## 15.2 Language courses

All language lessons are in course 5, "KaiProofread and language intelligence". It now has 12 lessons, 8 of them new.

| Brief topic | Lesson |
|---|---|
| Spelling | Check spelling and grammar (existing) |
| Grammar | **Common grammar mistakes and how KaiProofread explains them** |
| British English | **British English: choosing it and what changes** |
| Morphology | **Word forms: rewire, rewired and rewiring** |
| Word meanings | **Words that sound alike: affect and effect, lose and loose, advice and advise**. Ask Kai also gives meanings (15.4). |
| Vocabulary expansion, thesaurus | Find a better word with the thesaurus (existing) |
| Contextual writing | **Context: why the same word can be right in one sentence and wrong in the next** |
| Professional English | Clearer, more professional wording (existing) |
| Personal dictionaries | **Teach KaiWriter your trade words and names** |
| Terminology packs | **Install a terminology pack for your trade** (only lists you are allowed to use) |
| One-click correction, confidence, optional style suggestions | **One-click Fix All** |
| Contextual prediction | Explained in the Context lesson: it is **not switched on**, and why |
| Kai AI, privacy-preserving help | Existing lessons: "See where your text goes" and "Work with no internet connection" |

Each lesson has the usual parts:
- an explanation;
- steps;
- an invented example;
- an exercise in a practice document;
- common mistakes and troubleshooting;
- check questions.

**Each lesson only claims what KaiProofread really does.** `languageLessons.test.ts` runs every example through the real engine:
- Each mistake a lesson says is caught must be caught, with the correction the lesson gives.
- Each mistake a lesson says is not caught yet must still be missed. These are "The materials has arrived", "it's door", "I will be their at nine" and "to small". When KaiProofread starts catching one, the test fails and the lesson is updated.

## 15.3 Guided proofreading tutorials

There are two new tutorials. They point at the real controls and check what actually happened on screen, not just the clicks.

- **Choose British English for spelling and grammar.** The steps are:
  1. Select the status bar language.
  2. Choose English (United Kingdom).
  3. Select OK. This step is done only when the status bar shows the new language and the window has closed.
  4. Fix "color" to "colour" in the practice document.
- **Fix the certain mistakes in one click, then undo them in one go.** The steps are:
  1. Open the Review tab.
  2. Select Fix All. Done when the mistakes are gone.
  3. Select Undo once. Done only when all three mistakes are back together.

Two new step checks support these: "a control shows this text" and "these words are back". The controls the new lessons name are checked by the browser test that looks for every control a guide names: Spelling & Grammar, the status bar language, Writing Suggestions and Fix All.

## 15.4 Ask Kai on this device

Ask Kai now answers questions about a single word, on this device, with no AI service:

| Question | Answer from |
|---|---|
| "How do you spell accommodate?" / "Is recieve spelt right?" | KaiProofread's dictionary, in the language you chose, with suggestions |
| "What does estimate mean?" | The WordNet thesaurus included with KaiWriter (short meanings by noun, verb and so on) |
| "Another word for finish" | The same thesaurus, grouped by meaning |
| "What is the British spelling of color?" | KaiProofread's UK and US spelling list |

Only the one word is looked up, and the answer says "Nothing was sent anywhere". The browser test confirms that no request leaves the app. Questions about the app still get the normal KaiAcademy answer. The optional AI tutor is unchanged: off by default, and it needs your own key and a tick for each request.

## 15.5 What the tutorials found, and what was fixed

| Found by | Problem | Kind | Fixed? |
|---|---|---|---|
| British English tutorial | **The Language window's OK did not keep the chosen language.** OK saves three settings, and each was built from the old settings, so the last one put the language back. Choosing British or American English there has never stuck. | Broken functionality | **Yes.** Each change now builds on the latest settings. Test: `languageWindow.test.tsx` fails on the old code. |
| British English lesson | **"organize" and other -ize words were marked as misspellings in British English.** The engine's own design note says both -ise and -ize are correct British spellings (Oxford spelling), but the UK dictionary lists only -ise. | Unexpected language result (a false alarm) | **Yes.** In British English an -ize form is accepted when its -ise form is a real word. Words that are always -ise (advise, revise, surprise, exercise and others) are still checked, so "advize" is still marked. The benchmark results are unchanged; only timings moved. |
| Registry check | Four features described as "still to come" were available | Incorrect educational information | Yes |
| Lessons and registry | Language choice said to be in Settings | Incorrect instruction | Yes |
| Language window | "Mark selected text as:" described the wrong behaviour | Incorrect instruction in the app | Yes |
| Shortcut check | F1 missing from the Keyboard Shortcuts list | Missing information | Yes |
| Lesson wording check | A first draft said grammar mistakes are underlined in blue. They are red, like spelling; blue double lines are style suggestions. | Incorrect educational information | Corrected before release |
| Grammar lesson | Not caught: "The materials has arrived", "it's door", "be their at nine", "to small" | Language gap | **No.** Listed in the lessons and held by tests. A future grammar phase should add them with error examples, correct controls and abstain cases, as the rules for new rules require. |
| Word forms lesson | Correct trade words and plurals marked as mistakes: "plasterboards", "studwork", "dwang", "kerbline" | Language gap | **No.** The lessons teach Add to dictionary and terminology packs. A licensed trade word list would fix it properly. |

## Tests

- New unit tests:
  - `kaiacademyLanguage.test.ts`: 11 tests;
  - `languageLessons.test.ts`: 12 tests;
  - `languageWindow.test.tsx`: 2 tests.
- Existing KaiAcademy unit tests all pass.
- Browser tests, 10 of 10 pass:
  - both new tutorials;
  - Ask Kai word help;
  - every guide control found in the app;
  - the four existing tutorials;
  - Fix All;
  - document review.

Not tested: the tutorials on a phone, and with a screen reader.
