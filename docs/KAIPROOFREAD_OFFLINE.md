# KaiProofread offline: what was tested (Phase 3), 29 December 2026

"Offline" here means the feature gave a real result with the network cut, not just that its
buttons stayed on screen.

## How it is tested

The browser test `KaiProofread independence` in `e2e/real-world.e2e.mjs`:

1. Opens KaiWriter once with a connection, as a returning user would, so the offline copy is installed.
2. Checks that no AI key is saved.
3. Saves the thesaurus and dictionary for offline use (Thesaurus pane, Shift+F7).
4. Cuts the network, blocks **every** address that is not KaiWriter itself and records any attempt, then **reloads the page**.
5. Types a sentence with a spelling mistake and two grammar mistakes, and checks they are underlined.
6. Applies a one-click fix, then undoes it.
7. Looks up a word: a definition, its word class and similar words must appear.
8. Fails if anything asked an outside address, or if any file the page needed could not be loaded.

## Results

| Feature | Offline, no AI key | How it is checked |
| --- | --- | --- |
| Spelling ("responce") | Works | Browser test above |
| Grammar ("Their is", "the the") | Works | Browser test above |
| One-click fix and undo | Works | Browser test above |
| Definitions | Works once saved, or for letters already looked up | Browser test above |
| Thesaurus (similar, more general) | Works once saved, or for letters already looked up | Browser test above |
| Editing, photos, saving, PDF and Word export | Works | `works offline: edit, add a photo…` |
| Help answers | Works | `KaiHelp: Why? on a suggestion…` |
| No AI or LanguageTool request while writing | Confirmed | `Kai AI: Settings shows where each kind of help runs…` |
| British and American spellings, word forms, prediction, personal words, readability | Run on the device (no network code) | Unit tests only, not yet in the offline browser test |
| Native apps (KaiKeys, Tauri desktop) after restart | Not tested here | Needs the devices (Phase 17) |

## The gap this phase found and fixed

The thesaurus and word catalogue (about 16 MB) were kept offline only one letter at a time,
after that letter had been looked up online. A person who had never looked up a "p" word could
not look up "problem" offline. And every app update threw away what had been kept.

- **Save for offline use**, in the Thesaurus pane and in the proofreading settings, downloads all
  the missing word files at once and shows its progress. It is not automatic, because 16 MB is a
  lot to download on a phone without asking.
- Word data now has its own store on the device. It is named after its content, so an app
  update that does not change the word data keeps what was saved.
- The language file list is kept too (fresh when online, the last copy when offline), so the
  app can say how much is saved.
