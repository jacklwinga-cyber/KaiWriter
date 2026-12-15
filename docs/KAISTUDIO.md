# KaiStudio

KaiStudio is the vector design and illustration workspace in Brand Studio (Brand Studio ▸ KaiStudio). It grew out of the earlier Design canvas and keeps its file format: existing designs open unchanged, and Logo designer artwork can be opened in KaiStudio with **Open in KaiStudio**.

## What it does

| Area | Features |
|---|---|
| Workspace | Canvas with zoom and pan, collapsible tool rail, rulers, ruler guides, grid, smart guides and snapping, minimap, focus mode, light/dark/auto theme, editable keyboard shortcuts; simplified panels on tablets and phones |
| Drawing | Select, pen (Bézier), pencil (freehand, smoothed), rectangle, ellipse, polygon, star, line, text; anchor editing with smooth/corner nodes, insert/delete points, split, join, reverse, simplify |
| Path operations | Unite, subtract, intersect, exclude; outline stroke; stroke width, alignment, caps, joins, dashes |
| Objects and layers | Nested groups and named layers, thumbnails, visibility, lock, drag reorder, search, colour labels, isolate, rename, duplicate, clipping paths and masks, opacity and blend modes, reusable components with linked instances, align and distribute, numeric position, size and rotation; undo/redo for every change |
| Colour | Solid, linear, radial and conic gradients with multiple stops, on-canvas gradient handles, a colour-field fill (soft colour spots) instead of mesh gradients, colour wheel, eyedropper where the browser supports it, HEX/RGB/HSL, document and brand palettes, harmony suggestions, contrast checks |
| Effects (non-destructive) | Drop and inner shadow, inner and outer glow, Gaussian blur, bloom/neon, reflection, ambient light, metallic, glass, bevel, 3D extrude; a "lite effects" setting for low-powered devices |
| Typography | Rich text: font, size, bold, italic, underline and colour on parts of one text box (lines grow to their largest text) (Ctrl+B / Ctrl+I / Ctrl+U or the bar above the box while editing), kept in SVG, PDF, outlines and the project file; font family and weight, letter spacing, line height, alignment, text on an arc, circle or custom path, vertical text, gradient text, auto-fit, convert text to paths, font import with a licence reminder |
| Illustration | Procedural stars, particles, clouds, mountains, dunes, stones, cacti, grass, shrubs, patterns, lens flare and light beams; the editable example **Beyond the Crimson Horizon** (New design ▸ Examples) |
| Artboards | Several per design with their own size and background; presets (logo, app icon, social, business card, poster, flyer, magazine, book, web, wallpaper, packaging, apparel, large format) and custom sizes; duplicate; batch resize |
| Projects | Named designs, thumbnails, search, folders, duplicate, automatic saving, version history (up to 30, named versions kept first), crash recovery, `.kwdesign` project files, per-workspace storage |
| Export | PDF, PNG (transparent), JPEG, WebP, SVG (optionally with text outlined), animated SVG, `.kwdesign`; current artboard, all artboards, selection, each object or each layer; several formats at once as a ZIP; scale or exact pixel width; Print production (bleed, crop marks, resolution preflight, colour profiles) |
| Brand Kit | Brand colours and logos in the library, add artwork to a brand's imagery, Copy as picture for documents |
| AI (optional) | Editable vector compositions, colour palettes and raster images, using the person's own Anthropic or OpenAI key; offline image tracing and background removal |

## Architecture

- **Model** (`src/lib/design/model.ts`): plain JSON. Coordinates are points relative to the artboard; path points are stored in 0–1 of the object's box so resizing never rewrites them. Schema 2 added optional fields only, so schema 1 files still load. `normalizeDesign` checks every field of a file or saved design before use.
- **Rendering** (`render.ts`): one function turns objects into SVG for the canvas, SVG export, PNG/JPEG/WebP (via canvas) and PDF (pdf-lib, vector where possible). No new graphics library was added; boolean operations use `polygon-clipping`, which the app already had.
- **Canvas** (`CanvasView.tsx`): each object is a memoised SVG group whose markup is cached per object, so an edit redraws only what changed. Designs with 1,500 or more objects skip objects far outside the view when zoomed well in (`cull.ts`).
- **Storage**: IndexedDB (`kaiwriter-brand`, per workspace) for designs and versions; a recovery draft in localStorage. Nothing is sent to a server.
- **Loading**: KaiStudio is part of the Brand Studio chunk, loaded only when Brand Studio opens. The document editor bundle does not include it.
- **AI** (`aiStudio.ts`): replies are structured JSON, checked value by value, then drawn by KaiStudio. Nothing from a reply is used as markup. Images from OpenAI are added as pictures named "AI image (raster)"; traces are named "Traced vector".

## Measured performance

Measured in headless Chromium (software rendering) on the build server, with the example illustration plus three sets of 2,000 generated stars (6,385 objects):

| Action | Time |
|---|---|
| Open the example (381 objects) | about 80–90 ms |
| Generate 2,000 stars | about 120–180 ms |
| Nudge an object (arrow key, to next paint) | about 60–70 ms, of which about 4 ms is JavaScript; the rest is the browser painting the SVG |
| Zoom step at overview | about 120–160 ms |
| Reload and reopen the 6,385-object design | about 2 s |
| JavaScript heap | about 30–65 MB |

Measured again on 15 December 2026 (1.0 Stage 3) on the live production site, in the same headless Chromium, with generated stars (`scale.mjs`, 2,000 per batch):

| Objects | Generate a batch | Nudge (key to next paint, median) | Zoom step (median) | Undo (median) | JS heap | Reload and reopen |
|---|---|---|---|---|---|---|
| 1,001 | 161 ms | 58 ms | 83 ms | 67 ms | 35 MB | 1.8 s |
| 5,003 | 156–232 ms | 80 ms | 137 ms | 117 ms | 28 MB | 1.8 s |
| 10,005 | 181–268 ms | 159 ms | 235 ms | 201 ms | 54 MB | 2.2 s |

All objects came back after reopening at every size, with no console errors. A CPU profile at 10,005 objects spent about 1.3 s of 2.6 s in the browser's own style, layout and paint work and about 0.4 s in React (about 36 ms per action, mostly redrawing the 2,000 stars of the moved group). The canvas already skips unchanged objects, so no code change was made for this.

Devices with GPU rendering paint faster than this headless browser. The unit test `kaistudioPerf.test.ts` checks a 6,000-object design saves, reopens and exports to SVG within generous limits.

## Privacy and security

- Drawing, tracing, background removal, saving and exporting run on the device.
- AI requests need the person's own key, a ticked consent box each time the panel is used, and stay within a daily limit on the device. The panel shows exactly what will be sent: the description, artboard size and brand colour codes.
- Imported SVGs are cleaned (scripts, event handlers, external references and `url()` to other sites removed). Imported project files are checked field by field; `kaistudioSecurity.test.ts` feeds a hostile file through import and SVG export.

## Known limits

- Rich text mixes font, size, bold, italic, underline and colour; letter spacing, line spacing and alignment apply to the whole text box. Text on a path and vertical text use one style (their mixed styles are kept and come back when the text is straightened). An AI rewrite of a text box replaces its mixed styles (Ctrl+Z brings them back).
- In PDF export, text on a path, vertical text and linear or radial gradient text are vector glyph outlines (sharp at any size, but not selectable or searchable). Text with conic, colour-spot or see-through gradients, effects or masks is drawn as a 300 ppi image; everything else stays vector with embedded fonts.
- Justified text with mixed styles is spread edge to edge in PDF and outlined exports by widening the spaces between words (the last line of each paragraph keeps natural spacing). On screen and in SVG, the browser spreads the line with SVG's `textLength`, which also adjusts letter spacing, so the screen and the PDF can differ slightly.
- The colour field is a soft-spot blend, not a true mesh gradient.
- The eyedropper works only in browsers with the EyeDropper API (Chrome and Edge).
- AI uses the person's own key from the browser. Server-held keys would need a server-side service and its running costs, which have not been approved.
- AI images come from OpenAI only; Anthropic's models do not make images. No real AI call has been made in testing (no key was available); tests answer the AI request with fixed replies.
- Tracing is a colour-area approximation, best for logos and flat artwork, not photographs.
- PDF/X and CMYK output pass KaiWriter's own checks but have not been independently validated; ask the printer for a proof.
- Brand Kit artwork reaches documents by Copy as picture. KaiInvoice and KaiNotes are separate apps and do not read the Brand Kit yet.
