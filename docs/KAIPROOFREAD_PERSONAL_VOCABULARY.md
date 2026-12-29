# Personal vocabulary and correction memory (Phase 8)

_Last updated: 2026-12-29._

Everything on this page stays on the device, in the current workspace, and goes into the
workspace backup. Nothing is sent anywhere. KaiWriter never adds a word to the personal
dictionary by itself: a word is added only when the person presses a button.

## 8.1 The sweetener problem

The owner reported that the **KaiKeys keyboard** kept suggesting "sweeteners" when they
typed "sweetener". KaiKeys' own code is not in this repository, so what can be checked from
here is the language data it is given and how KaiWriter itself behaves.

| Question from the brief | What was found | How |
|---|---|---|
| Does the singular exist? | Yes, in the dictionary, the catalogue and the thesaurus (as "sweetener", with "sweeteners" pointing to it) | `src/lib/__tests__/personalVocabulary.test.ts`, existing catalogue and API tests |
| Is it in the shipped keyboard pack? | Yes. `public/lexicon/keyboard/words-en.txt` lists "sweetener" and "sweeteners" at the same commonness level (40), and "sweeten" at 35. The pack does not favour the plural. | read from the file |
| Does the active dictionary recognise it? | Yes: neither sentence below is flagged in British or American English | test |
| Does sentence context pick the right form for a misspelling? | Yes: "a sweetner" → **sweetener** first; "several sweetners" → **sweeteners** first | test |
| Does personal learning store it? / Is a newer pack installed on the device? | **Not checkable here.** These depend on the KaiKeys app on the phone. | — |

The two sentences from the brief:

- "I would like to add a sweetener to my tea." — no finding. Misspelt as "sweetner": first suggestion "sweetener".
- "The company manufactures several sweeteners." — no finding. Misspelt as "sweetners": first suggestion "sweeteners".

## 8.2 What KaiWriter learns

KaiWriter does not predict words as you type; that is the keyboard's job. What it can learn
is how the person corrects spelling, so `src/lib/correctionMemory.ts` keeps two things:

| Learns | How it is used | Kept |
|---|---|---|
| The correction picked for a misspelling ("sweetenr" → "sweeten") | Offered first the next time that misspelling is underlined; the latest choice wins if different words were picked; a past choice not among today's suggestions changes nothing | the two words, how many times, when last; 500 at most, oldest dropped |
| A word kept as written (Ignore) | After it has been kept twice, its card says so and points to **Add to dictionary**. It is never added automatically. | the word and a count; 500 at most |

Only the two words are stored, never the sentence. Anything that is not a single word
(letters, apostrophes, hyphens; no digits or spaces) is refused, so codes, numbers and
passwords typed into a document are never remembered. Learning can be switched off.

Brief items that apply to word prediction (word frequency adaptation, recency weighting
for predictions, phrase learning) belong to KaiKeys and are **not** in KaiWriter.

## 8.3 The Personal dictionary panel

Spelling & Grammar (F7) → Writing tools → **Personal dictionary**:

- see, search, add, edit and remove words;
- **Clear all…** (asks first);
- **Save list as a file** (`kaiwriter-dictionary.txt`, one word a line);
- **Add words from a file…** (that file, a Hunspell `.dic` file, or any list of words; up
  to 500 KB; non-words are skipped and counted; repeats ignored; 2,000 words at most);
- **What KaiWriter remembers**: switch learning on or off, see each remembered correction
  and forget it, add or dismiss words you keep, or **Forget all of this** (the dictionary
  itself is not touched).

The workspace backup now includes the remembered corrections. Restoring adds them to what
is on the device; it never removes anything or changes the on/off setting.

**Not done:** moving the personal dictionary between KaiWriter and KaiKeys. The file the
panel saves is plain text, but KaiKeys has no import for it in this repository.

## Tests

- `src/lib/__tests__/personalVocabulary.test.ts` — file formats, add/rename/search/export,
  the sweetener sentences.
- `src/lib/__tests__/correctionMemory.test.ts` — ordering, recency, abstaining, refusing
  non-words, learning switched off, forgetting, the 500 limit, backup and restore.
- e2e (`e2e/real-world.e2e.mjs`): "Personal dictionary: add, search, edit, remove and save
  the word list as a file" and "Correction memory: a chosen correction comes first next
  time…", both in a real browser against the production build.
