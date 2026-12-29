# KaiHub flagship workflow: quotation to proposal (Phase 16), 29 December 2026

KaiInvoice is the source of every price, VAT amount, CIS deduction, total and deposit. KaiWriter and KaiPresent copy those figures exactly and never work them out again. Anything the quotation does not hold appears as a **[bracketed]** part for you to fill in. Send and export warns about any that are still left.

## The eleven steps

| # | Step | Status | Evidence |
|---|---|---|---|
| 1 | Approved quotation in KaiInvoice | **Waiting for KaiInvoice#34 to be merged.** "Send to KaiPresent", which saves the `.kaiquote.json` file, exists only on that PR. Production KaiInvoice cannot make the file yet. | PR #34 is open and draft, can merge cleanly (1 commit ahead of main, 0 behind), and its own 3 tests pass. Its quotation code is identical to KaiWriter's (`npm run kaihub:check-quote-kit`). |
| 2 | Quotation opened in KaiWriter | Works. Dashboard ▸ Open, choose the file; KaiWriter only reads it. | `kaihubWorkflow.test.ts` (4 tests); browser test "KaiHub flagship workflow with KaiInvoice’s own file" |
| 3 | Customer proposal | Works. It has sections for about the work, photographs, specification, costs, payment terms and next steps. | Same tests, plus "Quotation to proposal" |
| 4 | Company branding | Works (Layout ▸ Document branding, from a brand profile) | "Quotation to proposal" |
| 5 | Project photographs | Works (Insert ▸ Pictures). They reach the PDF and Word files. | "Quotation to proposal" |
| 6 | KaiProofread correction | Works, on this device | "Quotation to proposal" |
| 7 | Optional Kai AI writing improvement | Works only if you set it up, with your own key. Before anything is replaced, the preview warns if a rewrite changes an amount or drops a name. | "AI rewrite check …"; "Kai AI: Settings shows where each kind of help runs …" |
| 8 | Word and PDF files | Works. The browser test checks every figure in both files. | "Quotation to proposal" |
| 9 | Optional KaiPresent slides | Works, from the same file (KaiPresent ▸ From KaiHub apps) | "KaiPresent from KaiHub apps"; the flagship browser test |
| 10 | Preparing files to email | Works. Files can be downloaded or given to the device's share menu. An email draft never carries attachments, and KaiWriter never says a file was sent. | "Quotation to proposal" (both files prepared; no unfilled parts left) |
| 11 | Complete project backup | Works. The proposal, its photographs, the branding and the presentation all come back on an empty device. | "Quotation to proposal"; "workspace backup: a presentation and a document …" |

## What Phase 16 added

- **A test with a real KaiInvoice file.** Before, every test used a quotation typed by hand into KaiWriter's own tests. Now KaiInvoice's real export code (from PR #34) makes a file from an invented quotation, `src/lib/__tests__/fixtures/Estimate-DEMO-Q-117.kaiquote.json`. It has CIS, a deposit and a part price of £245.10. KaiWriter's unit and browser tests open that file and check two things:
  - every KaiInvoice figure appears exactly, in the proposal and in the slides;
  - no other amount appears anywhere.
- **`npm run kaihub:check-quote-kit`.** It checks that the quotation code in KaiInvoice is identical to KaiWriter's, so the app that writes the file and the app that reads it apply the same checks. It fails if a copy is missing or differs.

  Today, PR #34's copy is identical. KaiInvoice main has no copy yet.

## 16.2 Shared intelligence without a cloud service

Everything in this workflow runs on the device, and the browser test confirms that no request leaves the app:
- the quotation is passed as a file you save and open;
- proofreading uses KaiProofread on the device;
- branding comes from a KaiBrand Kit file;
- the backup is a file.

The shared code goes to other apps as copies that are checked:
- KaiProofread, with `npm run language:check-copies`;
- the quotation code, with `npm run kaihub:check-quote-kit`;
- the KaiBrand Kit reader.

There is no central server to pay for, and none is needed.

## Waiting for your decision

- **KaiInvoice#34 ("Send a quote or invoice to KaiPresent").** Step 1 needs it. Merge it only if you choose to, after reviewing it. Until then, the first step of the workflow is not available to customers.

## Not checked

- An actual email being sent; KaiWriter does not send email itself.
- The share menu on a real phone.
- Approval of the quotation inside KaiInvoice. The file carries no "approved" mark, so KaiWriter cannot tell an approved quotation from a draft. Adding one would be a change to the quotation format in both apps.
