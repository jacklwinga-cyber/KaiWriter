# KaiHub language platform (KaiHub brief, section 14)

One versioned home for the language resources the KaiHub apps share, one published manifest saying
what is current, and a verified, staged way for apps to update. KaiWriter's repository is the home,
because the engine, the word data and the benchmarks already live here.

## 1. What is shared, and where it is built

| Resource | Version | Built in | Used by |
| --- | --- | --- | --- |
| KaiProofread engine (grammar, confused words, UK/US spelling, clarity, tone) | 2.1.0 | `packages/kaiproofread` (this repo) | KaiWriter (bundled); copies in KaiNotes, KaiNotes-web, KaiInvoice and the KaiKeys writing service |
| KaiProofread rules (the word lists as data, for apps that cannot run TypeScript) | engine 2.1.0, format 1 | `npm run rules` in `packages/kaiproofread` | Native apps (KaiKeys) |
| KaiLexicon word list (commonness of 90,817 words) | 3.0.1 | `npm run lexicon:build` (SCOWL) | KaiWriter suggestions; offered to every app |
| KaiLexicon thesaurus (74,958 entries, 26 files) and subject packs | 3.0.1 | `npm run lexicon:build` (WordNet) | KaiWriter; offered to desktop and macOS apps |
| KaiLexicon catalogue (270,529 distinct words with their sources, 26 letter files plus an index) | from `public/lexicon/catalog/index.json` | `scripts/lexicon/build-catalog.mjs` | KaiWriter look-ups and Dictionary Connect; offered to desktop and server |
| KaiKeys keyboard pack `en.kklp` (502,125 words, memory-mapped) | content `e3d5a9813188` | KaiKeys `scripts/lexicon/build_language_pack.py` | KaiKeys keyboard and the KaiWriting API |
| Processing tiers (what runs on the device, on the API, or needs AI) | 1 | KaiKeys `packages/shared-contracts` | KaiKeys app, keyboard and API |
| Benchmarks (held-out grammar, typos, 1,000 news sentences, meaning checks) | content hash | `packages/kaiproofread/bench` | Release gate for the engine and word data |

`public/language/manifest.json` (served at https://kaiwriter.kainoter.com/language/manifest.json)
lists every resource with its size and SHA-256. Run `npm run language:manifest` after changing the
rules or the word data. A test fails if the manifest no longer matches the files.

### Where each part of the language platform lives

These are parts of one engine, not separate engines.

| Part | Where it is | State |
| --- | --- | --- |
| Proofreading and correction | `packages/kaiproofread/src/grammar.ts`, `spelling.ts`, `src/lib/languageService.ts` | In use |
| Word list, dictionaries, word forms | `packages/kaiproofread/src/lexicon.ts`, `catalog.ts`, `public/lexicon` | In use |
| Grammar rules | `grammar.ts`, `vocabulary.ts`, `rules/kaiproofread-rules.json` | In use |
| Context (word choice in a sentence) | `context.ts` (in use) and `contextualGrammar.ts` (review-only) | Two rule sets; to be joined |
| Meanings and related words | `semanticLexicon.ts`, OEWN pack for the local service | In use; full pack is optional |
| Thesaurus | `public/lexicon/thesaurus`, `src/lib/thesaurus*` | In use |
| Personal words | `src/lib/advancedWriting.ts` (added words), stored on the device | In use; no syncing |
| Next-word prediction | `contextPrediction.ts`; KaiKeys has its own native copy | In use |
| Local AI models | `claude/local-ai-research` (PR #63) | Research only, not in the app |
| Meaning safety | benchmark meaning check; review-only contextual rules | In use |
| Kai AI routing | `src/lib/aiRewrite.ts` (asks before sending text to a provider) | In use |

## 2. Packs for each platform

Each platform gets only what it can carry. The budget is the most a platform downloads up front;
thesaurus and catalogue letters load on demand.

| Platform | Up-front files | Budget | Why |
| --- | --- | --- | --- |
| Web | engine (bundled), rules, word list, subject packs; thesaurus and catalogue on demand | 3 MB | Browser memory and data use |
| Desktop | as web; may keep the whole thesaurus offline | 20 MB | |
| Server | engine, rules, word list, KaiKeys pack, processing tiers, catalogue on demand | 50 MB | The KaiWriting API (section 11) |
| iOS | rules, subject packs; the KaiKeys pack ships inside the app | 2 MB | A keyboard extension has a small memory limit, so it memory-maps the pack instead of loading it |
| macOS | as iOS, plus the thesaurus on demand | 20 MB | |
| Android | as iOS | 2 MB | No Android app yet. The pack format is plain little-endian, so it can be read from Kotlin |

## 3. Controlled updates

`packages/kaihub-language` (`@kainoter/kaihub-language`, no dependencies) gives every app the same
update rules:

1. `fetchManifest(site)` fetches the manifest. The request carries no cookies, no referrer and no
   query string, and nothing typed is ever sent.
2. `validateManifest` refuses an unknown format, a manifest made for a newer app, bad checksums and
   unsafe paths. It never guesses.
3. `planUpdate` decides what to do:
   - nothing, when the installed release is current or newer;
   - **blocked**, when the app is older than the release's `minimumApp`, or the download is over the
     platform's budget;
   - **ask**, when the person has turned automatic language updates off;
   - otherwise **update**, downloading only the files whose checksum changed.
4. `applyUpdate` downloads each file and checks its size and SHA-256. It stages the files, then
   switches to the new release in one step. On any failure it discards what it staged, and the
   installed release stays as it was.
5. `rollback` returns to the previous release.

New vocabulary therefore reaches the apps like this:
- the change is made once, in the central build;
- `npm run lexicon:build` and `npm run language:manifest` publish it, with a new release number;
- each app picks it up through the same checked path.

Apps that bundle the engine at build time, like KaiWriter, pick up a new engine with their next
release instead.

## 4. Copies of the engine in other apps

The other apps are separate repositories with no shared package registry, so they keep a copy of
the engine. `npm run language:check-copies -- <App>=<folder> …` compares each copy with the source.
The only difference it allows is the `.js` ending on relative imports, which the Next.js copies
drop. It exits with an error when a copy differs.

The copies were checked against their default branches on 24 December 2026:

| App | Copy | Result |
| --- | --- | --- |
| KaiInvoice | `lib/kaiproofread` | 1.2.0. It lacks the business-abbreviation change (plc, Ltd, VAT… accepted as spelled), so it still flags those words |
| KaiNotes | `src/lib/kaiproofread` | 1.2.0, same difference |
| KaiNotes-web | `app/src/lib/kaiproofread` | 1.2.0, same difference |
| KaiWriting API (KaiKeys) | `backend/lib/kaiproofread` | Same code as 1.2.1, labelled 1.2.0 |

That business-abbreviation change shipped with KaiWriter 1.0.0 without a new engine version number,
so the copies looked current. It is now released as **1.2.1**, per the versioning rules in
`docs/KAIHUB_INTEGRATION.md`. Updating each copy is a pull request in that app's repository, and has
not been done here.

## 5. The two word lists, compared

KaiWriter's word list and the KaiKeys keyboard pack are built from different sources for different
jobs. One ranks spelling suggestions; the other predicts words while typing. Comparing them on
24 December 2026 found:

- **A bug in KaiWriter's list, now fixed.** The SCOWL reader skipped:
  - lines with spelling-variant tags, which dropped centre, center, license and organisation;
  - lines with sense notes, which dropped story;
  - forms written with an archaic alternative, which dropped "was" and "has".

  The list grows from 84,210 to 90,817 words. Test: `src/lib/__tests__/kaiLexicon.test.ts`.
  Measured before KaiProofread 1.3.0: top-4 typo suggestions 24.2% → 24.3%, everything else unchanged. With 1.3.0 every benchmark still meets its saved baseline
  (`docs/KAIPROOFREAD_BENCHMARKS.md`).
- **Words the keyboard hides on purpose.** 616 KaiWriter words are known to the keyboard but never
  predicted (offensive words, very short fragments). That is the right difference for a keyboard.
- **Words the keyboard does not know.** 2,256 KaiWriter words are missing from the keyboard. Most
  are hyphenated compounds (brand-new, built-in, brother-in-law) and Australian informal words. The
  hyphenated ones are a gap in the keyboard: a keyboard types "built-in" as one token, so the
  keyboard pack should take SCOWL's hyphenated words in its next build.
- **Words only the keyboard predicts.** These come from SymSpell frequencies and SCOWL sizes 70–80.
  Larger is right for a keyboard.

## 6. Privacy

- Releases contain only published language data. A test checks that the manifest has no personal,
  learned or history fields.
- Personal dictionaries, learned words and typing history stay in the app that learned them. They
  move between apps only when the person exports them and imports them in the other app. No
  automatic synchronisation exists, and none may be added without the person turning it on.
- Downloading a language update sends no account, device or text information.

## 7. Not done here

- Updating the engine copies in KaiInvoice, KaiNotes, KaiNotes-web and the KaiKeys writing service to
  1.3.0. Each is a pull request in that repository.
- Adding SCOWL's hyphenated words to the KaiKeys pack, and having the KaiKeys build read the central
  word list. Both are KaiKeys pull requests.
- KaiBrowser: no language features yet. When it gets them, it uses the web pack and this update
  client.
- A Swift version of the update client for the KaiKeys app. The rules here are the specification.
