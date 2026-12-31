# Phase 3 — one PDF organiser, advanced local page production

**Status:** source-level review candidate; no main merge, production deployment, connected service, data migration or retirement.

## Consolidation decision

Keep KaiWriter's existing PDF reader and Organise pages workflow (rotate, reorder, merge, extract, delete; PDF Studio OCR/compression/image tools). Do not create a second organiser or import the standalone KaiDocs app. Extend the existing organiser and the private document engine.

Pinned KaiDocs-Pro source `94c729b5c138f68b6c272f62cbc515c64721ddbd` was inspected and blob hashes verified:
- `src/lib/page-production/geometry.ts` `01e9737594b5a1622690756a939766f122706640`
- `src/lib/page-production/units.ts` `80d90fd48fc4aeb7c21a5967a2ced43c199b664f`
- `src/lib/page-production/apply.ts` `eb52c1d45c3daf5b17f9f63f170dd2938f9f7587`
- `src/lib/page-production/plan.ts` `7e8bd961c8ffc46f2ef3003fccba98700ada645b`
- `src/lib/organize/preflight.ts` `8574bbba26929c7262497c3a99d7a05850fd2eb3`
- `tests/page-production.test.ts` `d240c79c81fcd957b26143b09a6173332220e1cb`

The units module is reused; the geometry and page-production plan/apply are adapted for KaiWriter's PDF library and existing page order. The upstream visual 90/270-degree margin mapping was reversed relative to PDF.js, crop was relative to the media box (not the existing CropBox/origin), resize ignored existing rotation, and the purported below-content watermark was not a true underlay. This implementation corrects the geometry, limits resize to aspect-ratio-preserving fit, and supports visible above-content text only. No duplicate runtime PDF dependency or paid infrastructure.

## Implemented

- In the reader choose **Organise pages…**. Insert a blank A4 page after the last selected page (or append), then move, rotate, select, or remove it just like other pages.
- **Page setup** exposes visual crop margins in millimetres, fit to A4/A3/A5/US Letter/US Legal in portrait or landscape with margins, a centred text watermark with opacity and font-size controls, centred header text, and page numbers with starting number and optional last-page number.
- Settings apply to the exported sequence, including the selected-page export. Output order is crop → fit to paper → overlays, based on the final organiser order. Blank pages participate in that sequence. Thumbnails still show source content rather than a final layout preview.
- Use **Save as new PDF** or **Save selected pages**. The bounded advanced export uses a transferable, cancellable local worker with a 90-second timeout, source snapshots, a single in-flight save, a geometry/page-count round-trip check, and the existing native/browser save mechanism. Original files remain unchanged; close warns before discarding unsaved changes. Page setup must be saved/reopened before OCR, image extraction or compression; no untested chained transformations.
- Basic page copying now refuses interactive forms, XFA and signature data after the parsed-object check, instead of silently orphaning widgets or invalidating signatures. Use the existing Fill PDF form tool to flatten an eligible copy first; signed originals remain intact. Existing non-form reorder/rotate/merge/extract continues; document-level bookmarks/metadata may not survive page copying, as the UI now notes. Reader annotations must be saved/reopened before opening the organiser.

## Safety and limitations

The advanced branch checks the original used source bytes and parsed objects before copying. It conservatively refuses AcroForm/widget fields, XFA, encrypted/signed PDFs, active actions/attachments, tags/structure, bookmarks, page labels, document-level XMP/other unsupported metadata, annotations/links, unknown page-level structures, nondefault UserUnit and unsupported geometry. It does not claim general malware scanning or universal PDF fidelity. Bounds: 100 pages per input/output, 10 used inputs, 25 MiB per input/output, 75 MiB aggregate used input, minimum visible 36 pt per dimension. Page fit uses vector embedding; no promise that clipping removes underlying content. Header/footer/watermarks may overlap existing content; inspect the result. Built-in fonts support validated WinAnsi text only.

**Crop and sizing are not secure redaction.** No redaction claim. Existing embedded text outside the visible area can remain in the file. Custom paper/blank sizes, true underlays, editable overlay objects, final-layout live preview, metadata editing/removal, arbitrary Unicode fonts, document-level structure preservation, and advanced form redesign are not in this slice. The data/retirement gates from Phase 0 remain unchanged.

## Verification and promotion

The previous Phase 2 normal CI completed successfully; its real browser gate passed fill/editable/flatten and mobile/unsaved-close, but failed on the designer's ambiguous page selector. The accessible labels were separated; the rerun exposed ambiguity between numeric option labels and zero-based values. The test now selects explicit visible page 2, verifies both field and preview controls, then validates the exported widget page and CropBox position. A new React regression checks page switching.

New page-production tests independently check all four rotations against PDF.js viewport coordinates, existing crop origins, original bytes, aspect-preserving paper fit and PDF.js extraction, blank sheets, unsafe compressed structure refusals, basic form/signature refusal, invalid inputs, field/preview and organised-save behavior, cancellation and late results. The browser workflow now exercises the actual combined local organiser, worker, downloadable layout copy and independent PDF.js extraction, in addition to the existing form gate. Current host Chromium executable was unavailable in prior runs; use the GitHub gate for actual browser evidence. Exact test/build and CI status is recorded on the pull request; Mac/iPhone/native save and third-party PDF viewer validation, feature/data inventory, private backups/restore and owner review remain required before production.
