# KaiProofread API: local reference implementation (2.0.0)

**Status:** implemented in the KaiWriter repository as a local-only Node HTTP server.
No hosted service, paid infrastructure or public endpoint is created by this code. The
existing offline editor does not need to call it. The shared engine remains dependency-free.

## Run locally

From the KaiWriter checkout, install its existing dependencies, then run:

    npm ci
    export KAIPROOFREAD_API_KEY="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")"
    npm --prefix packages/kaiproofread run serve:local

Default address: **http://127.0.0.1:7172** (use KAIPROOFREAD_PORT to choose another port).
The server refuses to start without a key of at least 32 non-whitespace characters. Keep the
generated key in the local process environment—not in a mobile app, browser bundle or git.

    curl -s http://127.0.0.1:7172/v1/health
    curl -s http://127.0.0.1:7172/v1/proofread \
      -H "Authorization: Bearer $KAIPROOFREAD_API_KEY" \
      -H "Content-Type: application/json" \
      -d '{"text":"I received there payment. I will recieve it tomorrow.","language":"en-GB"}'

## Implemented endpoints

| Method | Path | Request / response |
| --- | --- | --- |
| GET | /v1/health | Health and engine version |
| GET | /v1/capabilities | Authenticated list of supported operations and limits |
| POST | /v1/proofread | Full ProofreadResult |
| POST | /v1/grammar | Grammar findings only |
| POST | /v1/spelling | Spelling findings only, actual UK/US Hunspell dictionaries |
| POST | /v1/punctuation | Punctuation findings only |
| POST | /v1/clarity | Clarity and style findings |
| POST | /v1/tone | Tone findings and profile |
| POST | /v1/readability | Readability, no corrections |
| POST | /v1/thesaurus | WordNet senses, synonyms, antonyms and broader terms |
| POST | /v1/definitions | Same WordNet sense records with glosses |
| POST | /v1/lexicon | Source-labelled contextual sense ranking, exact phrase/inflection lookup, related concepts |
| GET | /v1/professional/packs | Bundled packs, counts, evidence scope and audit hashes |
| POST | /v1/professional/lookup | Exact word/phrase reference |
| POST | /v1/professional/search | Prefix search or explicit pack browsing |
| POST | /v1/professional/analyse | Read-only lexical matches with original UTF-16 ranges |
| POST | /v1/professional/context | Context-supported prefix references or explicit abstention |
| GET | /v1/dictionary/sources | Local source inventory and manual official website links |
| POST | /v1/dictionary/lookup | Unified local reference results, separately labelled by source |
| POST | /v1/context/analyse | New review-only contextual rules with evidence ranges |
| POST | /v1/context/complete | Curated 1–4-word phrase completion, dictionary-confirmed; requires catalog |
| POST | /v1/vocabulary | Exact catalog lookup, source flags and dictionary locales |
| POST | /v1/predict | Ranked, locale-aware prefix completion; optional preceding words |
| POST | /v1/next | Conservative curated next-word suggestions |
| POST | /v1/autocorrect | Dictionary-confirmed typo edits and preview (no host text mutation) |
| POST | /v1/correct | Sure fixes only, the same plan as KaiWriter's Fix All; returns corrected text, the fixes and what was held for review |
| POST | /v1/language | Language of the text (en, fr, de, es, it, pt, nl) or "unclear" |

All text endpoints have the same stable response contract: engine, language, findings,
readability, tone; finding offsets and lengths are UTF-16. Input is a JSON object with
required text (string) and optional language (default en-GB), tone, style, limit,
accepted (personal dictionary words), checks (booleans for grammar, spelling,
punctuation, clarity and tone). The category-specific endpoints select that category
regardless of checks. Dictionaries are loaded once per service. Other English varieties
may receive rule checks but full dictionary support is advertised only for UK and US
English (and locales mapped to them); non-English text receives readability only.

For lexical endpoints use {"word":"sweetener"}. Exact entries are tried before base
forms; a missing entry returns 404. No online lookup or neural inference occurs.
WordNet's permissive notice and SCOWL data notices remain in public/licenses.
Data is loaded from the KaiWriter checkout.

For vocabulary use {"word":"sweetener"}. The response includes the normalized word,
commonness rank, provenance sources and dictionary languages. For prefix completion use
{"prefix":"colo","language":"en-GB","limit":10}. Prefixes are 2–40 characters; at most
20 suggestions, default 10. Default results are dictionary-backed for the selected locale.
Set "includeExtended":true to explicitly include discovery-only vocabulary. This is
prefix completion with optional curated context ranking, not neural sentence prediction.
Version 1.5 accepts an optional `previous` field (one or two English words) on
/v1/predict; it boosts compatible dictionary-backed prefix matches. /v1/next accepts
{"previous":"send the","language":"en-GB","limit":5} and only returns dictionary-confirmed
entries from a small authored phrase table. No context match returns an empty array;
it does not fabricate predictions or store user text. The catalog contains
270,529 distinct source-backed forms, including 80,571 dictionary-backed forms. An exact
catalog match does not imply spellcheck acceptance. The capabilities endpoint exposes
counts and licence links; see [KaiLexicon](KAILEXICON.md) for sourcing and limitations.

### Professional reference (1.7)

    curl -s http://127.0.0.1:7172/v1/professional/lookup \
      -H "Authorization: Bearer $KAIPROOFREAD_API_KEY" \
      -H "Content-Type: application/json" \
      -d '{"term":"consumer unit","pack":"electrical","language":"en-GB"}'

Other examples: POST search with {"prefix":"heat","pack":"plumbing","limit":10},
or {"prefix":"","pack":"construction","limit":50} to browse. POST analyse with
{"text":"The pro forma invoice includes a heat exchanger.","limit":20}. All four
routes use the existing bearer authentication, rate and character budgets; packs
is GET. Optional pack IDs: construction, plumbing, electrical, engineering, business,
technology, academic. Optional language: en-GB or en-US; omitted returns both and shared
terms. Term/prefix length max 80 characters; non-pack prefix min 2 characters.
Search limit 1–50 (default 12); analyse accepts at most 20,000 UTF-16 units and
limit 1–200 (default 100). Lookup returns 404 if no exact entry; search and analyse
return empty arrays when none match. Responses identify `curated-reference-only`
mode; lexical matches are not judgments of correct word choice. Analyse returns
offset, length, original substring and entry list for each match. None of these
routes modifies text, retains documents, approves spelling or calls a provider.
All work even when the optional OEWN pack is not installed. See docs/KAILEXICON.md.

### Professional context (1.8)

POST /v1/professional/context with
{"prefix":"heat","context":"The combi boiler and expansion vessel need inspection.","language":"en-GB","limit":8}.
Returns `mode` (context-supported, explicit-pack, insufficient-context), nullable `pack`,
exact `evidence` terms and read-only `entries`. Optional explicit pack is supported;
prefix must be 2–80 characters with valid English term syntax, context a string of
at most 2,000 UTF-16 units, limit 1–50 (default 8). Context and prefix are metered
under the existing authenticated local quota. Evidence is deterministic and may
abstain; no text is sent to external providers, retained or changed. A context
match does not guarantee a semantically appropriate wording. The complete pack
now contains 308 original curated references in seven domains.

### Semantic dictionary (1.6)

    curl -s http://127.0.0.1:7172/v1/lexicon \
      -H "Authorization: Bearer $KAIPROOFREAD_API_KEY" \
      -H "Content-Type: application/json" \
      -d '{"word":"bank","context":"A financial institution accepts deposits of money.","partOfSpeech":"n","limit":5}'

The new route accepts one English word or up to five words (80 characters total), optional
short contextual text (512 UTF-16 units), part of speech (n/v/a/r), and 1–30 senses.
The response exposes query, matchedForm, match, source, senses, totalSenses, selection,
suggestedSenseId; each sense has relevance.score and evidence. Scores are deterministic
lexical overlaps, not confidence probabilities. Ambiguous or context-free results have
no suggested sense ID (unless the source has only one sense). A fallback record has
null source IDs rather than manufactured identifiers. No suggestions are auto-applied.
The existing /v1/definitions and /v1/thesaurus payloads are unchanged.

Default source: existing compact Princeton WordNet 3.1. Install the stronger full local
pack explicitly, without root package dependency changes:

    npm --prefix packages/kaiproofread run semantic:install -- --download
    # Optional actual-data verification (set the directory if not using the default):
    KAILEXICON_PACK_DIR="$HOME/.config/kai-ai/lexicon/oewn-2025" npm --prefix packages/kaiproofread run test:semantic

The installer verifies the exact npm archive, pack, index and licence files. The server
auto-detects the default installed directory or uses KAILEXICON_PACK_DIR. A configured
corrupt/missing pack fails closed. Capabilities report active source and measured pack
counts; only the separate /v1/lexicon route uses the modern pack. All dictionary
provider calls are disabled; redistributable licensed data is local. Do not expose the
loopback reference service directly to a network.

### Autocorrect preview (1.5)

    curl -s http://127.0.0.1:7172/v1/autocorrect \
      -H "Authorization: Bearer $KAIPROOFREAD_API_KEY" \
      -H "Content-Type: application/json" \
      -d '{"text":"I will recieve teh invoice. I could of left.","language":"en-GB"}'

The response contains `previewText`, UTF-16 `edits`, and remaining
`reviewFindings`. Only lowercase, curated misspellings whose replacement is accepted by
the actual dictionary and whose original is rejected are eligible. Accepted personal words,
links, code, handles, hyphenated identifiers, uppercase tokens and non-English text are not
rewritten. Real-word grammar and semantic suggestions stay for explicit review. Host apps
must verify the original document revision and obtain user confirmation before replacing text.
No confidence percentage or neural model is claimed. The catalog quality audit is exposed
in capabilities, without changing dictionary acceptance or the 270,529 count.

### Text correction and language detection (Phase 11)

    curl -s http://127.0.0.1:7172/v1/correct \
      -H "Authorization: Bearer $KAIPROOFREAD_API_KEY" \
      -H "Content-Type: application/json" \
      -d '{"text":"We could of left earlier. The quote is £1,250.","fix":"all"}'

`fix` is `all` (default), `grammar` or `spelling`. The response has `correctedText`, the
`fixes` applied (offset, length, original, replacement, rule), `held` (findings left for
review) and `heldReasons`. It uses the shared plan in `src/fixPlan.ts`, so the API and the
Fix All button apply exactly the same rules: only rules measured with no false alarms on
1,000 correct sentences and exact fixes on the practice set, and never a change touching
numbers, amounts, dates, addresses, quotations or mid-sentence names
(see [Fix All](KAIPROOFREAD_FIX_ALL.md)). The host app should still let the person undo.

`/v1/language` takes `{"text": "..."}` and returns `language` (or null), `certainty`
(`clear` or `unclear`), the word count and per-language scores. It counts very common
words; under six words, or when two languages score close together, it abstains. It does
not decide UK versus US English.

### Execution modes

Every response carries the header `x-kai-execution-mode`, and `/v1/capabilities` has
`executionMode`. The modes in the brief and where each stands:

| Mode | Status |
|---|---|
| `local-embedded`: the engine inside the app (KaiWriter's background worker) | **In use.** KaiWriter's checks never call this server |
| `local-service`: this server on the same computer, loopback only, bearer key | **Implemented** (this document) |
| `first-party-hosted`: Prowire.io's own servers | **Not built.** Needs owner approval and a budget; see below |
| `external-provider`: Claude or OpenAI with the person's own key | **In use** only for Rewrite with AI and the AI tutor, each with consent and a preview; never as a silent fallback |

### Measured workload (for hosting decisions)

Measured on 2026-12-29 on a 4-core Linux cloud machine with `node server/start.mjs`,
sequential requests, both dictionaries loaded:

| Request | Time per request |
|---|---|
| /v1/proofread, one news sentence | 22 ms |
| /v1/proofread, 352-word passage | 186 ms |
| /v1/correct, 352-word passage | 172 ms |
| CPU used | about 0.14 CPU-seconds per request on average |
| Memory | about 190 MB resident |

What that means for 11.4: 1,000 passage-sized checks use about 3 CPU-minutes. On the
owner's Mac or inside the app that costs nothing extra. For a hosted service, multiply the
measured CPU-seconds by the provider's own published price per vCPU-second, and add any
minimum instance charge: an always-on instance can cost far more than the work itself at
low volumes. No hosted service, region or budget has been chosen, and no prices are quoted
here. The local server must not be exposed to a network; a hosted version needs the items
in "Next milestones" item 6 first.

## Local safeguards

- 20,000 UTF-16 text units; 128 KiB request body; at most 200 findings and 128 accepted words.
- One local bearer key, compared by SHA-256 digests with constant-time comparison.
- Per-process fixed-window allowance: 60 requests and 120,000 text units/minute.
  Only validated text/lexical requests count; health/capabilities do not.
- Every response has `x-kai-execution-mode: local-service`.
- 400 for malformed/invalid JSON, 401 for missing/invalid auth, 404 for unknown route or
  term, 405 for wrong method, 413 for size limits, 415 for non-JSON and 429 for quotas.
- No document storage, analytics, provider calls or request text logging; no-store responses.
- Bind only to loopback. Do not expose this reference server to an untrusted network.
  Local per-process quotas reset on restart, are not billing counters, and do not implement
  production multi-tenant isolation. Do not send passwords or other sensitive fields.

Run the actual HTTP tests using:

    npm --prefix packages/kaiproofread run test:api

## Next milestones

1. Improve real-word contextual precision on a fresh, separately authored held-out corpus.
   Retain the existing grammar/typo benchmark gates and verify desktop/mobile latency.
2. Expand and validate beyond the first 270,529-form discovery catalog (target 500,000+,
   not yet reached). Keep discovery, acceptance, ranked words and thesaurus senses separate.
3. Build on the 1.5 conservative preview and authored contextual prediction with an
   independently measured confidence calibration, fresh held-out corpus and desktop/mobile
   latency measurements. No statistical confidence or next-sentence model is claimed.
4. Package and synchronise a native-friendly SDK for KaiKeys, KaiNotes and KaiHub, then
   compare quality with KaiWriter's reference implementation. No native app deployment
   is implied by a KaiWriter package update.
5. Evaluate Kai AI local neural assistance with a separate opt-in interface for context
   and rewrite. No external provider should be required for routine proofing.
6. Before a cloud or commercial launch: select owner-approved hosting and spend ceiling;
   implement TLS ingress, per-app revocable hashed credentials, persistent quotas,
   request/concurrency limits, load tests, privacy/retention terms, SDK licensing, pricing
   and rollback. A reference server is not a production multi-tenant service.

Current lexical manifest (unchanged): 84,210 ranked words, 74,958 WordNet lookup entries,
five subject packs. These are overlapping datasets, not additive vocabulary counts.

### KaiHub integration status

KaiWriter's 1.5 source branch is stacked on the 1.4 review branch. The KaiKeys 1.4 review
integration is a separate native Swift port plus additive backend adapter to its existing
canonical 1.3.1 semantic grammar engine; it intentionally preserves the larger 502,125-entry
native pack. Version 1.5 is not yet synced to that app. Future convergence must preserve the
semantic engine's own tests rather than blindly overwriting the separate vendored engine.
The literal scanner used in 1.5 originates from the canonical KaiWriter 1.3.1 source commit
acdd91ea5a3fa23812ff1574ce8dc2acd1f2bf23, with additional legacy masking for handles and paths.


## Dictionary Connect (1.9)

The authenticated discovery endpoint returns available local sources, the configured
glossary metadata and fixed official-site URLs. The lookup endpoint accepts only
`term`, optional `language` (en-GB or en-US), and optional `limit` (1–20, default 12).

    curl -s http://127.0.0.1:7172/v1/dictionary/lookup \
      -H "Authorization: Bearer $KAIPROOFREAD_API_KEY" \
      -H "Content-Type: application/json" \
      -d '{"term":"consumer unit","language":"en-GB"}'

The response is local-reference-only: semantic senses, exact catalog presence,
professional references and local glossary entries remain separate; each source
reports found, not-found, unavailable or not-configured. An absent term returns
200 with empty results. The inherited semantic lookup may recognise inflections.
A failed local loader does not remove other sources' results. Glossary matches
are exact, with optional locale filtering, and never imply spelling acceptance.

Optionally set `KAIPROOFREAD_GLOSSARY_DIR` to an absolute directory containing up to
three authorised JSON packs (see [KaiLexicon](KAILEXICON.md) for format). Files are
loaded at startup; invalid JSON, symlinks, duplicate pack IDs or excessive size
fail closed. Restart after editing files. There is no HTTP upload or path parameter.
Browser glossaries are stored separately on the device; the server does not sync them.

Merriam-Webster and Oxford Learner's Dictionaries are manual site links only.
No term, context or key is sent to these sites by the API. No commercial API
integration, licence, scraping, online fallback, or provider account is configured.


## Contextual Language Intelligence (2.0)

The existing `/v1/proofread` and `/v1/grammar` routes include the new context rules
through the shared grammar engine. The original Finding object is unchanged.
For explicit explainable findings, use:

    curl -s http://127.0.0.1:7172/v1/context/analyse \
      -H "Authorization: Bearer $KAIPROOFREAD_API_KEY" \
      -H "Content-Type: application/json" \
      -d '{"text":"The price of the products are rising.","language":"en-GB"}'

The `review-only` response includes only the 2.0 contextual rules, not the full
proofreader. Each finding carries the usual original, suggestion and UTF-16
offset/length, plus `category`, `contextOffset`, `contextLength`, human-readable
`evidence` cue labels and `reviewOnly:true`. Context ranges are in the original
document. Inputs: text (20,000 UTF-16 units maximum), optional BCP 47 language
(default en-GB), and optional integer limit 1–200 (default 200). Non-English
returns no contextual findings. Rules are conservative bounded patterns, not
a general-purpose grammatical parser. New real-word and grammar suggestions
are never applied by the spelling-only autocorrect preview.

    curl -s http://127.0.0.1:7172/v1/context/complete \
      -H "Authorization: Bearer $KAIPROOFREAD_API_KEY" \
      -H "Content-Type: application/json" \
      -d '{"previous":"please let me","prefix":"kn","language":"en-GB","limit":5}'

This separate endpoint accepts 1–4 space-separated English words (120 characters
maximum), optional nonempty prefix (1–40 characters), locale en-GB/en-US, and limit
1–20 (default 5). It returns mode `curated-phrase-completion`, the longest
explicit known suffix (or null), and dictionary-confirmed completion candidates.
Unknown longer phrases do not fall back to a generic final word; results do not
invent words, train on writing, or insert anything. The existing 1–2-word
`/v1/next` and `/v1/predict` request contracts remain unchanged.

Semantic lookup now collapses overlapping inflected evidence and requires at least
two cue families not shared with each competing sense, the existing score threshold
and margin, and no explicit negation/contrast signal. Ambiguous passages abstain.
KaiWriter's Thesaurus shows local evidence when a sense qualifies. This is a
heuristic ranking, not verified substitution or statistical confidence.

The 308-reference portable professional pack remains byte-identical to 1.8;
Dictionary Connect, user-authorised glossaries and manual publisher links remain
unchanged. This release is the TypeScript/Node reference and KaiWriter integration;
native KaiKeys parity is still gated on compiling the previous native review
branch. There is no new hosted service or paid API activation.
