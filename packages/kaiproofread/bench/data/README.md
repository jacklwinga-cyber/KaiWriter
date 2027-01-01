# KaiProofread benchmark data

Used only to measure the engine (`npm run bench:proofread`). Nothing here is shipped in an app.

| File | What it is | Source and licence |
| --- | --- | --- |
| `pud.json` | 1,000 edited news and Wikipedia sentences, used as correct writing: anything flagged here counts as a false alarm | Universal Dependencies English PUD treebank, CC BY-SA 3.0 (https://github.com/UniversalDependencies/UD_English-PUD) |
| `ewt.json` | 1,055 web sentences (blogs, reviews, e-mail) containing 1,248 real typos marked `Typo=Yes` with their correct form | Universal Dependencies English Web Treebank, CC BY-SA 4.0 (https://github.com/UniversalDependencies/UD_English-EWT) |
| `professional-context-2027-01.json` | 44 targeted UK business grammar errors, 45 additional correct controls and 9 protected contexts; frozen before the 2.1.3 rules were written | Original project-authored challenge, CC0; neither a blind nor independently labelled evaluation |
| `grammar-cases.json` | 70 grammar and usage errors, each paired with its corrected sentence | Written for KaiProofread, CC0 |

`pud.json` and `ewt.json` are extracts of the original treebanks (sentence text and typo
annotations only) and keep their CC BY-SA licences; credit: the Universal Dependencies
contributors, the PUD treebank (CoNLL 2017 shared task) and the English Web Treebank
(Silveira et al. 2014, Linguistic Data Consortium release LDC2012T13, UD conversion).

- `professional-spelling-2027-01.json` and `spelling-ambiguity-2027-01.json`: 70 original UK professional spelling challenge sentences, 90 corrected twins/controls including protected spans, written and frozen before implementing 2.1.4. Authored development evidence, not independently labelled; never used to fit the bundled word frequencies.
