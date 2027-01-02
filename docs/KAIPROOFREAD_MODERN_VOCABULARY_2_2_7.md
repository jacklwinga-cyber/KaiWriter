# KaiProofread 2.2.7 — modern dictionary and professional vocabulary
2 January 2027 · review candidate, not production-approved.

## Motivation and approach

The previous dictionary accepts many historical terms but incorrectly
flags contemporary professional forms. Keep the local dictionary, source
catalog, optional subject packs, personal dictionary, automatic edits,
and semantic dictionary independent. Add exact, reviewed terms only.
No online API, subscription, neural provider, or new network endpoint.

## Source and provenance

Use the official generated English Speller Database (ESDB) dictionary
lists from [en-wl/wordlist-diff](https://github.com/en-wl/wordlist-diff),
tag `rel-2026.02.25`. Source documentation:
https://github.com/en-wl/wordlist/blob/v2/README.md.
The lists encode dialect preferences; they are not permission to import
all generated words, names or alternate spellings into live acceptance.
The exact source bytes were retrieved from the GitHub connector and
verified against both Git blob hashes and SHA-256.

| File | SHA-256 |
|---|---|
| en_GB-ise.txt | 82b22843c9958a1efac291e0ea7dbef22ce227dd4e5ca0fd84043cbc62e0a4f1 |
| en_US.txt | 4ff7e0b6d86763e1e042ffd746e94cdf4432618702deac303a1669e2a838db04 |
| Copyright | 090575a131b4260926c7a6b30a90aca0f5db5fbb5c46778e0c5855227bf6ebc3 |

The release lists contain 109,550 and 109,902 lines, respectively
(including names, capitalised entries and possessives). Those counts are
not new word counts. For a preliminary inventory, lowercase ASCII
forms of 5–30 letters absent from the existing raw locale dictionary
and SCOWL70 acceptance list numbered 1,334 GB and 1,312 US. Their
lexical validity depends on source and context. We selected 457
distinct actual forms for case-by-case editorial review in
`lexicon/modern-approved-2026.tsv`. This was not a review by an
external linguist. No arbitrary inflection generation or blanket
acceptance from all source entries; the deterministic builder refuses
source or licence checksum mismatches, checks locale membership, and
adds only forms missing from the raw Hunspell and locale SCOWL list.
The pinned existing catalog is cross-checked and used to distinguish
new catalog entries from already-discoverable ones.

Reproduce:
`node packages/kaiproofread/scripts/build-modern-vocabulary.mjs /path/to/pinned/esdb/files`.

Full redistribution notice: `packages/kaiproofread/LICENSE-ESDB-2026.txt`
and `public/licenses/KaiLexicon-ESDB-2026.txt`. Machine-readable
provenance: `packages/kaiproofread/rules/modern-vocabulary-manifest.json`.
The official lists are not copied wholesale into the app.

## Actual vocabulary gain

| Category | Count |
|---|---:|
| Editorially selected exact forms | 457 |
| Approved unique supplement forms, missing from at least one raw dictionary/SCOWL list | 437 |
| UK supplement forms | 408 |
| US supplement forms | 408 |
| Already in historical 270,529-form catalog | 262 |
| New to the live catalog overlay | 175 |
| Existing historical SCOWL/WordNet corroboration | 63 |
| Selection/locale pairs not present in the pinned release and excluded | 10 |

Domains (each term assigned once): building and engineering 70,
business and office 118, technology and writing 114, science/health/
sustainability 66, everyday 66, care and support 3. When the real app/API catalog enables the
overlay, it has 270,704 distinct forms; the base raw catalog remains
270,529. Locale memberships overlap, so they must not be added to
count distinct words. Raw missing-dictionary counts are not a claim
that every form was always rejected in every previous context (e.g.
Oxford variant helpers or personal acceptance can already cover some).

Examples: ductwork, diffuser, coupler, centreline, showerhead,
microcontroller, frameless, auditable, financials, codebase, cybersecurity,
coworking, tokenisation, deserialisation, neurodiversity, inclusivity.
Preserve locale-specific tokenisation/tokenization and
deserialisation/deserialization; no universal cross-dialect acceptance.
Do not silently accept likely genuine errors such as contactor in
ordinary prose (can be a legitimate technical word but also a common
mistake for contractor). No new acceptance of that word.

## Integration

- KaiWriter worker and shared SDK/local API spelling check reviewed
  supplement forms in the active language; known literals and accepted
  personal words remain protected.
- Unique one-edit (including adjacent swap) modern word candidates
  are review-only. Keep earlier contextual leaders and one-edit rivals.
  No arbitrary inflections, remote suggestions, automatic edits or
  expansion of the legacy safe-autocorrect map.
- The actual word suggestion path enables an in-memory overlay on the
  checked static catalog shard. Historical source flags and raw
  catalog manifests are unchanged. New form provenance is `modernEsdb`;
  locale flags are internal, not accepted from legacy shard bytes.
  The local server starts its catalog with the same overlay.
- Enabled Building, Finance and Technology packs can contribute
  bounded unique one-edit review alternatives, but the term must also
  be explicitly accepted; the large Extended pack and arbitrary
  accepted add-ons are not candidates. Packs remain opt-in.
- No new native keyboard pack or TestFlight build. No actual real-device
  performance verification.

## Targeted before/after evidence

The authored 48 correct contemporary/professional terms and 20
misspelling cases were frozen before runtime integration. They
intentionally exercise this milestone, not an independent human sample.

| Measure | 2.2.6 | 2.2.7 |
|---|---:|---:|
| Valid terms incorrectly flagged | 44/48 | 0/48 |
| Real errors detected | 20/20 | 20/20 |
| Correct first | 7/20 | 19/20 |
| Correct top four | 7/20 | 19/20 |

Examples: ductwrok → ductwork, framless → frameless, cybersecurty →
cybersecurity, audtable → auditable, microcontroler → microcontroller,
codebsae → codebase, autocrrect → autocorrect, tokenisaton →
tokenisation, tokenizaton → tokenization. The two-edit sound/typing
case difusser is not recovered in this benchmark. Previous correct
first choices remain guarded.

The independent pre-existing 1,248-typo benchmark was tested separately:
59.3% overall recall, 24.4% first, 27.3% top four, 94.2% nonword recall,
52% nonword first, and 3.61 genuine false flags per 1,000 clean words
(5.92 including dialect). All unchanged; **no broad improvement claim**.
A Linux timing for 24,896 words was 410 ms vs 434 ms previously;
these are single measurements, not a native performance claim.
The separate API suite passed 30 tests.

## Care, support and healthcare (UK)

Dedicated opt-in 203-form pack, including 82 reviewed documentation terms
eligible for bounded one-edit review suggestions, and 121 specialist
acceptance/completion-only terms. These counts include existing correct
words, not 203 newly missing dictionary entries. The UK pack does not
enable US acceptance; clinical labels are not added to the new one-edit
suggestion pool and are not automatic corrections. Base dictionary
suggestions remain available as before. This is writing assistance,
not a clinical decision or clinical validation tool.

The original editorial selection uses terms encountered in NHS
reablement, continence and dysphagia information, CQC person-centred care
terminology, and Skills for Care documentation and training materials.
No definitions, clinical advice, or care records have been imported.
Source: scripts/lexicon/care-words.tsv (CC0), reproducible with
node scripts/lexicon/build-care-pack.mjs. Both existing pack integrity
indexes and language manifest include the new pack. The keyboard index
advertises the UK locale; no native-client integration is claimed.

Enable **Care, support and healthcare (UK)** in Advanced Writing
Settings → Subject word packs while writing in British English.
12 authored documentation phrase contexts (e.g. care and support → plan,
nutrition and → hydration, health and social → care) support deliberate
completion. Clinical decisions are not generated.

| Targeted worker spelling measure | 2.2.7 before care pack | 2.2.7 with UK care pack |
|---|---:|---:|
| Valid forms flagged | 13/44 | 0/44 |
| Deliberate misspellings detected | 14/14 | 14/14 |
| Correct first suggestion | 12/14 | 14/14 |

Tested real completion for reablement and catheterisation, including
clinical-name acceptance without injecting clinical names as typo
candidates. The targeted set is an authored regression test, not an
independent clinical-text validation. Further evaluation on de-identified
UK care documentation and real devices is required.

## Next milestone

2.2.8 should improve contextual thesaurus and vocabulary expansion:
match relevant word sense and part of speech, verify plural/comparative/
superlative forms against the locale dictionary, preserve grammar and
meaning in reviewed replacements, and measure natural error cases.
Keep the source-driven process for further UK professional vocabulary.
No paid external APIs; release only after GitHub CI and Native Wry pass.
