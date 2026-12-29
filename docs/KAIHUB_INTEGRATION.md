# KaiHub integration contracts

How KaiWriter shares data and code with the other KaiHub apps. Both contracts are
local-first: nothing passes through a Prowire.io server, and a file only reaches another
app when the person saves it and opens it there.

## 1. KaiBrand Kit (`.kaibrand.json`)

One company brand: name, trading name, tagline, address, phone, e-mail, website, VAT and
company numbers, colours, fonts and logos.

| | |
| --- | --- |
| Source of truth | `packages/kaibrand-kit` (`@kainoter/kaibrand-kit`) |
| Written by | KaiWriter: Brand Studio ▸ a brand profile ▸ *Use in KaiHub apps* |
| Read by | KaiInvoice: Settings ▸ Business Profile & Logo ▸ *Import KaiBrand Kit…*; KaiNotes: note toolbar ▸ *Insert letterhead from a KaiBrand Kit* |
| Transfer | A file the person saves and opens. No server, no background sharing. |
| Format | JSON, `"format": "kaihub-brand-kit"`, `"version": 1`. Field list: `packages/kaibrand-kit/README.md`. |

**Verified:** KaiNotes' tests (`app/src/lib/letterhead.test.ts`) read a real kit file exported
by KaiWriter (`app/src/lib/__fixtures__/kaiwriter.kaibrand.json`). KaiInvoice's tests
(`tests/kaibrand-import.test.ts`) use a hand-written kit in the same format; both apps use the
same reader. Both integrations are merged. KaiKeys does not read kits.
Not yet done: adding the exported fixture to KaiInvoice's tests as well.

### Versioning rules

- **Within version 1**, a writer may add new *optional* fields. Readers ignore fields they do
  not know (tested), so older apps keep working.
- Renaming or removing a field, changing what a field means, or making a field required is a
  **new version** (`"version": 2`). Readers refuse versions newer than they understand, with
  the message "This KaiBrand Kit was made by a newer app" (tested), rather than guessing.
- A version 2 writer must keep a way to save version 1 until every reader has been updated.
- The package version follows the file version: package 1.x writes and reads file version 1.

### Copies in other apps

KaiInvoice and KaiNotes each keep a copy of the reader (they are separate repositories with no
shared package registry). The README records the reader's SHA-256 fingerprint, and a test
fails when the reader changes until the fingerprint is updated. Whoever changes the reader
copies it to:

- KaiInvoice: `lib/kaibrand-kit.ts`
- KaiNotes: `app/src/lib/kaibrand-kit.ts`

On 15 December 2026 both copies were identical to the source below their header comment.

### Privacy

The kit holds business contact details the person chose to put in their brand profile. Apps
must not upload it, sync it or send it anywhere without the person asking. The reader strips
markup and control characters, checks addresses, accepts only `#RRGGBB` colours and refuses
SVG logos (they can carry scripts) and logos over 800 KB.

## 2. KaiProofread engine (`@kainoter/kaiproofread`)

Offline English checking: grammar, confused words, misheard phrases, UK/US spelling, clarity,
tone and readability.

| | |
| --- | --- |
| Source of truth | `packages/kaiproofread` |
| API | `proofread(text, options) → { engine, language, findings, readability, tone }` (README) |
| Used by | KaiWriter (live checking, Spelling & Grammar, Writing Suggestions, Word Count). Vendored 1.2.0 copies (the source is now 1.2.1; check with `npm run language:check-copies`, see `docs/KAIHUB_LANGUAGE_PLATFORM.md`): KaiNotes (`src/lib/kaiproofread`, Proofread panel, jacklwinga-cyber/KaiNotes#41), KaiNotes-web (legacy, jacklwinga-cyber/KaiNotes-web#2) and KaiInvoice (`lib/kaiproofread`, Check writing, jacklwinga-cyber/KaiInvoice#26). Copies for Next.js apps drop the `.js` ending from relative imports. |
| Native apps | `rules/kaiproofread-rules.json`: the word lists as data for apps that cannot run TypeScript, such as the KaiKeys iOS keyboard. |
| Network | None. Tested: the engine's source contains no network calls. |

### Versioning rules (semantic versioning)

- One version number everywhere: `package.json`, `ENGINE_VERSION` (reported in every result
  as `engine: "kaiproofread@x.y.z"`) and the rules file's `engine` field. A test checks they
  agree.
- **Patch** (1.0.x): fewer false alarms, fixed suggestions. No new rule ids.
- **Minor** (1.x.0): new rules or new optional options. New `rule` ids may appear, so apps must
  show findings with an unknown rule id using their `kind` and `message`.
- **Major** (x.0.0): any change to the result shape (field names or types), to option meanings,
  or to how `offset` and `length` are counted (UTF-16 positions in the input). A test pins the
  result shape.
- The rules file has its own format `version` (1). Changing its structure is a new format
  version; adding entries to its lists is not.

### What apps must not do

- Send text to an online service in the engine's name. Online checking (LanguageTool Premium
  or AI rewriting) is a separate, opt-in feature of each app, with its own consent.
- Check password fields or other sensitive inputs.

## 3. KaiLexicon keyboard bundle (KaiKeys and other native apps)

The KaiHub language platform manifest (`/language/manifest.json`, `docs/KAIHUB_LANGUAGE_PLATFORM.md`) now lists these files with every other shared language resource, per platform, with a verified update client.

Word data built by `npm run lexicon:build` and served as static files by KaiWriter's site
(kaiwriter.kainoter.com), so it costs nothing extra to host.

| | |
| --- | --- |
| Start here | `/lexicon/keyboard/index.json` (`format: "kailexicon-keyboard"`, `version`) |
| Word list | `/lexicon/keyboard/words-en.txt`: one line per commonness level, `<level>\t<word> <word> …`; lower levels are more common. 90,817 words, 857 KB. For prediction ranking and suggestion order. |
| Subject packs | `/lexicon/packs/<id>.json` (legal, medical, finance, technology, academic): `{ format: "kaiwriter-subject-pack", version: 1, words }` |
| Integrity | `files` in the index gives each file's size and SHA-256. Apps download, check the hash, then cache; they fetch again only when the index's hash changes. |
| Licences | `/licenses/SCOWL.txt`, `/licenses/WordNet.txt` (both permit redistribution with the notice). |
| Privacy | Downloads only; nothing typed is sent. |

**Verified:** a KaiWriter test checks every file listed in the index against its hash and pack
counts. **Not done:** the KaiKeys iOS keyboard's source is not in a repository this work can
reach (`kaikeys` holds only a README), so the keyboard does not download the bundle yet. The
contract above is what it needs to implement.

## Not built (needs a decision)

- A hosted KaiProofread API for third-party apps would need a server, authentication, rate
  limits and usage accounting, and would have running costs. Designed in
  `docs/KAIPROOFREAD_API.md`; not built or approved.
- Publishing the SDK to npm needs a package scope, a licence and an npm account. The package
  is ready to pack (`packages/kaiproofread`, `CHANGELOG.md`) but stays private.
- Shared brand profiles across a team would need cloud storage and a database change. Not
  approved.
