# KaiWriter 1.0, Phase 9: real-world business workflows

Phase 9 tests whole jobs the way the owner does them, from start to finish in the built app, and
fixes what got in the way. Every result below comes from an automated run in Chromium against the
built app (`e2e/real-world.e2e.mjs`), which opens the files the app produces.

All quotation data in the tests is **demonstration data**: made-up customers, addresses and prices,
labelled "(demo)" or "DEMO-" so it can never be mistaken for a real job.

## 9.1 Flagship workflow: quotation to customer proposal

**Before this phase, a KaiInvoice quotation could only become slides (KaiPresent). KaiWriter
documents could not open it at all.** It now opens as a proposal document.

How it works for the person:

1. In KaiInvoice, a quote or invoice is saved as a KaiQuote file (`.kaiquote.json`).
2. In KaiWriter, **Open** that file. It becomes a proposal document.
3. **Layout ▸ Document branding ▸ Use a brand profile** adds the business's branding.
4. They replace the `[bracketed]` parts with photographs and their own words.
5. **Send and export** prepares the PDF and Word files for e-mail.

What the proposal holds, and where each part comes from:

| Part | Source |
|---|---|
| Title, customer name and address, date, valid-until date | The quotation |
| About the work | The quotation's job description |
| Specification | The quotation's line details, then `[Add materials, finishes and measurements]` |
| Costs table: every line, subtotal, VAT, CIS, total, deposit | The quotation's own figures, written exactly |
| Payment terms | The quotation's notes, or `[Add your payment terms]` |
| Site photographs, next steps | `[placeholders]` for the person to fill in |
| Company name, address, contact line, VAT number | The quotation |

The rules it keeps:

- **Every figure is the quotation's own, copied exactly; nothing is worked out again.**
  - Money travels as whole pence, so nothing is lost to rounding.
  - When a quotation's totals don't add up, the proposal shows them unchanged and warns the person.
    It never "corrects" a figure.
  - A note under the table says: "These figures come exactly from estimate DEMO-0042 in KaiInvoice.
    To change a price, change it in KaiInvoice and send the quotation again."
- **Nothing is invented.** Whatever the quotation doesn't hold becomes a `[placeholder]`, never
  made-up text. A unit test checks that no payment terms such as "30 days" appear.
- A CIS line appears only when the quotation has a CIS deduction.
- Files that aren't quotations are refused with a reason.

### The 13 steps, as tested

Measured in the test "Quotation to proposal…":

| Step | Result | Time in the app |
|---|---|---|
| 1–2. Approved quotation opened from KaiInvoice's file | Passed. All 7 figures present exactly, VAT at 20%, one costs table, the source note | 1.0 s |
| 3. Business branding from the brand profile | Passed | 1.0 s |
| 4–5. Site photographs, specification, next steps | Passed. 2 photographs, placeholders replaced | 2.1 s |
| 6. Proofread with KaiProofread | Passed. Only the trade word and the real misspelling were marked; both fixed in one tap each | 3.5 s |
| 7. Improve clarity with Kai AI | **Not tested.** It needs an AI key and credits; KaiWriter never uses a paid service without them. The free on-device clarity checks are covered by earlier phases | — |
| 8–9. Branded PDF and Word copy | Passed. Both hold every figure, the company name, both photographs and no `[placeholders]`; the branding heads page 1 of the PDF | 2.8 s |
| 10. Proposal as a KaiPresent presentation | Passed, by the earlier test "KaiPresent from KaiHub apps", which makes slides from the same KaiQuote file with exact figures | — |
| 11. Files ready for e-mail | Passed. Send and export prepares both, with a warning while any `[placeholder]` is left | — |
| 12–13. Backed up and restored on an empty device | Passed. The proposal comes back with its figures, both photographs and its branding | 3.1 s |

The whole run takes about 15 seconds of the app's time. The tester types nothing except their own
words.

**KaiInvoice side:** KaiInvoice writes this file through PR 34 in the KaiInvoice repository
("Send a quote or invoice to KaiPresent"). That PR is ready but **not yet merged**, so the live
KaiInvoice can't make the file yet. Its button says "Send to KaiPresent"; once KaiWriter opens the
file too, a wording such as "Save for KaiWriter or KaiPresent" would be clearer. That is a change to
the owner's live business app, so it waits for the owner's say.

## 9.2 Additional acceptance workflows

| Workflow | Test | Result |
|---|---|---|
| Multi-page renovation report with photographs | "export with photos and tables…", "insert several real photographs…" | Passed |
| Professional customer letter | "Brand Studio to a letter…" | Passed |
| Business proposal with complex tables | "Quotation to proposal…" (costs table with merged total rows), plus the table tests from Phase 1 | Passed |
| Technical report with headings and measurements | **New:** "A scanned survey becomes an editable technical report…" | Passed. 4.2 m, 32 A, 2.5 mm, 0.42 ohms and the rest come through exactly, none is marked as misspelt, Word keeps them |
| Branded project presentation | "KaiPresent from KaiHub apps…" | Passed |
| Document imported from Microsoft Word | **New:** "Documents made in Microsoft Word open through Open…", using three files saved by Microsoft Word itself | Passed. No word lost on opening or on saving back to Word; about 2.5 s each. These files are small (194, 6 and 3 words); the larger Word corpus is covered by the unit tests from Phase 2 |
| Scanned PDF made into an editable document | **New:** the scanned survey test (Open ▸ Edit / OCR ▸ Open editable copy) | Passed. 3.0 s to recognise and open one page, on this device |
| One company logo reused on several documents | **New:** "One company logo reused on three documents…" | Passed. All three Word files carry the same logo at its 4:1 shape |
| Offline editing session | "works offline: edit, add a photo, save and export with no network", "KaiPresent offline…" | Passed |
| Full recovery after simulated storage loss | "workspace backup…", "Brand Studio to a letter…" and "Quotation to proposal…" each restore into an empty browser profile | Passed |

## Problems found by doing the work, and fixed

Each of these was found by running a workflow, not by reading code.

1. **A KaiInvoice quotation couldn't become a document.**
   - **Fixed:** Open accepts `.kaiquote.json` and makes the proposal described above.
2. **A proposal could be sent with `[placeholders]` still in it.**
   - **Fixed:** Send and export now lists every part still in brackets, such as "[Add your payment terms]", before the files are prepared. It's a warning, not a block.
   - It also helps with templates, which use `[Client Name]`, `[Date]` and so on 1,377 times.
3. **Trade words were marked as spelling mistakes.** "downlights" came straight from the quotation and was underlined in red.
   - The Building and electrical word pack knows it, but the pack is off by default.
   - **Fixed:** the spelling pop-up now offers "Add Building and electrical words" when a pack knows the word: one tap, and the underline goes.
   - "downlight", "coving", "repointing" and a few others are still marked, even with the pack on. The pack's build leaves them out on purpose: each is one letter from a common word ("downlight" and "downright"), so allowing it could hide a real typo. That rule is measured by an existing test and was not loosened. "Add to dictionary" covers them.
4. **The PDF had no branding.**
   - The editor showed the brand header and the Word file had it in its header, but the PDF did not.
   - **Fixed:** the branding now heads page 1 of the PDF.
5. **A heading could be left alone at the bottom of a PDF page**, with its table on the next page.
   - **Fixed:** a heading now stays with the start of what follows it, as Word's "keep with next" does.
6. **A sample logo was put on customer documents.**
   - Every new brand profile starts with a placeholder logo made from its first name ("Brand 1 · EXCEPTIONAL BY DESIGN").
   - Document branding put that placeholder on a real proposal.
   - **Fixed:** a logo is used only when the business has made or uploaded its own.
7. **Words typed over a placeholder kept its orange italic style**, and that went to the customer.
   - **Fixed:** placeholders are plain text; Send and export lists the unfilled ones.
8. **The costs table was crushed into narrow columns** (found on screen in the first test run).
   - **Fixed** before release; the test now checks the table is the page's width.

One thing found that was **not** an app problem: on a Linux computer with no language set, Chrome
saves any download whose name has an accent or a dash ("Café", "–") as "download". People's own
computers always have a language set, so the app is unchanged; the test browser now starts with
UTF-8 like a real computer.

## Test results

- Unit tests: 227 files, 1,779 tests, all passed.
- End-to-end tests in Chromium: 58, all passed. 4 of them are new this phase.
- While writing this phase, the existing tests caught one regression of mine: ordinary `.json` files
  stopped opening as text. Fixed, and now tested both ways.

## Not verified

- Kai AI clarity improvement (step 7): needs an AI key and credits.
- The KaiInvoice end of the flagship flow: KaiInvoice PR 34 is unmerged, so it was tested with a
  file built to the same KaiQuote format, not one exported by live KaiInvoice.
- Microsoft Word itself opening the exported proposal: the Word file was checked by reading it,
  not in Word.
- Real phones and tablets for these workflows.
- Times are from this test computer; a slower phone will take longer.
