# KaiWriter 1.0 — Phase 8: KaiStudio, Logo Studio and Brand Studio

The brief asked to improve the quality of the creative tools that already exist, rather than add new ones. Each tool was used in a real browser as a person would, and the files it made were opened in a separate program (LibreOffice) or measured.

## What changed

1. **Brand profiles now reach documents.** Presentations and KaiStudio designs could already use a Brand Studio profile; documents could not. Their branding (company name, contact line, colour and logo) had to be typed in again by hand. **Layout ▸ Document branding** now has **Use a brand profile**, which fills in:
   - the trading name;
   - an address, phone, e-mail and website line;
   - the primary colour;
   - the main logo.

   You can still change each one, and nothing is saved until you press **Save branding**. Details missing from the profile are left empty and listed; nothing is made up.
2. **Fixed: logos were squashed in Word exports.** Every logo in a Word document's header was forced into an 80 × 40 box, so wide logos came out squeezed and square ones stretched. The logo now keeps its own proportions, at up to 160 × 40.

## 8.1 Vector design and editing (KaiStudio)

| Item | Result | How it was checked |
|---|---|---|
| Shapes, paths, Bézier pen, pencil | Present | Unit tests (`kaistudioEngine`, `kaistudioWorkspace`) |
| Layers, grouping, alignment, distribution | Present | Unit tests (`kaistudioLayers`); the toolbar has all of them |
| Boolean operations (Unite, Subtract, Intersect, Exclude) | **Works** | New browser test: a rectangle and an ellipse united into one path |
| Gradients, transparency, typography | Present | Unit tests (`kaistudioStyle`, `kaistudioRichText`, `kaistudioVectorText`) |
| Artboards, zoom and pan | Present | Unit tests and the toolbar |
| SVG handling | **Works** | New test: the exported SVG has one path, no script, and LibreOffice draws it. SVG uploads are cleaned (`svgSanitize` tests). |
| Exporting | **Works** | New test: SVG and PDF of the same shape. LibreOffice drew both, covering the same share of the page (within 15%). |
| Asset management | Present | Projects, versions, brand templates (unit tests) |

## 8.2 Logo Studio

These were checked with a real logo made in the Logo designer and its brand asset pack (141 files).

| Item | Result |
|---|---|
| Original logo creation, typography, colour palettes, symbol editing | Works: brand name, tagline, 4 layouts, 5 symbols, 6 typefaces, 6 palettes, rotation and spacing |
| Variations | 3 layouts (horizontal, stacked, symbol) × 6 versions (colour, light, dark, mono, white, black) |
| Transparent backgrounds | Every logo PNG has a transparent background: 79% of a horizontal logo's pixels are fully clear |
| Monochrome | The mono version is one colour (the brand's dark colour); black and white versions contain only black or only white |
| Dark and light versions | Checked by eye on white and on dark backgrounds. Each version is readable on the background it is meant for. |
| High-resolution exports | PNGs at 1714 × 384 (horizontal) and 1920 × 1920 (symbol); 3000 px from the Logo designer |
| Scalable vector exports | SVG and PDF of every version |
| Brand consistency | The pack also holds favicons, app icons, social images and a guidelines PDF, all from the same profile |
| Copies of protected brands | The Logo designer only combines the user's own name with simple geometric symbols; it has no library of other companies' marks |

## 8.3 Brand Studio and 8.4 reuse

| Where the brand is reused | Result |
|---|---|
| Presentations | Already worked (brand panel, themes, logo on light and dark slides) |
| KaiStudio designs, business cards, print | Already worked (choose a brand, save as brand template) |
| **Letters, quotations, proposals and reports** | **New:** Use a brand profile in Document branding. Tested end to end: the logo, name and contact line appear in the Word file, and LibreOffice shows them in the header and footer. |
| Backup and recovery | **Tested end to end:** a backup holding the brand profile, the logo design and the branded letter was restored on an empty device, and all three came back. |

## Tests

- New browser tests:
  - "Brand Studio to a letter…": logo, profile, letter, Word header, backup and restore.
  - "KaiStudio vectors…": unite, SVG and PDF, checked in LibreOffice.
- New unit tests in `documentBranding.test.ts`:
  - the profile-to-branding conversion, including that nothing is made up;
  - reading PNG and JPEG sizes;
  - fitting a logo without stretching.
- Full unit suite: 225 files, 1,767 tests passed. The 8 brand, backup, KaiStudio and Word browser tests passed.

## Not done or not verified

- When a logo already contains the company name, the Word header shows the name twice (once in the logo, once as text). Fixing that needs a choice of header layout, which is a design decision for the owner.
- WebP logos in document branding are written to Word as JPEG data. Word may refuse them, so PNG or JPEG is safer. This was not changed.
- Opening the asset pack's files in Adobe Illustrator, Affinity or Figma was not tested.
