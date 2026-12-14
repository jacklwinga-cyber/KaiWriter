# KaiProofread

The offline writing engine shared by KaiWriter, KaiNotes and KaiKeys.
Pure TypeScript, no dependencies, and no network: text never leaves the
device or server it runs on.

It checks English for:

- grammar: articles (a/an), subject–verb agreement, "could of", than/then, its/it's, your/you're
- confused words in clear contexts: lose/loose, fewer/less, affect/effect, whose/who's, their/there, off/of, every day/everyday
- 44 misheard phrases ("for all intensive purposes", "free reign", "baited breath")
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

## Apps that can't run TypeScript

`rules/kaiproofread-rules.json` holds the word lists (misheard phrases,
UK/US spelling pairs, allowed repeats) for native apps such as the KaiKeys
keyboard. Regenerate it with `npm run rules` after changing a list; a test
fails if it is out of date.

## Where it is used

- KaiWriter: live checking, Spelling & Grammar, Writing Suggestions, Word Count readability
- KaiNotes (web): Writing Tools ▸ Proofread (a vendored copy in `app/src/lib/kaiproofread`)

## Tests

From the KaiWriter root: `npx vitest run packages/kaiproofread`.
