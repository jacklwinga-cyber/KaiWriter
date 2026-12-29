# KaiWriter workspace backup (Phase 14), 29 December 2026

## What a backup holds

| Kind of work | In the backup? | Notes |
|---|---|---|
| Documents | Yes | with their pictures, which are stored inside the document |
| Document history (versions) and comments | Yes | |
| Folders | Yes | |
| Presentations (KaiPresent) | Yes | slides, speaker notes, pictures |
| Presentation history | **No** | Only the current version is kept. Version history can be large; a presentation can also be saved on its own as a .kaipresent file. |
| KaiStudio artwork | Yes | the current version |
| KaiStudio design history | **No** | same reason as presentation history |
| Brand profiles, logos, business cards, Print Studio drafts, imported fonts | Yes | |
| Images | Yes | inside the documents, presentations and designs they belong to |
| Personal dictionary and dictionary add-ons | Yes | |
| Remembered corrections and words kept as written | Yes | |
| Proofing language you chose (British, American English and others) | **Yes, new** | only if you picked it yourself |
| Writing preferences, AutoCorrect entries | Yes | |
| KaiAcademy progress, bookmarks and history | Yes | |
| Saved signatures | Yes | |
| Templates you saved (business library) | Yes | with company details, clients and saved sections |
| Calendar | Yes | |
| Theme, ribbon, zoom, AutoFormat options, KaiPresent's favourite and recent templates | **No** | settings for this device |
| AI service keys and sign-in details | **No** | never put in a backup, for safety |
| Encrypted recovery checkpoints, temporary caches | **No** | rebuilt automatically |

This list is shown in the app before you rely on a backup (`BACKUP_COVERAGE`). A round-trip test fills a workspace with one of everything and checks that each kind comes back in an empty one.

## Restoring safely

- **Nothing is written until the whole file has been checked.** That covers every document, history entry, presentation, design, setting and the proofing language.
- **A restore adds; it never removes or replaces.**
  - Documents and presentations come back as copies marked "(restored)".
  - Lists such as personal words are merged.
  - A setting, including the proofing language, is filled in only when this device has none of its own.
- **A file cut off while being saved or copied** gets a plain message: "This backup file is incomplete or damaged … Nothing was restored; your current work is unchanged." It used to be a technical error. Tested by cutting a real backup at 10%, 50% and 99%.
- **A file that is not a backup at all**, such as a Word file or a list, is refused the same way.
- **Older backup formats** (versions 1, 2 and 3) all restore. Saved sample files of each are kept as test fixtures.
- **Encrypted backups:**
  - they restore in full;
  - a wrong password adds nothing;
  - a tampered file is refused;
  - the file format is documented and can be decrypted independently.

## Large workspaces and memory

Measured with Node 22 on a workspace of twelve 10 MB documents (about 120 MB). Peak memory used while saving, above the workspace itself:

| How the file is made | 120 MB workspace | 240 MB workspace |
|---|---|---|
| Before: the whole backup as one piece of text, copied to measure it, copied again to save it | +458 MB | +915 MB |
| Only removing the extra copies | +457 MB | +916 MB (no real difference) |
| **Now: the file is written one document at a time** | **+267 MB** | **+534 MB** |

The everyday "Back up workspace" button now uses the piece-by-piece file, which needs about 40% less memory. A test checks that the file reads back exactly like the old one and restores in full.

Not changed yet:

- **Protected (encrypted) backups and travel mode** still build the whole text first, because the encryption needs all of it at once. Doing that in pieces would need a new encrypted file format, which is a larger change for a later phase.
- **Version history** is still saved as one part. A workspace whose history is much larger than its documents gains less.
- **Browsers differ from Node.** Chrome can keep a large file on disk while it is being saved. These figures are from Node, not a phone.

## Tests

- `workspaceBackupCoverage.test.ts`, `backupFixtures.test.ts` and `protectedBackup.test.ts`: 30 tests. This phase adds 7 of them: proofing language, a device's own choice kept, unknown language refused, cut-off and non-backup files, the coverage list, and the piece-by-piece file.
- Browser tests that use backups pass, 4 of 4:
  - a workspace backup restored into an empty workspace;
  - Brand Studio to a letter, with its backup;
  - a KaiInvoice quotation;
  - the KaiAcademy backup tutorial.
- **Real phones and very large workspaces were not tested here.**
