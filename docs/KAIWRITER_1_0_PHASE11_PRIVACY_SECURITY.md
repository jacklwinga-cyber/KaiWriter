# KaiWriter 1.0 — Phase 11: privacy, collaboration and security

Checked against KaiWriter 1.0.0 (main at `37d5420`), 28/12/2026. Where something was measured, the result is given. Where something could not be checked from here, that is said too.

## 11.1 Local-first operation

| Item | Result |
|---|---|
| Essential work offline | **Yes, tested.** Browser tests cut the network after the app loads, then: edit a document, add a photo, save and export it; make, play and save a presentation. Proofreading, KaiLexicon, the thesaurus, OCR, file conversion, Compare and the review round trip below all run on the device. |
| The four kinds of processing kept apart | **New: Settings ▸ Where your data goes.** It lists every place KaiWriter can send data, in four groups: on this device, optional online processing, external AI services and cloud sync. For each one it says what is sent, when, and to which host. It is built from one list (`src/lib/privacy/dataFlows.ts`). |
| The list stays true | **New test** `dataFlows.test.ts`. It fails if the code sends requests to a host that isn't on the list, or if the site's Content-Security-Policy allows a host that isn't on the list. It also fails if any screen promises that nothing "never leaves your device". The policy allows exactly three outside hosts: LanguageTool Premium, Anthropic and OpenAI. Each is used only with the person's own account or key and their agreement for that request. Keys are kept in memory and forgotten on reload. Backups never include them. |
| No absolute privacy promises | **Fixed 3 claims.** The landing page said "online assistance [is] paused in this edition". That was wrong: optional LanguageTool Premium and Kai AI exist. It now says exactly when text is sent. "Your work stays on this device" and "Everything stays on this device" became "stored on this device". Messages about one tool ("Comparing happens on this device; nothing is sent anywhere") were checked and left: they are true for that tool. |
| Cloud sync | **Not available in this edition.** It is switched off in code (`LOCAL_ONLY = true`), so sign-in, sync, checkout and the free online LanguageTool path cannot run. The security policy would block them anyway. Work moves between devices with a backup file, which can be encrypted. |

## 11.2 Collaboration, step by step

| Stage | Status |
|---|---|
| 1. Local comments, revisions, tracked changes | **Available.** Comments with replies and resolve, Track Changes with accept and reject, Compare and Combine. |
| 2. Portable sharing and feedback | **Available, now tested from start to finish.** New browser test: comment on words and track an addition, save as Word, then open that Word file as the reviewer would. The comment and the change are both there, the reviewer accepts the change, and no server is contacted. |
| 3. Optional secure device sync | **Not built.** It needs hosting, sign-in and encrypted storage, all of which cost money. Waiting for your decision. |
| 4. Shared team workspaces | **Not built.** It depends on stage 3. |
| 5. Real-time collaboration | **Not built.** The brief says only when customers clearly want it. |

None of this is required for working alone.

**Bugs found and fixed by the stage 2 test:**
- **Comments hidden on opening:** a document that opened with comments showed no comment cards until you typed something or pressed Show Comments. This affected every reopened document, not only Word files. The comments now show as soon as it opens (`CommentsPlugin.tsx`).
- **Confusing message on opening a Word file with tracked changes:** "Run style with ID KWRevision0 was referenced but not defined". That came from KaiWriter's own temporary marks, not from the file. It is no longer shown. Regression test: `reviewRoundTrip.test.ts`.

**Noted, not changed:** a tracked change made in KaiWriter is accepted with Review ▸ Accept All. A tracked change in a Word file you open is accepted under Review ▸ Word changes. Two places for one job is confusing. Merging them is a separate piece of work.

## 11.3 Security audit

| Area | Finding | Evidence |
|---|---|---|
| Authentication and authorisation | No accounts are active, because sign-in is switched off in code. The device PIN is an app lock (PBKDF2, 120,000 rounds), not encryption, and the landing page says so. | `deploymentMode.ts`, `pinAuth.ts` |
| Local data handling | Documents are kept in the browser's IndexedDB, separately for each workspace. Restoring a backup adds to what is there and never deletes. | `workspaceBackup.ts`, existing backup tests |
| API credentials | Keys are kept in memory only, for one workspace, and forgotten on reload. They are never put in a backup (the backup screen says so). **New CI step** `scripts/check-bundle-secrets.mjs` scans the built app for provider keys, private keys and any token that isn't the public "anon" kind. It found none in 322 built files or in the live site's code. | `bundleSecrets.test.ts`, `.github/workflows/ci.yml` |
| Content-Security-Policy | Strict: scripts only from the site itself; no plugins, frames or outside forms; the page cannot be shown inside another site. Inline styles are allowed because the interface uses them. Checked on the live site, which also sends HSTS (forces secure connections), X-Frame-Options and nosniff. | `vercel.json`; live response headers |
| Dependency vulnerabilities | `npm audit --omit=dev`: **0 vulnerabilities**. CI fails on high or critical ones. | CI |
| Untrusted file processing | Files are checked before opening, and Word macros are never run. Pasted and opened HTML is cleaned (DOMPurify plus KaiWriter's own rules). **2 bugs fixed:** an HTML file with a picture from another website outside any paragraph would not open (raw "Lexical error #282"), and an HTML file with a `javascript:` link was refused completely. Both now open, with the dangerous parts removed and the words kept. | `untrustedHtml.test.ts`; new browser test |
| Cross-site scripting | New browser test pastes, then opens, a page containing a script, event handlers, a `javascript:` link, a frame, an SVG with `onload`, outside pictures and backgrounds, a meta refresh and an outside stylesheet. Nothing runs, nothing outside KaiWriter is contacted, the page doesn't navigate away, and the words survive. | `e2e/real-world.e2e.mjs` |
| Data sanitisation | Same cleaning for paste, HTML, Word, Markdown and presentation text. Saved documents are checked again on load: only web, email, phone and bookmark links are allowed. | `sanitizeDocumentHtml.ts`, `validateDocument.ts` |
| Encryption | A protected backup uses AES-256-GCM with a key derived from your password (PBKDF2-SHA-256, 600,000 rounds). Documents on the device are not encrypted: they are as safe as the device and its browser profile, and the app says so. | `protectedBackup.ts` |
| Storage isolation | Each workspace has its own stores and keys. Existing tests cover studio drafts, Print Studio and erasing a workspace. | `studioIsolation.test.tsx`, `workspaceErase.test.ts` |
| User consent | Every online or AI request needs your own key or account and agreement for that request. There's a daily AI limit, and 0 switches AI off. There is no automatic fallback to an online service. | Kai AI routing tests |
| Account separation | Workspaces are separate. There are no accounts in this edition. | — |

**For you to decide** (I changed nothing outside the code):
- The live site still contains the Supabase project address and its public "anon" key, although the app never uses them. That key is designed to be public, so this is not a leak. Removing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the Vercel production settings would take them out of the next build.
- If sync is ever switched on, first check the database's row-level security rules, which stop one person reading another's data. I couldn't reach the Supabase project from here, so I haven't checked them.

## Checks run for this change

- Type check and `eslint .`: clean.
- Unit tests: **1,790 of 1,790 passed** (231 files), including 11 new ones.
- Browser tests: **60 of 60 passed**, including 2 new ones (untrusted content; review without a server).
- Built-app secret scan: none found in 322 files.
