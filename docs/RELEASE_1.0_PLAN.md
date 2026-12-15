# KaiWriter 1.0: verified baseline and prioritised plan

Written 15/12/2026 at the start of the 1.0 release programme. Every line below is something I checked in
the repository, the test run, the build or the hosting settings. Nothing is estimated unless it says so.

## Verified baseline (commit `bdbcae2`, `main`)

| Area | Finding |
|---|---|
| Branches | `main` is production; `develop` follows it. Work branch: `claude/great-turing-ps5a2g`. One unmerged branch, `claude/quirky-ritchie-pa70tb` (1 commit), fixes the flaky startup test. It was made from a suggested task in another session. `claude/recommendations` and `feat/backup-and-import` are kept for the owner to delete. |
| Tests | 157 files, 1,056 tests, all passing locally in 44 s. Lint and type check are clean. |
| Build | Builds in about 2.3 s. Warnings: chunks over 500 kB, and 6 dynamic imports that do nothing because the same module is also imported statically. |
| Live | kaiwriter.kainoter.com runs `main`. I deploy by hand with the Vercel CLI; Vercel is not connected to GitHub. |
| Versions | `package.json`, `tauri.conf.json` and `Cargo.toml` all say 0.2.36. **`public/releases.json` says 0.2.26**, so the in-app "What's new" is out of date. |
| Node | CI uses Node 20, Vercel builds on Node 24, and local work uses Node 22. `package.json` sets no `engines` field and there is no `.nvmrc`. |
| Hosting cost signals | The Vercel project uses the **"turbo" build machine** (billed per build minute on paid plans) and Fluid compute. The app is a static SPA with no serverless functions in this repo. |
| Dependencies (production) | `npm audit --omit=dev`: 5 high, 1 low. The high ones are DOMPurify 3.4.17 (sanitiser bypass), postal-mime 4.0.7 (CPU exhaustion on crafted e-mail headers), react-router-dom 7.18.4 (SSR DoS and prototype pollution; this SPA uses neither, but upgrade anyway) and zod (memory exhaustion). The low one is KaTeX (fix needs a major upgrade). Fixes for all the high ones are within semver. |
| Dependencies (dev) | 1 critical (cross-spawn, via tooling) and several moderate, all in lint and build tooling. They don't ship to users. |
| Security headers | CSP, X-Frame-Options DENY, nosniff, Referrer-Policy and Permissions-Policy are set in `vercel.json`. The CSP allows `connect-src` only to self, LanguageTool, Anthropic and OpenAI. |
| Storage | Documents and designs are stored in IndexedDB, scoped per workspace by `storageKey`/`openDb(scope)`. |

## Defects found (data integrity and isolation first)

1. **Print Studio loses its settings** (P0). `PrintDesignStudio.tsx` keeps preset, size, scale, heading, body and calendar month only in component memory. Leaving the section resets them. This is the legacy issue named in the brief, confirmed in the code.
2. **Logo Studio and Business Card Studio are not workspace-scoped** (P0). They use global localStorage keys (`kaiwriter-logo-studio-v1`, `kaiwriter-business-card-v1`), so every workspace on a device shares, and overwrites, one logo and one card.
3. **Large-project crash recovery fails silently** (P0).
   - Document emergency snapshots go to localStorage only and are skipped when the quota is hit.
   - KaiStudio recovery drafts over 3 MB are dropped.
   - A large document or illustration can therefore have no crash copy.
4. **No storage-quota warning** (P0). Workspace protection shows whether storage is persistent, but never how full it is.
5. **Version metadata out of step** (P0, release engineering). See `releases.json` above.
6. **Node version drift** between CI (20), Vercel (24) and local (22) (P0, build reliability).
7. **Flaky startup test.** It fails now and then under CI load; the fix is waiting on a branch (P0, CI reliability).
8. **Ineffective dynamic imports** (P1). Code meant to load later ships in the main chunks.

## Plan, in order

### Stage 1: stability, security and data protection (P0)
- R2: upgrade the vulnerable production dependencies within semver, then re-run tests and the build.
- R3:
  - persist Print Studio settings per workspace;
  - scope Logo Studio and Business Card storage per workspace, with a one-time move of the old device-wide data into the first workspace that opens it;
  - include both in workspace backups.
- R4:
  - when localStorage is full, keep document and design recovery copies in IndexedDB;
  - show storage use and a warning near the quota in Workspace protection.
- R5:
  - standardise on Node 22 LTS (`engines`, `.nvmrc`, CI);
  - sync `releases.json`;
  - port the flaky-test fix;
  - clear the ineffective dynamic imports.

### Stage 2: document fidelity and KaiStudio refinement (P1)
- Grow the existing Word corpus (19 real files plus the fidelity tests) to 25 or more documents covering HTML, TXT and Markdown round trips, with a written list of known losses.
- KaiStudio:
  - justified mixed-style text in PDF;
  - skew transform;
  - path offset and corner rounding where missing.
  
  Each will be verified first; already-working features are kept, not rebuilt.

### Stage 3 results (15 December 2026)
- KaiStudio at 1,001, 5,003 and 10,005 objects: measurements in `docs/KAISTUDIO.md`. Everything works and reopens intact; at 10,000 objects a nudge takes about 160 ms, mostly browser painting.
- Documents (live site, headless Chromium): a 27-page and a 106-page Word document opened in 1.5–3.0 s and 2.4 s; typing 95th percentile 24–48 ms; scrolling had no long tasks.
- **Bug found and fixed:** Export as PDF of the 27-page document took 26–30 s while the 106-page one took 4 s. Short documents are drawn at a higher resolution, and jsPDF's default deflate level searched long runs of white pixels for about 16 s. Using jsPDF's FAST compression for the page pictures brought it to 8.5–9.5 s (the 106-page document stays at 3.5 s); the file grew 12% (6.1 MB to 6.8 MB).

### Stage 3: performance and UI polish (P1)
- Profile with 1,000, 5,000 and 10,000 KaiStudio objects and 200-page documents against the numbers already recorded in `docs/KAISTUDIO.md` and the Stage AM report.
- Fix what the profiles show.

### Stage 4 results (15 December 2026)
- `docs/KAIHUB_INTEGRATION.md`: the KaiBrand Kit and KaiProofread contracts, versioning rules, privacy rules and what is verified.
- Contract tests: `packages/kaibrand-kit/test/contract.test.ts` (fingerprint of the reader that other apps copy, unknown fields ignored, newer versions refused, README field list) and `packages/kaiproofread/test/contract.test.ts` (one version everywhere, result shape pinned, no network).
- The KaiInvoice and KaiNotes copies of the kit reader were compared with the source: identical.

### Stage 4: KaiBrand and KaiHub (P2)
- KaiBrand Kit v1 already round-trips into KaiInvoice (merged) and KaiNotes (merged).
- Next: an integration contract document and versioning rules for the KaiProofread package.

### Stage 5: commercial readiness (P3)
- Release notes, onboarding copy, a free/premium proposal and a beta plan.
- No billing is switched on without approval.

### Stage 5 results (15 December 2026)
- Release notes and the in-app release list cover 0.3.0.
- The privacy document is rewritten for the device-only edition and names the real controls.
- COMMERCIAL_READINESS.md: positioning, a free/premium proposal (nothing enabled), a beta plan,
  verified running-cost facts and the owner's decisions.

## Needs the owner (cannot be done from this session)
- Mac app rebuild and signing (needs a Mac with Xcode and the Apple Developer account).
- Vercel plan, build-machine and billing changes. The turbo build machine above is a cost to review, not something I will change.
- Server-held AI keys and team budgets (a paid server service).
- Independent PDF/X and CMYK validation by a printer or preflight tool.
- Deleting old GitHub branches and making `main` the default branch.
