# KaiProofread 2.2.6 — independent pronunciation and vocabulary research
Date: 2 January 2027. Candidate, not production-approved.

## Policy
KaiWriter is used for real UK business documents. Build an offline engine,
not a service that needs an API key. A large word count alone is not a measure
of accuracy. Maintain separate dictionary acceptance, language-specific
suggestions, search-only extended vocabulary and explicit personal
acceptance. No external calls are added; no paid service is needed.

## Source inventory and next steps
- **Existing catalog (KaiLexicon 3.2.0)**: 270,529 distinct forms; 80,571 are
  independently flagged dictionary-backed across UK/US (union). 189,958
  are discovery-only; 26,104 of the extended forms are corroborated by
  SCOWL and WordNet. The manifest reports 90,817 ranked words and 74,958
  local WordNet 3.1 thesaurus entries. The compact frequency ranking used by
  the spelling search has 40,000 words. Counts refer to different sets,
  not additive inventories.
- **Carnegie Mellon Pronouncing Dictionary**, https://github.com/cmusphinx/cmudict
  and https://www.speech.cs.cmu.edu/cgi-bin/cmudict — redistributable under
  the included CMU notice. American pronunciations, not a UK dictionary or
  a spell-acceptance source. Adopted for local approximate pronunciation
  evidence; each candidate is independently checked against the currently
  active locale dictionary. Case and names are not new accepted words.
- **English Speller Database (SCOWL)**, https://github.com/en-wl/wordlist —
  future upgrade candidate for licensed modern headwords, dialect,
  word-class and inflection evidence. Audit release and licences first;
  compare independently labelled UK/US tests, exclude uncertain forms,
  do not indiscriminately import the largest size. Existing SCOWL layer
  remains unchanged.
- **Open English WordNet**, https://en-word.net/ and
  https://github.com/globalwordnet/english-wordnet — 2025 optional
  server pack is already present as an integration (131,094 keys and
  107,519 synsets in its pinned manifest). Evaluate a 2026 update and
  compact browser pack; retain WordNet and CC BY 4.0 attribution and
  distinguish senses, inflections and proper names. No new pack installed.
- **Frequency information**: https://github.com/wolfgarbe/SymSpell
  (already used), https://github.com/rspeer/wordfreq (code and data have
  separate licences). Evaluate modern UK frequency evidence and licence
  implications before importing. Do not equate frequency with correctness.
- **Domain lexicons**: prioritise UK plumbing, heating, electrical,
  construction, business, legal administration and office communications
  with reviewed local terminology. Government content explicitly licensed
  under the Open Government Licence can be reused with attribution:
  https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/.
  Not a blanket permission to reuse all standards, proprietary dictionaries
  or third-party content. Require source, locale, variant and review history.
- **Human error benchmark**: https://github.com/mhagiwara/github-typo-corpus
  is a candidate source of real edits, not automatically trustworthy
  vocabulary. Inspect licensing, privacy, language, code/prose and duplicates;
  freeze independent train/development/test splits before evaluation.
  Prioritise real-word confusion and top-one ranking rather than a large
  artificial typo count. No corpus imported in this milestone.

## Reproducible pronunciation source
Source pinned at cmusphinx/cmudict revision
`74790861f652b15e4ac49015a90074ad62a27690`.
Raw dictionary SHA-256:
`81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22`.
Licence SHA-256:
`bd4ce8e44170a5f9f481310ca85c51de3c4f851a65e679b40e603b143bd3542a`.
Both original Git blob hashes were checked when acquiring the files.
Reproduce with `node packages/kaiproofread/scripts/build-pronunciation-index.mjs /path/to/cmudict.dict /path/to/LICENSE`.
The command checks both hashes, validates the existing catalog and its shards,
and generates deterministic source with checksums for 30 shards. The
distribution notice is in the package and public licences directory.

| Source filtering | Distinct forms |
|---|---:|
| CMUdict normalized lowercase ASCII 3–24 letters | 117,249 |
| Present in KaiLexicon catalog | 59,651 |
| Existing dictionary-backed forms usable in generated index | 46,247 |
| Of the above: new to compact 40,000-word frequency search | 16,421 |
| Extended catalog-only overlap (not accepted by this feature) | 13,397 |
| Of extended overlap: SCOWL/WordNet corroboration | 5,257 |
| Not in catalog (excluded) | 57,598 |
| New accepted dictionary forms | **0** |

Seven catalog-dictionary forms do not produce a usable bounded key. 
The index contains 51,135 valid source pronunciation rows (including multiple
pronunciations), 47,074 distinct key pairs. It is not a full phonemic model:
vowels and consonants are folded into approximate keys, stress is not
modelled, and UK/American pronunciation can differ. The parser caches at most
four shards; static data adds about 1.4 MB of source before compression.

## Verification
The fixed, authored 40-case sound-spelling and specialist challenge was
recorded before integration. It is a development test, not independent
natural user evidence.

| Metric | 2.2.5 | 2.2.6 |
|---|---:|---:|
| Detected | 40/40 | 40/40 |
| Correct first | 21/40 | 23/40 |
| Correct in first four | 26/40 | 32/40 |
| Clean controls with flags | 0/47 | 0/47 |
| Prior 2.1.7 phonetic first-four | 20/22 | 22/22 |
| Prior 2.1.7 phonetic first | 20/22 | 20/22 |

New first suggestions: nimonik → mnemonic; rondevu → rendezvous.
New reviewed alternatives: keesh → quiche, shofur → chauffeur,
sizorz → scissors, arythmea → arrhythmia. No previously successful
first or first-four result was lost on the new challenge. The earlier
2.1.7 test additionally finds technique and knowledge in its first four;
neither is forced into first place. Ambiguous kernul remains unresolved.
A correction is only proposed for rejected words; automatic rewriting,
personal acceptance, exact splits and established context choices remain
protected. No blanket acceptance list is created.

The existing independent 1,248-typo benchmark was run separately and
reports the same 59.3% recall, 24.4% first suggestion, 27.3% first-four,
94.2% nonword recall, 52.0% nonword first, and 3.61 genuine false alarms
per 1,000 clean words (5.92 including dialect). **There is no demonstrated
overall accuracy uplift on independent test data.** The single Linux speed
measurement was 434 ms for 24,896 words, compared with 393 ms in 2.2.5.
Timing differs by process load; no real-device performance claim is made.
The local API suite passed 29 tests; the build and bundle-secret scan
passed. The 2.1.7 gate was tightened to reflect the improvement from
20 to 22 correct top-four results, not relaxed.

## Release and next milestone
Do not deploy 2.2.6 until its CI and Native Wry checks succeed.
No native KaiKeys or TestFlight release is included. Prioritise independently
verified modern UK headwords and specialist terminology, a held-out sample
of genuine misspellings, context ranking, and inflected thesaurus alternatives.
Preserve offline operation and the false-alarm ceiling; test UK/US variants
and identifiers. Promote new accepted words only after label verification.
