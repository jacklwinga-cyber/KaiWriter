# KaiPresent — architecture assessment and milestone 1

KaiPresent is a presentation module inside KaiWriter. It shares KaiWriter's design canvas
(KaiStudio), storage, brand profiles and proofreading rather than being a separate app.
"KaiPresent" and the `.kaipresent` file extension are working names, not yet approved.

## 1. What already exists and is reused

| Area | Existing code | How KaiPresent uses it |
|---|---|---|
| Object model | `src/lib/design/model.ts`: shapes, paths, text with rich runs, images, groups, masks, components; move, resize, rotate, align, distribute, group, snap | Each slide **is** a KaiStudio artboard, so every object type and operation works on slides unchanged |
| Canvas | `src/components/design/CanvasView.tsx`: selection, handles, rotation, multi-select, snapping, smart guides, rulers, text editing, pen and pencil, drop targets | Used as is. KaiPresent passes a one-slide view of the deck (`slideView`) and merges the edits back (`mergeSlideView`) |
| Properties | `DesignPanels.tsx` (`NodeProperties`), `PathOpsPanel.tsx` (`SelectionOps`), `LayersPanel.tsx`, `LibraryPanel.tsx` | Used as is |
| Undo | `useDesignHistory.ts` | Made generic (`useDesignHistory<T>`); KaiPresent keeps the **whole presentation** in one history, so slide add, delete, reorder and notes are undoable as well as object edits |
| Rendering and export | `render.ts`, `designExport.ts` (`artboardCanvas`, SVG, PNG), `pdfExport.ts` (vector PDF with embedded fonts) | Slide previews use `artboardCanvas`. PDF and image export for slides (milestone 3) will call the same functions |
| Storage | `src/lib/brand/brandStore.ts`: an IndexedDB database per signed-in workspace (`kaiwriter-brand:<owner>`) | A new `presentations` store (database version 3). Adding a store keeps every existing record. Versions reuse the existing `versions` store, keyed by presentation id |
| Recovery | `src/lib/recoverySpill.ts` and the KaiStudio draft pattern in `projects.ts` | Same pattern: a draft in localStorage, overflowing to IndexedDB for large presentations, kept per workspace and per presentation |
| Brand | Brand profiles, logos, colours, fonts, imagery | The Brand menu and the Insert panel use the chosen profile's logos, colours, fonts and pictures |
| Image safety | `sanitizeSvg`, type and size checks | Same checks for slide pictures (PNG, JPEG, WebP, cleaned SVG; 15 MB each) |
| Proofreading | `packages/kaiproofread` | Not yet connected (milestone 4) |
| AI | `aiStudio.ts`, KaiProofread providers | Not yet connected (milestone 4). Nothing in milestone 1 calls any AI or network service |

## 2. Problems found during the audit

1. **KaiStudio silently dropped artboards beyond 50.** `normalizeDesign` kept only the first 50
   artboards when a design was opened, but nothing stopped you adding more (for example a long
   planner or duplicated pages), so the rest were lost at the next save. **Fixed:** the limit is
   now 500 (`MAX_ARTBOARDS`), and Add artboard and Duplicate are switched off at the limit, so
   nothing is cut without saying so. Tested with an 80-artboard design.
2. The existing PowerPoint support only converts `.pptx` slides into a *text document*
   (`documentConversion.ts`); there is no slide-level PPTX reader or writer yet. That work is
   milestone 3.
3. KaiStudio's library code (`addItem`, `addFiles`) lives inside `DesignStudio.tsx`. KaiPresent
   has its own copy in `src/components/present/insertItems.ts` with slide-sized defaults. A later
   tidy-up can make KaiStudio use the shared module.

## 3. The presentation document (format `kaipresent`, version 1)

```
Presentation
  format: 'kaipresent', version: 1
  id, name, description, author, brandId, createdAt, updatedAt, folder?, favourite?, thumb?
  size: { id, label, w, h }                         points; one size for every slide
  deck: Design                                      KaiStudio document; artboards = slides, in order
  slides: { [slideId]: { notes, hidden, layout, transition, advanceAfter } }
  sections: [{ id, name, startSlideId, collapsed? }]
```

- One canonical document serves the editor, the slideshow and every export.
- 16:9 is 13.333 × 7.5 in and 4:3 is 10 × 7.5 in, the same sizes PowerPoint uses, so PPTX export
  needs no scaling.
- `normalizePresentation` checks every stored or imported file: it limits sizes and text lengths,
  removes sections that point at missing slides, and *reports* (never silently drops) slides
  beyond the limit.
- `transition`, `layout` and `advanceAfter` are stored but not yet used; the editor does not
  offer them until the slideshow plays them (milestones 3 and 5).
- **Proposed file packaging (not yet built, needs approval):** a `.kaipresent` file as a ZIP
  holding `presentation.json` and an `assets/` folder, with pictures stored once and referenced
  by content hash. Today pictures are stored inside the slide objects as data URLs, as KaiStudio
  does. Moving to shared assets is planned for milestone 2/3, to stop the same large picture being
  copied on every slide.

## 4. Milestone 1 — status

| Item | Status | Evidence |
|---|---|---|
| Repository audit and reuse assessment | Implemented | This document |
| Presentation document schema with checks | Implemented and verified | `src/lib/present/model.ts`; unit tests in `kaipresentModel.test.ts` |
| Storage per workspace, versions, crash recovery | Implemented and verified | `src/lib/present/store.ts`; unit tests cover saving, reopening, workspace separation, versions and recovery |
| Dashboard: Presentations in the sidebar, New presentation on the home page | Implemented and verified | Browser test |
| Start page: blank presentation (16:9, 4:3, portrait, A4, square, custom size), search, sort, favourites, rename, folder, duplicate, delete | Implemented and verified | Browser test |
| Editor workspace (loaded only when opened) | Implemented and verified | `/present/:id`, its own lazy chunk |
| Slide list: previews, new, duplicate, delete, hide, sections (add, rename, remove, collapse), multi-select (Ctrl and Shift click), drag to reorder, copy and paste slides | Implemented; new, delete, undo and reorder verified in a browser | e2e test "KaiPresent: …" |
| Slide editing: text, shapes, pictures (upload, drop, paste), groups, align, layers, the full KaiStudio properties panel | Implemented (reused); text, shapes, pictures and object deletion verified | e2e test |
| Speaker notes | Implemented and verified | e2e test (survive reload) |
| Autosave with save status, crash recovery, named and automatic versions | Implemented; autosave and reopen verified in a browser; recovery verified by unit test | |
| Slide previews drawn only when visible and cached per slide state | Implemented | Not yet measured on a 100-slide deck (milestone 7) |

### Not in milestone 1 (planned, not shown in the editor)
Slideshow and presenter mode, PPTX import and export, slide PDF and image export, tables and
charts on slides, layouts and masters, templates, Kai AI, proofreading in slides, transitions and
animations. Each is listed in the original plan's milestones 2–7.

## 5. Acceptance tests so far

| # | Test | Result |
|---|---|---|
| 1 | Blank presentation, text and pictures, save, close, reopen without loss | **Pass** (automated browser test) |
| 2 | Select an inserted table and delete it | Blocked: slide tables are milestone 3 |
| 13 | User data isolation | **Pass** (unit test: a second workspace sees none of the first's presentations) |
| 14 | Existing document, design and export workflows still work | **Pass**: all 17 earlier browser tests and all 1,532 earlier unit tests still pass |
| 3–12, 15 | | Not started (later milestones) |

## 6. Decisions waiting for approval
- The name KaiPresent and the `.kaipresent` extension.
- The packaged file format (ZIP with shared assets), before it is built.
- PptxGenJS (MIT licence) as the PPTX writer, to be checked for licence, maintenance and bundle
  size at the start of milestone 3.
