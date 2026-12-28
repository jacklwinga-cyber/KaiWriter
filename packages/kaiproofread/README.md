# KaiProofread

The offline writing engine shared by KaiWriter, KaiNotes and KaiKeys.
Pure TypeScript, no dependencies, and no network: text never leaves the
device or server it runs on.

It checks English for:

- grammar: articles (a/an), subject–verb agreement, "could of", than/then, its/it's, your/you're,
  and sentence-level verb forms ("has wrote", "did went", "I seen", "she walk") and comma splices
- confused words in clear contexts: lose/loose, fewer/less, affect/effect, whose/who's, their/there, off/of, every day/everyday
- 43 misheard phrases ("for all intensive purposes", "free reign", "baited breath")
- repeated words, spacing and punctuation, capitals, comma splices and fragments
- UK or US spelling, to match the proofing language
- clarity (wordy phrases, passive voice, long sentences), tone goals (formal, friendly, confident, diplomatic) and readability

```ts
import { proofread } from '@kainoter/kaiproofread';

const { findings, readability, tone } = proofread('We could of left.', { language: 'en-GB', tone: 'formal' });
// findings[0] → { rule: 'modal-of', kind: 'grammar', offset: 9, length: 2, original: 'of', suggestions: ['have'], message: '…' }
```

Options: `language` (default `en-GB`), `checks` (switch off `grammar`,
`spelling`, `punctuation`, `clarity` or `tone`), `tone`, `style`, `limit`.
Offsets are UTF-16 positions in the input string.

## Spelling and long documents

The engine has no dictionary of its own; pass any object with `correct(word)` and
`suggest(word)` (KaiWriter passes a Hunspell dictionary loaded with nspell):

```ts
import { proofread, proofreadDocument } from '@kainoter/kaiproofread';

proofread('I recieve it.', { dictionary, accepted: ['Prowire'] });
// → a 'spelling' finding for "recieve" with suggestions ranked closest first

for (const step of proofreadDocument(longText, { dictionary, chunkSize: 8000 })) {
  report(step.done / step.total, step.findings); // offsets are in the whole text
}
```

`proofreadDocument` splits at paragraph breaks (then sentence ends, then spaces), so no rule sees
half a sentence, and shares the spelling cache between chunks. `spellingFindings`,
`rankSuggestions`, `splitIntoChunks` and `maskNonProse` are exported for apps that want only part
of this.

## Apps that can't run TypeScript

`rules/kaiproofread-rules.json` holds the word lists (misheard phrases,
UK/US spelling pairs, allowed repeats) for native apps such as the KaiKeys
keyboard. Regenerate it with `npm run rules` after changing a list; a test
fails if it is out of date.

## Where it is used

- KaiWriter: live checking, Spelling & Grammar, Writing Suggestions, Word Count readability
- KaiNotes (web): Writing Tools ▸ Proofread (a vendored copy in `app/src/lib/kaiproofread`)

## Shared lexicon and local HTTP API

The dependency-free SDK exposes createThesaurus(loader) and baseForms; supply a local WordNet
shard loader for definitions, synonyms, antonyms and broader terms. KaiWriter uses this same
lookup. Exact entries (including singular terms) are preferred to heuristic inflections.

A loopback-only service is available from the KaiWriter checkout:

    npm --prefix packages/kaiproofread run serve:local

Set KAIPROOFREAD_API_KEY first. It uses existing local dictionaries and KaiLexicon assets,
with no external provider calls. See docs/KAIPROOFREAD_API.md for startup, endpoints,
limits, security boundaries and roadmap. The server is checkout-only (not in the SDK
tarball), and is not a deployed commercial service.

## Benchmarks

`npm run bench:proofread` (from the KaiWriter root) writes `docs/KAIPROOFREAD_BENCHMARKS.md`
and `bench/baseline.json`; the data and its licences are in `bench/data/README.md`.

## Tests

From the KaiWriter root: `npx vitest run packages/kaiproofread`.

## Versions and distribution

See `CHANGELOG.md`. The package is marked `private` and is not on npm: apps in the KaiHub
family vendor a copy of `src/` (see docs/KAIHUB_INTEGRATION.md in KaiWriter). `npm pack` builds a
27-file, 42 kB tarball (`dist/`, `rules/`, README) ready to publish once a registry, a package
scope and a licence are chosen.
