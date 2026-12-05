# KaiWriter: Word parity progress

Tracks the phases in `docs/KAIWRITER_WORD_PARITY_PROMPT.md`. Last updated: 2026-12-05.

## Phase 1: Images

| Item | Status | Evidence |
|---|---|---|
| Insert from this device (several files), paste screenshots/image files, drag and drop | **Done** | `components/editor/imageInsert.ts`; browser checks (Playwright, Chromium) |
| Insert after a selected picture instead of replacing it | **Done** (bug fix) | unit test `inserting images`; browser |
| Downscale large photos (2,000 px longest edge), drop EXIF, clear message for HEIC/unreadable files | **Done** | `lib/imageProcessing.ts`; browser: 4 MB photo stored as about 1 MB |
| Insert ▸ Online Picture (by web address) | **Done** | `ribbon/OnlinePictureDialog.tsx`, `lib/remoteImages.ts`; browser: real PNG from GitHub; private address refused |
| Pictures in pasted web pages copied into the document | **Done** | mutation listener in `ImagesPlugin.tsx`; browser: reachable picture copied, unreachable one stays linked with a notice, one undo removes the paste |
| `fetch-image` edge function (CORS fallback) | **Done**, not deployed | `supabase/functions/fetch-image`; run under Deno: 401/400/403 (localhost, metadata IP)/415/404, real PNG returned; codes-only log |
| Pictures in imported .docx | **Done** | round-trip test: KaiWriter → Word → KaiWriter keeps the picture and its alt text |
| Wrap text: in line, square L/R, top and bottom L/C/R, behind, in front (drag to move, Alt+click to reselect behind text) | **Done** | `nodes/imageLayout.ts`, `ImageComponent.tsx`; browser |
| Rotate 90°, flip H/V, border, alt text / decorative, exact size (cm, aspect lock), reset size, crop (rotation-aware) | **Done** | browser; unit tests |
| Captions "Figure N: …", numbered in document order | **Done** | browser; Word SEQ field and PDF text tests |
| Picture nodes v2; v1 documents open unchanged | **Done** | unit test |
| Word export: real pictures (inline and floating), size, rotation, flip, alt text, border, wrapping, captions | **Done** (was missing: pictures were dropped or became "[Image: …]") | `lib/exportDocx.ts`; 4 tests inspecting `document.xml` |
| PDF export: pictures inside paragraphs, square beside text, rotation/flip, border, behind/front, captions | **Done** (was missing: pictures in paragraphs were dropped) | `lib/pdfDocument.ts`, `lib/exportPdf.ts`; 3 tests; browser export checked with `pdftotext`/`pdftoppm` |
| Storing picture bytes outside the document (IndexedDB + Supabase Storage), references instead of copies in versions, ZIP data export, garbage collection | **Not started** | Needs a storage bucket migration and changes the document format (older app versions couldn't show such pictures). Proposed as the next step |
| Crop to a fixed aspect ratio, "original size" insert option, SVG kept as vector | Not done | small follow-ups |

Known limitations:
- **PDF wrapping:** in PDF, text flows beside a square-wrapped picture only within that picture's own paragraph. Word lets it continue into the next paragraphs.
- **Pictures in lists:** pictures inside list items aren't in the PDF yet. Word export includes them.
- **Behind and in front of text:** a picture's position is relative to its paragraph. It is exported to Word that way ("move with text").
- **Not checked in Word itself:** the exported files are verified by reading their XML. Opening them in Word is for the owner to confirm.
