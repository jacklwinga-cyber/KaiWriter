# KaiProofread offline frequency evidence (2.1.4)

The bundled evidence comes from the existing SymSpell open-data approach also used by the KaiKeys language-pack builder. It is a frequency *ranking signal*, not a downloaded model or an expanded spelling dictionary. It does not transmit user text or need a network connection at runtime.

## Pinned provenance and attribution

- [SymSpell source revision](https://github.com/wolfgarbe/SymSpell/tree/6b8efd7d5053b68013e0193357a79011aa648ce2), 29 June 2021. MIT notice and original data attribution included in `public/licenses/SymSpell-frequency.txt` and the SDK's `LICENSE-frequency.txt`.
- `SymSpell/frequency_dictionary_en_82_765.txt`, Git blob `3682dedea3400a7f3ff34d521844c9c0c427ed74`.
- `SymSpell/frequency_bigramdictionary_en_243_342.txt`, Git blob `c7cfb005b460aa1e4b3462111ffaf08861bd4ffd`.
- Upstream describes Google Books Ngram counts ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)) intersected with SCOWL word lists. The project's SCOWL notices remain included. Counts are from historical books, not proof of current UK professional usage or probabilities.
- Transform: keep ASCII lowercase words of length 2–32 (pairs: 1–32 each); deduplicate by max count; sort by descending count then lexical order; take 40,000 unigrams and 50,000 bigrams; group by floor(10 × log10(count)), sorted by tier descending and entry ascending. The tables encode only these tiers, not raw counts or text excerpts. Unknown means no evidence, not an invalid word.
- Generated sources are content-hashed in the language manifest. The frequency statistics never add or accept a word, change the dictionary's dialect, or affect automatic-fix eligibility. They may reorder only existing suggestions or the dictionary-confirmed near-word fallback.

## Reproduction

Obtain the two pinned source files from the revision above, keeping their original bytes. Run:

```sh
node packages/kaiproofread/scripts/build-spelling-frequency.mjs /path/to/frequency_dictionary_en_82_765.txt /path/to/frequency_bigramdictionary_en_243_342.txt
````

The generator checks each source using its Git blob digest before producing deterministic TypeScript shards. No download occurs in the build or runtime. The selection sizes and ranking thresholds are fixed and were not fitted to labels in the historical EWT/PUD datasets.
