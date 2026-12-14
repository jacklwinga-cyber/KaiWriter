# KaiWriter roadmap — reviewed 29 October 2026

## Current reader fixes (implemented, awaiting coordinated release)
- Share opens the system attachment chooser directly in the editor and all local reader types. Remove the obsolete custom sharing dialogs. Saving remains separate.
- PDF reader Save page offers PDF, PNG, JPEG, WebP and plain text. PDF exports preserve selected-page content and rotation. Image exports render a fresh selected-page canvas; unavailable encoders fail explicitly. Empty text exports direct scanned pages to OCR.
- Independent sidebar/main scrolling remains part of the pending build 34 changes.

## Release gate
1. Freeze a new shared web/native release identity after all changes. Build 34 previously prepared is now stale; do not publish it as these new fixes.
2. Build, sign, notarize and stage native archives, verify archive shape and signature rejection, then publish immutable archive before latest.json and the matching web frontend.
3. Verify the exact installed native path, not a downloaded test app. Last observed /Applications/KaiWriter.app remains 0.2.12; first updater-enabled installation is still required there.
4. Test actual browser download completion, native save/reopen, system attachment chooser, signatures and independent scrolling on the final release. Never claim a recipient received a file based on opening the share menu.

## Next priorities
- Target dependency advisories from npm audit (including postal-mime, Vite, zod and development tooling); assess reachable versions and apply independently tested fixes.
- Word/PDF round-trip fidelity: image dimensions, signature/date positioning, page breaks, tables, headers/footers and pagination.
- Clear save destination and recoverable version history; retain explicit distinction between workspace save and exported files.
- Signed multi-platform release pipeline and tested rollback; publish only architectures actually built and verified.
- User-controlled LanguageTool Premium account verification and specialist dictionaries. Keep remote proofreading opt-in.

## Practical limits
Current PDF reader exports pages and supports editable/OCR copies; it is not a complete PDF object editor. Saved signatures are images, not certificate-backed digital signatures. Unsupported browser attachment sharing reports an error without silently downloading or sharing a link.

## 1 November 2026 — build 35
- Removed the six duplicate Home shortcuts; sidebar and Open retain their actions.
- Fixed reader tool dialogs appearing behind the reader (overlay stacking order).
- Added native conversion picker, scanned-PDF OCR-to-Word/text, and clearer empty-file guidance.
- Studio cards now support validated custom colours, fonts, editable design files and the current Studio logo.
- Installed inventory: native /Applications version 0.2.12; Safari and Neo web launchers have separate storage. Do not delete launchers/storage until backups are exported and restored into the chosen workspace.
- Native release blocked in this session by inaccessible existing notarization profile and denied /Applications replacement. Web release must not be described as an installed native upgrade.

## 1 November 2026 — web build 36 updater repair
- Permit safe activation on the landing page as well as the dashboard.
- Ignore dormant hidden file inputs; retain blockers for visible pickers, documents, readers and dialogs.
- Queue explicit update requests behind in-flight automatic checks, rather than dropping the click.
- Native updater feed remains the verified, notarized build 35. The PWA-only fix does not change its native updater.
