# KaiDocs → KaiWriter consolidation — first implementation checkpoint

**Date:** 31 December 2026

**Status:** local foundation implemented; draft review only. Production migration, retirement and public launch are explicitly NOT approved by this checkpoint.

## Decision and scope

One product, one local document workspace: KaiWriter retains its writer, Reader/PDF Studio, KaiPresent and KaiStudio. KaiDocs becomes a set of shared document-processing capabilities, not a second desktop shell, Next.js application or database inside KaiWriter. Preserve local-first behaviour (`src/lib/deploymentMode.ts` remains `LOCAL_ONLY = true`). Optional connected signing, sharing, vault and review are separate future decisions. Avoid additional PDF libraries, auth services, worker hosts or paid infrastructure in this first slice.

## Source preservation and evidence

| Repository | Main baseline | Tree | Evidence |
|---|---|---|---|
| KaiWriter | `1a188bd366ef498d9c576ad456c4bc4a24c212a7` | `33d87b552464a3a5d42b2ce586e1afac3d8f8d63` | GitHub main read directly; latest scan-corner update PR #161 |
| KaiDocs-Pro | `94c729b5c138f68b6c272f62cbc515c64721ddbd` | `206771ad915c367e57ee6c623c19bc930c257a0a` | GitHub main read directly; Node 24 deployment fix PR #10 |

The local KaiWriter snapshot initially stopped at `18b8791c1b69d22b389361cc6a43747bffb18bed`. The GitHub compare API confirmed six upstream commits (10 changed paths). All 10 files were fetched at the pinned SHA and each exact Git blob hash was checked. `git write-tree` matched upstream `33d87b...` byte-for-byte before editing. An independent local source-only tar archive was created of that exact tree: `KaiWriter-source-baseline-1a188bd.tar.gz` (SHA-256 `83debadd7f1ed0887eaae8e7476796016567b81c88f7106914f3f0349e6e5fde`). It is scratch-local, not a durable full repository/data backup. It contains tracked source only. Source projects are private; no customer data or production credentials were fetched or included. KaiDocs remains untouched at its existing repository and deployment; all 14 observed branch heads retained.

KaiDocs source branches of special relevance: `main` above, `feat/3c-desktop` `22a4177d19af78c493d0b2845d2a5abc466d16c8`, `release/kaidocs-appstore-101` `a616c7e5ba5876b4286bde5521afbb6aa90340bc`, `release/kaidocs-auth-fix` `7af7e20c4e807453ee51e0ab6483f7de23a59456`. Keep all refs and the original standalone deployment; do not archive or delete them yet. The latest observed production KaiDocs Vercel build was READY 22 October 2026, not proof of successful sign-in, database state or customer use.

**Phase 0 remaining:** owner Mac uncommitted files and ignored local state, source history/other branches backup, actual database/storage inventory, restore rehearsal, auth/email/share/signing registrations, active user/recipient/share inventory, costs and production aliases. No production read/write, migration or data deletion has taken place. This is a source-level baseline, not full preservation of real records. Before any retirement, obtain versioned encrypted backups of database + object storage + necessary metadata in an approved private location and verify a representative restore. Never put user data/secrets in Git.

## Feature disposition matrix

| Capability | Direction | Gate |
|---|---|---|
| Local read, search, bookmarks, pages | Keep KaiWriter PDF reader | Existing browser fidelity |
| Rotate, reorder, merge, split, extract | Keep KaiWriter organiser; evaluate KaiDocs preflight/geometry | PDF regression + source preservation |
| Compression, image extraction, scan/OCR | Keep KaiWriter; compare multilingual OCR before adding packs | Benchmark memory/time, text fidelity |
| Standard interactive PDF field filling | **Ported in this checkpoint** | Real browser + native representative PDFs |
| Form authoring / redesign | Defer; port validated KaiDocs author model/roundtrip next | Independent form geometry + field roundtrip |
| Page production (crop, resize, watermark, headers) | Select reusable KaiDocs modules | Preserve original, CropBox and rotation tests |
| Vector/raster redaction | Defer until safety gate; never claim generic secure removal | Adversarial extraction, metadata and incremental updates |
| Review annotations | Keep KaiWriter standard native PDF annotations; preserve cloud sidecar logic separately | Interop, version anchor tests |
| Compare versions | Port local compare only once baseline/version semantics defined | Large document/per-page comparison |
| Personal sign appearance | Keep existing signature tooling | Do not confuse with signed/certified status |
| Multi-recipient signing/audit | Preserve KaiDocs backend; optional connected integration only later | Server-authoritative lifecycle, consent evidence, sender/recipient auth, email delivery |
| Cloud vault / teams / public shares | Preserve existing backend, no schema merger now | Account isolation, version provenance, access control/revocation, backup restore |
| Office conversion | Keep browser conversion; server LibreOffice worker gated separately | Cost, production worker proof, fidelity limits |
| Ask Kai with citations | Future opt-in Kai AI integration | Explicit consent, document privacy, cost/quality |
| Next.js shell / Tauri duplicate | Retire only after all accepted replacement workflows and data migration | User review, rollback, archive strategy |

## Implemented slice: local AcroForm filling

`packages/kaidocs-engine/` provides `@kaihub/document-engine` source, using the existing `pdf-lib` dependency rather than KaiDocs' separate `@cantoo/pdf-lib` fork. Six source modules and the original nine tests are adapted from KaiDocs `src/lib/forms/` and `tests/forms.test.ts` at the exact SHA above; CropBox and WinAnsi helpers are extracted from `src/lib/annotations/coords.ts` and `src/lib/page-production/text.ts`. The package is private; no dependency install, package-lock update or network endpoint is introduced.

KaiWriter Reader now exposes **Fill PDF form…**. It discovers supported named text (single-line, multiline, comb), checkbox, radio, dropdown and option-list fields. The field list is grouped by field descriptor with page labels (not an overlay edit canvas yet). It saves the user's chosen new editable or flattened copy; a user can decline a save without affecting the source. Existing reader annotations must be saved and the resulting copy reopened before form filling, so no unsaved notes are lost. Dialog drafts are held in memory only; the form worker uses transferable buffers, cancellation and a 90-second timeout; export UI prevents duplicate save and unsaved close is guarded. The existing local browser/native save mechanism is reused.

Safety changes over upstream: the original 2 MiB raw-token scan was insufficient for compressed and late objects. This port checks bounded input and scans parsed PDF dictionaries and compressed objects before `getForm`, blocks actions/XFA/signed/encrypted/attachments/nondefault UserUnit, refuses edits to documents with unsupported fields, rejects duplicate/ambiguous names/options, validates supported field values, and verifies editable output against the original field descriptors and expected values. Flattening checks field/widget removal and page count. Required fields must be filled before flattening; editable copies may retain incomplete required fields. No secure-redaction, malware-scan, certificate signature or legal/compliance claim is made. Supported limits: 25 MiB and 100 pages, 500 fields, 1,000 widgets, bounded descriptors, built-in WinAnsi fonts. Some PDFs will be conservatively refused. No cloud service is called by the feature.

## Verification

- Exact source tree baseline confirmed; source archive SHA-256 recorded above.
- Original nine ported engine tests passed against existing `pdf-lib`. Final focused gate: **43 passed** across engine (16), page organiser, annotation, scan and page-corner regressions; 7 additional tests cover compressed objects/actions, XFA, signatures/UserUnit, unsupported fields, required/read-only handling and editable-copy roundtrip/source bytes.
- **4 React dialog tests passed**; validation, distinct export, unsupported-field block, unsaved-close confirmation and cancelled late result.
- Typecheck and Vite production bundle completed; changed-file ESLint checked. Production build retains existing large-chunk/dynamic-import warnings. No automatic feature entitlement or billing added.
- `e2e/kaidocs-forms.e2e.mjs` exercises actual Chromium file selection, worker, editable download, flattened output with independent PDF.js extraction, original file bytes, no external requests, and mobile dialog/unsaved-close. **Not executed successfully on this host:** Chromium wrapper exists but executable `/usr/lib/chromium/chromium` is missing; browser launch failed before both test bodies. Run after `npm run build` with installed Playwright Chromium (`node --test e2e/kaidocs-forms.e2e.mjs`, optional `KW_CHROMIUM_PATH`). Real Mac, iPhone/WebKit, native save dialog and third-party PDF viewer checks remain open.
- Full `vitest run` was started on the baseline before feature changes and showed failures/timeouts; it overlapped preparation, so attribution of every failure to the baseline is not established. It was terminated after an extended run rather than asserting a clean suite. No full-suite success claim. Run full CI on the review branch; investigate baseline failures before promotion.

## Next gate

1. Complete source/production-data preservation and confirmed restore rehearsals before backend or user data changes.
2. Run the full suite and dedicated e2e with a healthy browser; verify representative complex PDFs, native Mac save and iPhone Safari; use real customer documents only with permission.
3. Review the isolated draft branch. Merge into KaiWriter main only after these gates pass and owner approves release. No production deploy, signing, database migration, retirement or domain redirect in this change.
4. Then port authoring and page-production tools one bounded slice at a time; compare OCR, redaction and versioning before adopting; defer connected services to a separate security/cost review.
