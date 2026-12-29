# Fix All, Fix Grammar, Fix Spelling (Phase 9)

_Last updated: 2026-12-29._

The owner found that reading an explanation before every correction slows writing down.
KaiWriter now has one-tap commands on the **Review** tab (and in Tell me, Alt+Q):

| Command | What it does |
|---|---|
| **Fix All** | Applies every correction KaiWriter is sure about, in one step |
| **Fix Grammar** | The same, grammar only |
| **Fix Spelling** | Only well-known misspellings ("alot", "untill"); other spelling is left for you to choose |
| Spelling & Grammar (F7) | Review each suggestion one by one, with explanations (unchanged) |
| Thesaurus (Shift+F7), Rewrite with AI, Writing Suggestions | Unchanged |

After a Fix command a small bar says what happened, for example "Fixed 3 mistakes. 2
suggestions need your review." It has **Undo**, which reverses the whole operation in one
step (Ctrl+Z does the same), and **Review**, which opens Spelling & Grammar on what is left.
Nothing needs to be read first. Everything runs on this device.

## What counts as "sure"

A rule may be applied without asking only if, on the benchmark's practice data:

- it never fired on the 1,000 correct news sentences (`pud.json`), and
- its first suggestion gave exactly the right sentence every time it fired on the 169 grammar
  practice mistakes (`grammar-cases.json`, `grammar-v3.json`).

Measured on 2026-12-29 (all rules, first suggestion applied):

| Rule family | False alarms on 1,000 correct sentences | Fix All |
|---|---|---|
| Dictionary spelling | 180 | **never applied**: names, trade words and the right guess (about 90% first-suggestion accuracy) need a person |
| Clarity | 267 | never applied |
| UK/US variants | 23 | never applied |
| Style | 3 | never applied |
| 64 grammar rules + 2 known-misspelling rules | 0, and every fix exact | applied |
| comma splice, run-on, fragment | 0 | left for review: they restructure the sentence |
| capital-sentence-start, capital-day-month, doubled-punctuation, its-its, uncountable-plural, misheard-phrase | 0, but not every fix exact | left for review |

The eligible list is in `src/lib/fixAll.ts`.

## What is never changed

Even when the rule is eligible, a change is skipped (and stays underlined for review) if it
would touch:

- numbers, amounts, percentages, dates and times (any digit or £ $ € ¥ %);
- e-mail and web addresses, paths (@ / \ # &, http:, www.);
- quoted text ("…", “…”, ‘…’);
- a capitalised word in the middle of a sentence (probably a name);
- another change in the same place.

## Results

| Test | Result |
|---|---|
| 1,000 correct news sentences | **0 changed** |
| 169 practice mistakes | every change gives the right sentence or leaves it alone; none made worse |
| Held-out grammar set (measured once, never used to choose rules): 58 mistakes | **47 fixed exactly**, 10 left for review, 1 partly fixed ("yesterday i called them" → "yesterday I called them": the capital at the start was left for review) |
| Held-out correct controls: 30 | **0 changed** |
| Browser test (production build) | fixes three mistakes, leaves "£1,250" and a quotation alone, one Undo restores the original exactly, Review opens Spelling & Grammar |

## Not done

- **Paraphrase / Improve** as separate one-tap commands: Rewrite with AI and Writing
  Suggestions already cover these and are unchanged.
- **Meaning check by a model.** Fix All only applies single-word or short-phrase changes
  from rules measured above; it does not judge meaning beyond that.
- Detection gaps seen while testing (not Fix All's job): "where there going" and "I has
  finished" are not flagged at all.
- **KaiKeys (9.4).** The keyboard's code is not in this repository; nothing was tested on a
  device.
