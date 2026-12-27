# Pictures in KaiWriter

How a picture gets from a file, the clipboard or the camera into a document.
Code: `src/lib/imageImport.ts`, `src/components/editor/insert/insertPictureFiles.ts`,
`src/components/editor/plugins/ImagesPlugin.tsx`.

## Formats

| Format | What happens |
|---|---|
| JPEG, PNG, WebP | Kept as they are; photos over 2400 px (or JPEGs over 2.5 MB) are resized to 2400 px |
| GIF | Kept as it is, so animation survives; size read from the header |
| BMP, AVIF | Decoded by the browser and saved as PNG/JPEG |
| TIFF | Decoded by the browser where it can (Safari); otherwise its embedded picture is read |
| HEIC / HEIF | Decoded where the browser supports it (Safari, iPhone, iPad, Mac). Elsewhere the person is told how to get a JPEG |
| SVG | Cleaned (scripts, embedded pages, event handlers, `javascript:` links and anything loaded from another site are removed), then drawn as a sharp PNG so Word, PDF and every browser show the same picture |
| Camera RAW (DNG, NEF, CR2, ARW, ORF, RW2, PEF, SRW) | The largest embedded preview the browser can decode is used, turned the right way up. If only a small preview exists, the person is told. CR3 and RAF have no readable preview and are refused with advice |

Files over 150 MB are refused before reading. SVG drawings over 10 MB are refused.

## Inserting

- **From the ribbon, drag and drop, or paste.** Several pictures at once ask for a layout: one per line, two per row or three per row.
- **Position.** Pictures go where the cursor was when they were chosen, even if the person carries on typing or clicks elsewhere while they are prepared. The cursor stays where the person is working.
- **Speed.** Two pictures are prepared at a time, with a pause between them so the page stays responsive. Each decoded photo's memory is freed as soon as it has been drawn.
- **Failures.** A picture that cannot be read is never dropped silently. A list names each one, gives the reason and what to do, and offers **Try again** and **Choose other files…**. The pictures that worked are inserted.

## Measured (Chromium, desktop, 2400–4032 px JPEGs, two per row)

| Photos | Time to insert | Page memory after | One keystroke after |
|---|---|---|---|
| 10 | 1.5 s | 93 MB | 57 ms |
| 20 | 2.4 s | 117 MB | 79 ms |
| 50 | 3.7 s | 228 MB | 154 ms |

In every run all pictures were placed between the paragraphs where they were asked for, and text typed elsewhere during preparation was kept.
Script: run `many.cjs` against the dev server (kept with the session's test scripts, not in the repository).
