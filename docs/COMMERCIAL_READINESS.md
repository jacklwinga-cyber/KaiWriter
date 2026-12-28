# KaiWriter commercial readiness (version 0.3.0, 15 December 2026)

This is a proposal for the owner to review. Nothing here is switched on: there is no billing,
no paid limit and no server service in the app.

## Positioning

**KaiWriter: the intelligent document and creative workspace.**

| Pillar | What exists today (verified) |
|---|---|
| Professional documents | Word-style editor with pages, sections, headers and footers, tables with live formulas, equations, references, track changes and mail merge. Word, PDF, HTML, Markdown and text export. |
| Intelligent proofreading | Offline spelling and grammar (UK and US English), readability, personal dictionary. Optional LanguageTool Premium and AI rewriting with the person's own key. |
| Creative vector design | KaiStudio: pen, shapes, Boolean operations, layers, gradients, effects, rich text, artboards, 10,000-object scenes. |
| PDF and reading | PDF reader and tools, OCR, searchable PDF export. |
| Business branding | Brand Studio profiles, logo variations, icon sets, stationery and the KaiBrand Kit file. |
| KaiHub interoperability | KaiBrand Kit imports into KaiInvoice and KaiNotes (both merged). KaiProofread package with a tested contract. |
| Privacy, local first | Everything is stored in the browser. No account, analytics or server calls unless the person turns on an online service. |

## Free and premium proposal (not enabled)

Keep everything needed to write, check, design and export free. Charge only for things that
cost money to run or that save professionals real time.

| Free | Premium (proposal) |
|---|---|
| Editor, all exports, offline proofreading, KaiStudio, Brand Studio, PDF tools, OCR, encrypted backups | Managed AI (no own key needed) with a monthly allowance |
| AI with the person's own key | Premium template packs and commercial brand kits |
| One brand profile at full quality | Team brand profiles and shared templates (needs a cloud service) |
| | KaiProofread API access for other apps |
| | KaiHub business bundle with KaiInvoice and KaiNotes |

Each premium item needs an owner decision first: managed AI and team features need a server
service with its own running costs, and none of them exists yet.

## Beta plan

**Updated 28/12/2026:** the full beta plan, the frozen release candidate checklist, targets and the tester pack are in [`docs/beta/`](beta/KAIWRITER_BETA_PLAN.md). The outline below is the earlier version.

1. **Closed beta (2–4 weeks, 10–20 people):** writers, small businesses and students. Give
   them the live site and a short feedback form. Ask for Word files that open badly (with
   permission), so they can join the compatibility corpus.
2. **Measure:** files that fail to open, crash-recovery prompts, export complaints. The app has
   no analytics, so this relies on what testers report.
3. **Fix and repeat,** then an open beta with a "Report a problem" link.
4. **1.0 when:** no data-loss reports, the corpus passes, and the Mac app is signed.

## Running costs

**Verified (Vercel project settings, 15 December 2026):**
- KaiWriter is a static site: no server functions, no database, no background jobs. Pages
  are served from Vercel's cache.
- Web Analytics and Speed Insights are registered on the project but have no data, because
  the app loads neither script.
- The project's build machine is set to the Turbo size (30 CPUs). Larger build machines
  cost more per minute than the standard one; Vercel's pricing page has the current rates.

**Estimate, not from billing:** with no functions and no analytics, KaiWriter's own monthly
cost should be mainly build minutes plus bandwidth. The last five builds took 24–34 seconds
each on the Turbo machine (Vercel deployment records).
Check the real figures on Vercel's Usage page; I cannot see your billing.

**Owner decisions:** whether to move builds to the standard machine (slower builds, lower
cost), and whether to remove the unused Analytics and Speed Insights from the project. I have
changed neither.

## Owner decisions before 1.0

- Mac app rebuild, signing and notarisation (needs a Mac and the Apple Developer account).
- Independent PDF/X and CMYK checks by a printer or preflight tool.
- Whether to offer managed AI or team features (server service and costs).
- Connecting Vercel to GitHub so merges into `main` deploy on their own.
- GitHub tidy-up: delete old branches and make `main` the default branch.
