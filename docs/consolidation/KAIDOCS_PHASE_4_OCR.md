# Phase 4 — one local scan and OCR engine

**Status:** review candidate; no production deployment, main merge, account or data migration, repository archive, or feature retirement.

## Decision and traceability

Keep the existing KaiWriter camera correction, Scan Centre, Edit / OCR, document conversion and PDF organiser. Do not add another scanner, reader, backend or OCR provider. Adapt KaiDocs-Pro's bounded jobs, installed-language validation and local assets policy into `packages/kaidocs-engine/src/ocr`. Preserve the existing Tesseract 6 text-only PDF method rather than KaiDocs-Pro's raster rebuild (which can remove vector quality and PDF structures). No new dependencies, models, hosted services or paid AI calls.

Pinned and blob-verified upstream KaiDocs-Pro commit `94c729b5c138f68b6c272f62cbc515c64721ddbd`:
- `src/lib/ocr/apply.ts` `774fc2fa459a9fed06eb25197d1207ceccca0d5c`
- `src/lib/ocr/languages.ts` `f3856868ec6aa51a6d311b374b81ab4fa7549d1f`
- `src/lib/ocr/assets.ts` `d3d3c91209739c2ae60027884fd75a418f2e9823`
- `src/lib/ocr/limits.ts` `c7c507eec9c16eabac13cdd0192016905baa540a`
- `src/lib/ocr/validate.ts` `56574868e2494e1a1dd8ad9de0149077f9ae239b`
- `src/lib/ocr/preflight.ts` `75ad18b91d0945f4aff3273246f9fb29611d9381`
- `src/lib/ocr/coords.ts` `90264f04fbeadbb0e4659a05e74e8bb670fc5f2c`
- `src/lib/ocr/text-layer.ts` `f99bc3ead950d11cf4bcf91e2dc8a2317393ff97`
- `src/lib/ocr/types.ts` `a22eedc8ae3bc37b5a3e6f8570f15220b1fc04b7`
- `tests/ocr.test.ts` `ab30402e22aa7544e1b6b5af31f79842d3aff69f`
- `scripts/copy-tesseract-assets.mjs` `d31334a2bc03d3f724509f1ed239eedae0ccefde`

## Implemented
- Local, lazy, operation-scoped worker shared by all pages in a scan batch, editable-text job, or searchable-PDF job. Jobs do not share recognition buffers or cached text; worker assets and English model come from the app origin. Cancellation, 45-second operation/worker watchdog, five-minute OCR job watchdog and late-worker cleanup. Tesseract does not expose its worker handle until initialization resolves; a truly stalled initialization may require closing the app to reclaim its resources.
- 25 MiB per input/output PDF, 12 MP PDF render, 20 MP image, 100 MP aggregate raster, 100,000 words/10 MiB text; up to 20 pages for editable-text extraction or complete document conversion, 50 scan images or scanned PDF pages, and 100 total pages for searchable PDF. Images use original resolution, PDF OCR uses standard 200 DPI with optional fine-detail 300 DPI in Edit / OCR; reject excessive raster size rather than silently lower selected quality.
- Existing PDF text is reused unless forced in Edit / OCR. Shows OCR/existing/blank page counts and available mean engine confidence (not measured recognition accuracy). No incomplete long-PDF OCR conversion or empty OCR export masquerades as a full converted document.
- Scan Centre keeps source photos first, then reads them in order with one worker. Cancel leaves saved scan available and prevents starting another OCR job before cleanup.
- Make searchable skips pages with any extracted text, including very short digital content. For image-only pages, PDF.js renders the visible CropBox at intrinsic rotation; the generated text-only layer is mapped back with the validated Phase 3 geometry helpers. It retains original page content instead of rasterising the original, verifies output page count/crop/rotation and extracts generated text again in PDF.js. Identity page plans do not rebuild the source before OCR; rearranged copies strictly inspect original sources first.
- Searchable OCR conservatively blocks signed, encrypted, active-content, annotated, tagged, bookmarked, XMP/complex metadata, form and other unsupported PDFs using the Phase 3 preflight. Plain document info is retained for unchanged page plans. Original file bytes are never modified. It is not a sanitiser or redaction tool; mixed text/image pages with some selectable text are deliberately skipped to avoid duplicating text. OCR can miss words or misread figures, so review outputs.

## Deliberately deferred
KaiDocs-Pro has additional language packs and a broader language catalogue. Only the English model shipped and pinned in KaiWriter is enabled here; unsupported choices fail without a fallback download. Additional languages need matching runtime-tested licensed assets and accuracy checks. Selected-page searchable OCR, complex structure preservation, handwriting, layout-preserving editable reconstruction, fully selectable mixed-content pages and higher-quality scan benchmarks are not claimed. Production and retirement gates remain unchanged.

## Verification
Focused regressions cover scan-batch one-worker use, real-result confidence aggregation, range and conversion completeness, uninstalled languages, image and aggregate limits, pre-abort, cancel during initialization/recognition, watchdog, searchable no-op on short digital text, interactive-form refusal, and existing organiser/conversion tests. The browser gate uses the actual bundled OCR image and a mixed digital + rotated/cropped scan PDF, then verifies original bytes, metadata, selectable text, page geometry, and independently rasterized visual equality, with external requests blocked. Exact local and remote results are tracked in the pull request; native-device and third-party viewer validation remain required.

An independent local Node/Tesseract smoke on the bundled invoice sample embedded in a 90-degree, nonzero-origin cropped scan, using a freshly reopened original PDF, produced “KaiWriter OCR verification / Invoice total GBP 125.50”, engine confidence 94, equivalent whitespace-normalized text from the exported PDF, and pixel-identical before/after rendering at 200 DPI. This verifies the layer strategy on one fixture; it is not an accuracy benchmark or a substitute for the real browser gate.
