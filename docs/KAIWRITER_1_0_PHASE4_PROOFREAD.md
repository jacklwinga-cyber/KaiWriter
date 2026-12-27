# KaiWriter 1.0, Phase 4: KaiProofread accuracy

Date: 27 December 2026. All numbers come from runs on this date, on the same data, offline.

## What changed

1. **Names.** A capitalised word the dictionary doesn't know is now treated as a name unless it is one slip from a word or name the dictionary knows. "Huston" → "Houston", "Febuary" and "Portugese" are still flagged. Names with accents ("González", "Rhône"), names inside longer names ("Sigur Rós") and names used twice in a document are left alone.
2. **Name particles and set phrases.** "de", "von", "al" and similar inside names ("Ponce de León", "et al.") are no longer flagged. Neither are words that only appear inside phrases ("per capita", "coup de grâce", "wi-fi") or the first parts of compounds such as "Indo-" and "Anglo-".
3. **Rarer real words.** "subduction", "volcanology" and "menhirs" are now accepted. They come from SCOWL size 70, the largest size its author recommends for spell checking, under a permissive licence (`src/vendor/lexicon/SCOWL-COPYRIGHT.txt`). Rare words that are one slip from a common word are left out, so "wether", "calender" and "hight" are still flagged.
4. **Grammar false alarms found in correct writing:**
   - "the fall of the Qing dynasty" is no longer corrected to "fall off";
   - "an F1 ticket" and "an M.A." are no longer corrected to "a";
   - song and book titles ("Really Really Love You was released…") are no longer flagged;
   - "had had" and "that that" are no longer flagged as repeated words.

There are 11 new regression tests in `src/lib/__tests__/proofreadPrecision.test.ts`. The benchmark now fails if false alarms rise.

## Results

**Correct writing** is 1,000 edited news and Wikipedia sentences (18,576 words, UD English PUD). This is the set used for development.

| Per 1,000 words of correct writing | Before | After |
|---|---|---|
| All corrections shown | 27.99 | 8.34 |
| British spellings flagged in American English (correct for the chosen dialect) | – | 2.37 |
| **False alarms** | about 26.9 | **5.98** |
| Same, with British English chosen | – | 5.98 |
| Sentences with any correction | 33.7% | 13.7% |
| Grammar false alarms | 8 | 0 |

**Real typos** come from the English Web Treebank (1,248 typos).

| | Before | After |
|---|---|---|
| Found (all typos) | 60.3% | 58.8% |
| Found (misspellings that are not dictionary words) | 97.1% | 94.1% |
| First suggestion right | 20.8% | 20.4% |

The 2-point drop in typos found comes mostly from misspelt names the dictionary doesn't contain, such as "Condoleeza" and "Eleuthra". The dictionary could never suggest the right spelling for these anyway.

**Held-out set** (`fresh-2026-12`, PR #67). It was frozen before it was first used and was not used for tuning. Measured once before and once after this change.

| | Today's main | After |
|---|---|---|
| Grammar errors found | 73.3% (44 of 60) | 73.3% |
| Grammar flags on the error itself | 100% | 100% |
| Correct sentences wrongly flagged | 2 of 90 | **0 of 90** |
| Spelling slips found / right first | 100% / 90% | 100% / 90% |

Note: the two false alarms on the held-out set ("had had" and "that that") were known from PR #67's report before this work. Fixing them used knowledge from that set, so that one line is no longer a blind measurement.

## Comparison with free checkers (American English, same data, same scoring)

| | KaiProofread (after) | LanguageTool 6.6 offline | Harper 3.2 |
|---|---|---|---|
| Corrections per 1,000 words of correct writing | **8.34** | 18.03 | 29.88 |
| Real typos found | 58.8% | **61.2%** | 59.5% |
| First suggestion right | 20.4% | **31.6%** | 25.1% |
| Held-out grammar errors found | 73.3% | **76.7%** | 60.0% |
| Held-out correct sentences wrongly flagged | **0 of 90** | 2 of 90 | 4 of 90 |
| Held-out spelling slips found / right first | 100% / 90% | 100% / **94%** | 100% / 88% |

LanguageTool ran from Maven Central without its large n-gram data. Harper ran from npm. Neither is bundled with KaiWriter; they were only measured. KaiProofread's own development grammar sets were written alongside it, so they are not used for this comparison.

## Against the brief's targets

| Target | Result | Met? |
|---|---|---|
| At most 5 false alarms per 1,000 words (aspire to 2) | 5.98 (8.34 counting dialect spellings) | **Not yet** |
| Precision at least 95% | Held-out: every flag was on a real error, none of 90 correct sentences flagged | Met on the held-out set |
| Recall at least 75% | Held-out grammar 73.3%; spelling slips 100%; all web typos 58.8% | **Not yet** for grammar |

### Why the last false alarms are hard to remove offline
- About 80% of the remaining false alarms are names one letter from a word or name the dictionary knows ("Adnan" / "adman", "Rossi" / "Ross"). The same pattern is a real slip in "Hoston" / "Houston". Telling them apart needs either a list of names or the sentence's meaning.
- The rest are rare or foreign words outside SCOWL 70 ("teratoma", "maglev", "mos maiorum").
- "Add to dictionary" and the subject word packs (legal, medical and others) remove these for good for the words a person actually uses.

### Next steps
- A permissively licensed list of people and place names would cut the name false alarms further. That needs a licence check first.
- Grammar recall: the held-out misses are mostly agreement with plural nouns, and their/there/your when the sentence has to be read to decide. That is work for Phase 5, Kai AI's local model.
