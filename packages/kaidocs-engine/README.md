# @kaihub/document-engine

Local, shared document processing source for KaiWriter. AcroForm discovery, validated filling and flattening, plus new-form creation from a validated authoring model. Reuses the host's `pdf-lib`; private package; no HTTP, data storage or cloud dependencies.

Source provenance: user-owned `jacklwinga-cyber/KaiDocs-Pro` commit `94c729b5c138f68b6c272f62cbc515c64721ddbd`; modules from `src/lib/forms/`, `src/lib/annotations/coords.ts` and `src/lib/page-production/text.ts`, original tests from `tests/forms.test.ts`. Adaptations replace `@cantoo/pdf-lib` with existing `pdf-lib`, make imports portable, strengthen form preflight and output verification, and conservatively refuse unsupported field structures. See `docs/consolidation/KAIDOCS_PHASE_0_1.md` and `docs/consolidation/KAIDOCS_PHASE_2_AUTHORING.md`.

Run: `npm test -- packages/kaidocs-engine/test` from KaiWriter. The actual worker bridge is `src/lib/kaiDocsForms{.worker,Client}.ts`. Forms are not a signature certification, sanitiser, or malware scanner. All document bytes stay on device; no source overwrite by the feature itself.
