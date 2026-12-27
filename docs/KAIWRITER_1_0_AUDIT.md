# KaiWriter 1.0 Professional Workspace: Phase 0 audit

Date: 27 December 2026. Checked against the code itself, not earlier reports.

## 1. Actual state

| Item | State |
|---|---|
| Production branch | `main` (the only branch deployed to kaiwriter.kainoter.com) |
| Production commit | `b9b1636` (Merge PR #97), build id `1.0.0-533eff0f03bf`; the live `/build.json` matches a clean build of that commit |
| App version | 1.0.0 (unchanged since the 1.0 release, although much has shipped since) |
| Release tags | None. Deployments are not tagged. |
| `develop` branch | Last change 17 Dec; everything in it is already in `main`. Not used. |
| Remote branches | 56. All but 8 are fully merged into `main`. |
| Uncommitted changes | None in the main checkout. Leftovers from 27 Dec were saved to `backup/leftover-changes-2026-12-27` (marked "do not merge"). |
| Feature flags | None. Optional services are switched by `VITE_*` settings (Supabase sign-in and sync, site URLs, build ids). |
| Hosting | Vercel (static build plus headers in `vercel.json`). Supabase holds the optional account, sync and AI functions (`supabase/functions`, `supabase/migrations`). |
| Automated tests | 221 unit test files with 1,732 tests (Vitest, jsdom), and 44 real-browser tests (Playwright, `e2e/real-world.e2e.mjs`). GitHub Actions runs typecheck, tests and build on every PR. |

### Open pull requests

| PR | What | State | Recommendation |
|---|---|---|---|
| #62 | Kai AI v0.9 offline proofreading in the editor | Draft; its base (`claude/kaiproofread-3`) is already in `main` | Re-check against current KaiProofread in Phase 4; retarget to `main` or close if superseded |
| #63 | Local AI research and optional on-device models | Mergeable | Evaluate in Phase 5 (8 GB Mac measurements) |
| #64 | KaiHub language platform: shared packs and updates | Mergeable | Evaluate in Phase 4/5 |
| #67 | Fresh held-out proofreading benchmark | Mergeable | Use as the Phase 4 held-out set; merge first in Phase 4 |
| #68 | Make kaiwriter.com the main address | Mergeable | Keep unmerged: the owner chose to stay on kaiwriter.kainoter.com |

### Branches not in `main` (no open PR)

| Branch | What | Finding |
|---|---|---|
| `feat/backup-and-import` (29 Nov) | Early backup, Markdown and Word import | Superseded: `main` has its own, larger versions (`workspaceBackup.ts`, `protectedBackup.ts`, the Word importers) |
| `claude/quirky-ritchie-pa70tb` (14 Dec) | Flaky startup test fix | Superseded: the same double import was removed in `main` |
| `backup/leftover-changes-2026-12-27` | Uncommitted leftovers kept safe | Keep; do not merge |

Nothing has been deleted. Deleting the superseded branches needs the owner's approval.

## 2. Critical findings (data safety)

These two problems, raised in the brief, are confirmed in the live code (`src/lib/workspaceBackup.ts`, `src/lib/protectedBackup.ts`):

1. **KaiPresent presentations are not in the workspace backup.** The backup writes documents, versions, comments, folders, business library, calendar, logos, studio drafts, fonts, brand profiles and designs. It does not read the `presentations` store. A person who restores a backup loses every presentation without warning.
2. **A fixed 60 MB limit.** Both the plain and the protected backup refuse to run above 60 MB. A workspace with many site photographs cannot be backed up at all.
3. Also missing from the backup: the personal dictionary (`kaiwriter-dictionary-addons-v1`), autocorrect entries, saved signatures, writing settings and KaiAcademy progress.

These are release blockers (brief Phase 3). They are the next work item.

## 3. Proposed release process

1. Each change goes on its own branch with a pull request into `main`.
2. GitHub's checks (typecheck, unit tests, build) must pass, and the full browser tests are run before a merge.
3. The owner says "Merge and deploy N". Only then is it merged and deployed from a clean copy of `main`.
4. After deploying, the live `/build.json` is compared with the build of the merged commit.
5. **New:** each deployment gets a tag (`deploy-YYYY-MM-DD-<build id>`) and a line in `docs/DEPLOYMENTS.md`, so every live version can be traced to its commit. Waiting for the owner's approval before the first tag is pushed.
6. The `develop` branch is retired from the process (not deleted).

## 4. Feature maturity register

Classes from the brief: 1 verified independently, 2 implemented but needs more testing, 3 partial, 4 behind a flag, 5 in development, 6 experimental, 7 broken, 8 not implemented.

How the classes were decided:
- **1 Verified** only where automated real-browser tests pass *and* the owner confirmed it on the live site.
- **2** where it is in the app with automated tests, but no person has checked it end to end in real use. This is most features; it is the honest position, not a sign they are broken.
- **3** where a real gap is known (listed).
- Nothing uses feature flags (class 4 is empty).
- Class 5 is the open PRs above. Class 7 is the backup gaps in section 2.

The list comes from KaiAcademy's feature registry (`src/lib/academy/featureRegistry.ts`), which names each feature's tests. Note: the KaiAcademy entry still says "Milestone 1", although Milestone 2 is now live; it will be updated in Phase 10.

| Class | Features |
|---|---|
| 1 Verified | 3 |
| 2 Needs more testing | 69 |
| 3 Partially implemented | 3 |
| 6 Experimental | 2 |
| 8 Not implemented | 2 |

| Feature | Area | Class | Tests | Evidence / limits |
|---|---|---|---|---|
| Dashboard | Dashboard and files | 2 Needs more testing | `navigationPanels.test.tsx`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Move the side panel | Dashboard and files | 2 Needs more testing | `resizablePanel.test.tsx`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| New blank document | Dashboard and files | 2 Needs more testing | `documentStore.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Document templates | Dashboard and files | 2 Needs more testing | `templateCatalog.test.ts`, `src/data/templates/designed/__tests__/designedTemplates.test.ts`, `src/data/templates/designed/__tests__/forms.test.ts` | Unit tests only; no real-browser test yet |
| Open a file | Dashboard and files | 2 Needs more testing | `openAnyFile.test.ts`, `readerFormats.test.ts`, `wordBinary.test.ts` | Unit tests only; no real-browser test yet |
| File safety check | Dashboard and files | 2 Needs more testing | `fileSafety.test.ts` | Unit tests only; no real-browser test yet |
| Folders | Dashboard and files | 2 Needs more testing | `folderStore.test.ts` | Unit tests only; no real-browser test yet |
| Search all documents | Dashboard and files | 2 Needs more testing | `searchStore.test.ts` | Unit tests only; no real-browser test yet |
| Trash and restore | Dashboard and files | 2 Needs more testing | `documentStore.test.ts` | Unit tests only; no real-browser test yet |
| Backups | Dashboard and files | 3 Partially implemented | `protectedBackup.test.ts`, `recoveryStore.test.ts`, `largeRecovery.test.ts` | Leaves out presentations, personal dictionary, autocorrect, saved signatures and writing settings; refuses workspaces over 60 MB |
| Travel mode | Dashboard and files | 2 Needs more testing | `travelMode.test.ts`, `portableDocument.test.ts` | Unit tests only; no real-browser test yet |
| Business library | Dashboard and files | 2 Needs more testing | `businessCompatibility.test.ts` | Unit tests only; no real-browser test yet |
| Save as a Word document | Documents | 3 Partially implemented | `docxFidelity.test.ts`, `genuineWord.test.ts`, `wordWorkflow.test.ts` | Checked by automated fidelity corpus; not yet opened in Microsoft Word or Pages by a person |
| Send and export | Documents | 2 Needs more testing | `src/lib/sendExport/__tests__/attachments.test.ts`, `shareFile.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Print with preview | Documents | 2 Needs more testing | `printOptions.test.ts`, `pdfPagination.test.ts` | Unit tests only; no real-browser test yet |
| Text formatting | Documents | 2 Needs more testing | `exportHomeFormatting.test.ts`, `fontSizeSelection.test.tsx` | Unit tests only; no real-browser test yet |
| Styles | Documents | 2 Needs more testing | `styles.test.ts` | Unit tests only; no real-browser test yet |
| Bulleted and numbered lists | Documents | 2 Needs more testing | `docxFidelity.test.ts` | Unit tests only; no real-browser test yet |
| Alignment and line spacing | Documents | 2 Needs more testing | `paragraphFormat.test.ts` | Unit tests only; no real-browser test yet |
| Find and replace | Documents | 2 Needs more testing | `findReplace.test.ts` | Unit tests only; no real-browser test yet |
| Margins, orientation and paper size | Documents | 2 Needs more testing | `layoutTab.test.ts`, `sections.test.ts` | Unit tests only; no real-browser test yet |
| Headers, footers and page numbers | Documents | 2 Needs more testing | `headerFooter.test.ts` | Unit tests only; no real-browser test yet |
| Page colour, borders and watermark | Documents | 2 Needs more testing | `designTab.test.ts` | Unit tests only; no real-browser test yet |
| Table of contents, footnotes and captions | Documents | 2 Needs more testing | `references.test.ts` | Unit tests only; no real-browser test yet |
| Equations | Documents | 2 Needs more testing | `equations.test.ts`, `equationCalc.test.ts` | Unit tests only; no real-browser test yet |
| Shapes, text boxes and icons | Documents | 2 Needs more testing | `insertParity.test.ts`, `drawingLines.test.ts` | Unit tests only; no real-browser test yet |
| Mail merge | Documents | 2 Needs more testing | `mailingsTab.test.ts`, `mergeFieldWorkflow.test.ts` | Unit tests only; no real-browser test yet |
| Track changes | Documents | 2 Needs more testing | `trackChanges.test.ts`, `wordReview.test.ts` | Unit tests only; no real-browser test yet |
| Comments | Documents | 2 Needs more testing | `commentThreads.test.ts` | Unit tests only; no real-browser test yet |
| Compare documents | Documents | 2 Needs more testing | `compareDocuments.test.ts`, `wordDiff.test.ts` | Unit tests only; no real-browser test yet |
| Signatures | Documents | 2 Needs more testing | `savedSignatures.test.tsx`, `signaturePosition.test.ts` | Unit tests only; no real-browser test yet |
| Convert to another format | Documents | 2 Needs more testing | `documentConversion.test.ts`, `markdownDocument.test.ts`, `rtfDocument.test.ts` | Unit tests only; no real-browser test yet |
| Working offline | Documents | 2 Needs more testing | `localOnly.test.tsx`, `pwa.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Insert a table | Tables | 1 Verified | `tablePickerLogic.test.ts`, `e2e/real-world.e2e.mjs` | Owner-reported bugs fixed and confirmed; drag-to-move re-tested on live site 27 Dec |
| Table styles, shading and borders | Tables | 1 Verified | `tableWordLook.test.ts`, `e2e/real-world.e2e.mjs` | Owner: "Yes it works" (Table Design opens automatically, border styles) |
| Rows, columns, merge and size | Tables | 2 Needs more testing | `tableAlignExport.test.ts`, `tableSplitConvert.test.ts` | Unit tests only; no real-browser test yet |
| Delete a table or part of it | Tables | 2 Needs more testing | `tableDelete.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Table formulas | Tables | 2 Needs more testing | `tableFormula.test.ts`, `tableFormulaField.test.ts` | Unit tests only; no real-browser test yet |
| Tables across pages | Tables | 1 Verified | `e2e/real-world.e2e.mjs` | Owner: "Yes it works" (tables break across pages) |
| Paste a table keeping its look | Tables | 2 Needs more testing | `paste.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Insert pictures | Pictures | 2 Needs more testing | `imageImport.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Picture tools | Pictures | 2 Needs more testing | `pictureFormat.test.ts`, `src/components/editor/nodes/__tests__/imageCrop.test.ts` | Unit tests only; no real-browser test yet |
| Take Photo and Scan Document | Pictures | 2 Needs more testing | `documentScan.test.ts` | Unit tests only; no real-browser test yet |
| Read scans as text (OCR) | Pictures | 2 Needs more testing | `documentOcr.test.ts` | Unit tests only; no real-browser test yet |
| Spelling and grammar | Proofreading | 2 Needs more testing | `liveProofreading.test.tsx`, `grammarRules.test.ts`, `proofreadBenchmark.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Clarity and tone | Proofreading | 2 Needs more testing | `clarityTone.test.ts` | Unit tests only; no real-browser test yet |
| Thesaurus | Proofreading | 2 Needs more testing | `kaiLexicon.test.ts` | Unit tests only; no real-browser test yet |
| Word count and readability | Proofreading | 2 Needs more testing | `readability.test.ts` | Unit tests only; no real-browser test yet |
| UK and US English | Proofreading | 2 Needs more testing | `englishVariants.test.ts` | Unit tests only; no real-browser test yet |
| AutoCorrect | Proofreading | 2 Needs more testing | `autoCorrect.test.ts`, `autoFormat.test.ts` | Unit tests only; no real-browser test yet |
| Check Accessibility | Accessibility | 2 Needs more testing | `accessibility.test.ts` | Unit tests only; no real-browser test yet |
| Kai Assist rewrite | Kai AI | 6 Experimental | `aiRewrite.test.ts`, `rewriteCore.test.ts` | Needs an internet connection and an AI service set up in settings; nothing is sent until you turn it on. Suggestions must be checked. |
| KaiStudio design canvas | KaiStudio design | 2 Needs more testing | `kaistudioEngine.test.ts`, `kaistudioWorkspace.test.ts`, `kaistudioLayers.test.ts` | Unit tests only; no real-browser test yet |
| Colours, gradients and effects | KaiStudio design | 2 Needs more testing | `kaistudioStyle.test.ts` | Unit tests only; no real-browser test yet |
| Export designs | KaiStudio design | 2 Needs more testing | `kaistudioExport.test.ts` | Unit tests only; no real-browser test yet |
| Print production | KaiStudio design | 2 Needs more testing | `printProduction.test.ts` | Unit tests only; no real-browser test yet |
| Calendars and planners | KaiStudio design | 2 Needs more testing | `calendars.test.ts` | Unit tests only; no real-browser test yet |
| Logo Studio | Brand Studio | 2 Needs more testing | `logoStudio.test.tsx`, `iconFormats.test.ts` | Unit tests only; no real-browser test yet |
| Brand profiles and KaiBrand Kit | Brand Studio | 2 Needs more testing | `brandProfile.test.ts`, `kaibrandKit.test.ts` | Unit tests only; no real-browser test yet |
| Business cards | Brand Studio | 2 Needs more testing | `businessCard.test.ts` | Unit tests only; no real-browser test yet |
| KaiPresent presentations | KaiPresent | 2 Needs more testing | `kaipresentModel.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Presentation templates | KaiPresent | 2 Needs more testing | `kaipresentLayouts.test.ts` | Unit tests only; no real-browser test yet |
| Slideshow and presenter view | KaiPresent | 2 Needs more testing | `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Animations and transitions | KaiPresent | 2 Needs more testing | `kaipresentAnimation.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| PowerPoint files | KaiPresent | 3 Partially implemented | `kaipresentFiles.test.ts`, `kaipresentImport.test.ts`, `e2e/real-world.e2e.mjs` | PowerPoint export checked with python-pptx and LibreOffice only; never opened in Microsoft PowerPoint or Keynote |
| Slides from an idea or a document | KaiPresent | 2 Needs more testing | `kaipresentOutline.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Story Studio | KaiPresent | 2 Needs more testing | `kaipresentStory.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Diagrams | KaiPresent | 2 Needs more testing | `kaipresentDiagrams.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Check and assist | KaiPresent | 2 Needs more testing | `kaipresentAccessibility.test.ts`, `kaipresentAssist.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Slides from KaiInvoice and KaiHub apps | KaiPresent | 2 Needs more testing | `kaipresentKaiHub.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| Real-time collaboration on presentations | KaiPresent | 8 Not implemented | — | Needs a decision on hosting and running costs before it is built. |
| Calendar | Calendar | 2 Needs more testing | `calendar.test.ts`, `calendarImport.test.ts`, `e2e/real-world.e2e.mjs` | Unit tests and a real-browser test |
| PDF reader | Reading and PDFs | 2 Needs more testing | `pdfSearch.test.ts`, `pdfTextLayer.test.ts` | Unit tests only; no real-browser test yet |
| Organise PDF pages | Reading and PDFs | 2 Needs more testing | `pdfOrganise.test.ts` | Unit tests only; no real-browser test yet |
| Open emails | Reading and PDFs | 2 Needs more testing | `emailFile.test.ts` | Unit tests only; no real-browser test yet |
| Tell me what you want to do | Shortcuts | 2 Needs more testing | `wordShortcuts.test.ts` | Unit tests only; no real-browser test yet |
| Keyboard shortcuts list | Shortcuts | 2 Needs more testing | `wordShortcuts.test.ts` | Unit tests only; no real-browser test yet |
| KaiAcademy learning centre | Shortcuts | 6 Experimental | `kaiacademy.test.ts` | Milestone 1: quick guides and course plan; full courses and guided tutorials come next. |
| Guided tutorials inside the app | Shortcuts | 8 Not implemented | — | KaiAcademy Milestone 2. |

## 5. What this audit did not check

- Real Microsoft Word, PowerPoint, Pages or Keynote: not available in this environment. Those checks need the owner's Mac.
- iPhone and Safari on a real device: needs the owner.
- The 8 GB Mac's speed and memory: needs the owner.
