# KaiWriter 1.0 — Phase 12: performance, accessibility and platforms

Measured on 28/12/2026 against main at `37d5420` plus this change, in the development container (Linux, headless Chromium 1243 and WebKitGTK). That container isn't the owner's Mac or iPhone, so the timings show relative speed, not what the owner will see.

## 12.1 Performance

New: `npm run test:perf` (`e2e/performance.e2e.mjs`). It times everyday work in a real browser and fails if a measurement goes over its budget in `e2e/performance-budgets.json`. Each budget is about three times the slower of two runs, so a slower computer still passes but a real slowdown fails. I checked this by setting one budget to 1 ms: the test failed with "presentation: template opened: 149 is over the budget of 1".

| Work | Measured (two runs) | Budget |
|---|---|---|
| Home screen, first visit | 464–934 ms | 3,000 ms |
| Empty document ready | 880–893 ms | 3,000 ms |
| Typing, short document (per key, median / 95th percentile) | 6 / 17–18 ms | 30 / 60 ms |
| Paste ~100 pages (900 paragraphs, 116 A4 pages) until shown | 229–234 ms | 750 ms |
| First spelling underline after that paste | 1.74 s | 5.5 s |
| Typing in the middle of 116 pages (median / 95th percentile) | 13 / 27–29 ms | 40 / 90 ms |
| Scrolling 116 pages, slowest frame | 22–24 ms | 80 ms |
| Memory (JavaScript heap after clean-up): empty / 116 pages | 12 / 17 MB | 40 / 60 MB |
| PDF of the 116 pages (Send and export) | 3.66–3.70 s (188 KB) | 11.5 s |
| 24-megapixel camera photo (9.6 MB JPEG) inserted and shown | 1.36 s, stored at 2,400 px wide | 4.5 s |
| Typing beside that photo (95th percentile) | 18–19 ms | 60 ms |
| Presentation from a template opened | 121–132 ms | 400 ms |
| Slideshow, next slide (slowest of 5) | 23–26 ms | 80 ms |
| Backup with the 116 pages (1.1 MB): download / restore into a new profile | 79–98 / 45–50 ms | 300 / 150 ms |

**What this shows:** nothing came close to a problem threshold. In a 116-page document, 95% of keys show within 29 ms, which is under two frames. I made no speculative speed changes. The memory figure counts JavaScript only, not pictures or page layout.

**Not measured here:** background proofreading of a whole long document (the existing `proofreadBenchmark` covers the engine), and the owner's own hardware.

## 12.2 Accessibility

**Automated scan** (axe-core, serious and critical problems) of 20 screens, in light and dark mode (40 scans): the landing page, home, the editor, the Insert, Design, Layout, Review and View ribbons, Recents, KaiPresent, KaiAcademy, Trash, Edit / OCR, File safety, Travel mode, Calendar, Brand Studio, Account, Settings and the New window.

- **Before:** 7 problems on 6 screens.
- **After:** none. That includes colour contrast in both modes.

| Fixed | What a screen-reader or voice-control user met |
|---|---|
| Close buttons on Settings, Account, KaiWriter Pro, Version History and Document branding | The button had no name, so a screen reader said just "button" |
| Font box | Was named "Font" but shows "Calibri", so saying "click Calibri" did nothing |
| Date and time button | Named "Date and time" but labelled "Date & time" |
| Design themes | The "Aa" sample was read aloud, and the names didn't match the labels |
| Template cards in New | The name hid the description; the preview pictures were read aloud |

**Keyboard-only:** I tabbed through every sidebar control, and each shows a visible focus ring. Settings, Account and Travel mode move focus into the window, Escape closes it, and focus goes back to the button that opened it.

**Reduced motion:** before this change, only KaiPresent and KaiAcademy respected the device's "reduce motion" setting. Now the whole app does: animations and transitions are switched off, and the 10 places that scroll smoothly (Find, Go To, the navigation pane, links, the accessibility checker, table handles and arranging) jump straight there instead (`src/lib/ui/motion.ts`).

## 12.3 Platforms

| Platform | Result |
|---|---|
| Chromium (Chrome, Edge, Brave engine) | **Tested:** the full browser suite and the performance tests above |
| WebKit (Safari's engine, WebKitGTK MiniBrowser on Linux) | **Tested:** home screen, write, spelling underlines, a table, save and reopen, a PDF from Send and export, a presentation from a template, slideshow. **Found and fixed one real bug** (below) |
| Firefox | Not tested: its browser download isn't allowed from this container |
| The owner's Apple Silicon Mac (Safari, the installed app) | **Not tested** (no Mac attached). Release blocker until the owner runs it |
| iPhone (Safari, Home Screen app) | **Not tested** on a real phone. Phone-sized layouts are covered by the existing tests, which use Chromium's iPhone emulation. Release blocker until the owner runs it |
| macOS app packaging, signing, notarisation and updates | **Not tested**: needs the owner's Apple developer certificate and Mac |
| KaiKeys (native keyboard) | Separate native app, not part of these browser tests |

**Safari bug fixed: presentations stuck on "Opening presentation…".** In WebKit, opening a presentation after leaving a document never finished. Safari keeps the page you left alive for the Back button. That page had started a small write to the crash-recovery store, and the half-finished write held the store, so the next page's read of it waited for ever.

Three fixes, in `src/lib/recoverySpill.ts`:
1. A save no longer writes to that store when there's nothing to clear, which was almost every save.
2. The page lets go of the store when it is hidden.
3. A recovery read gives up after 3 seconds instead of blocking.

Tested with `recoverySpillBusy.test.ts` (it fails without the fix) and the WebKit journey. With the fix, the presentation opened in 7 ms and the store reads normally.

## Checks run for this change

| Check | Result |
|---|---|
| Type check (`tsc -b`) | Passed |
| Lint (`npm run lint`) | Passed |
| Unit tests (`npx vitest run`) | 1,782 of 1,782 passed, in 228 files |
| Browser suite (`e2e/real-world.e2e.mjs`) | 60 of 60 passed, including the 2 new accessibility and reduced-motion tests |
| Performance (`npm run test:perf`) | 5 of 5 passed, all within budget |
| WebKit journey (by hand, scripted) | Every step passed, 0 errors on the page |
