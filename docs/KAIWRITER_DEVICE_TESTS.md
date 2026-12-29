# Real-device testing and the beta (Phase 17), 29 December 2026

**No test has yet been run on your Mac or iPhone.** No machine was attached to this work. Every result below comes from the development container (Linux, headless Chromium, and WebKitGTK, which is Safari's engine on Linux). That is simulation, not your hardware.

## 17.1 The new Device check

**Settings ▸ Workspace & backups ▸ Device check.** Run it on each device you work on. It runs KaiWriter's own features on that device and records which device it is.

**Checked automatically**, using the real features, not a simulation:

| Check | What it does |
|---|---|
| Documents can be saved | Saves a test record, reads it back and deletes it, in a separate storage area that never touches your documents |
| Storage is kept | Whether the browser may clear KaiWriter's storage, and how much space is free |
| Ready to work offline | Whether KaiWriter's files, including its dictionaries, are stored on the device. Run it again in Airplane Mode for proof. |
| Spelling and grammar | Proofreads a sample sentence on the device, and times it |
| One-click correction | Fix All on a sample sentence |
| Personal vocabulary | The trade word "dwang" is marked, then accepted once it is in a word list. Your own dictionary is not changed. |
| Long document | Proofreads 25,000 words (about 50 pages), and fails if it takes 15 seconds or more |
| Photographs | Opens a photograph and saves it again as a JPEG |
| Backup | Makes a backup file in memory and reads it back. Nothing is saved or restored. |
| Mail | Whether the device can hand files to its share menu |

**Checked by hand**, with steps on screen. KaiWriter cannot see Mail, Word or the KaiKeys keyboard. For each one you choose Worked, Did not work or Not tried, and say what went wrong.
1. Mac Safari
2. The installed Mac app
3. iPhone
4. KaiKeys keyboard
5. Apple Mail
6. Microsoft Word
7. Working offline
8. A large real document
9. Camera photographs
10. Your trade words
11. Fix All
12. Backup restoration

**Save the report** downloads a text file. It is also kept in KaiWriter on that device; the last 10 reports are kept.

The report shows:
- the device as you name it;
- what the browser reports (for example "Safari on iPhone, installed app");
- the screen, and whether the device was online;
- every result.

It contains no document text, and nothing is sent anywhere. Because the browser's own description can be wrong (an iPad reports itself as a Mac, for example), the report keeps your description separate from it.

### Results so far (simulation only)

| Where | Automatic checks |
|---|---|
| Headless Chromium on Linux (browser test) | All passed, except "Ready to work offline", which is allowed to be missing on a first visit |
| WebKitGTK MiniBrowser on Linux (Safari's engine) | 8 passed and 2 notes. The notes: the browser does not say whether it may clear storage, and it cannot hand files to a share menu. Long document: 2.8 s. |

### Your 12 items

| Item | On your hardware | In simulation |
|---|---|---|
| Mac Safari | **Not tested** | WebKitGTK: the device check passes; earlier journey tests pass (Phase 12) |
| Installed Mac app | **Not tested** | Not possible here |
| iPhone | **Not tested** | Chromium iPhone emulation, in earlier phone journey tests |
| KaiKeys keyboard | **Not tested** | KaiKeys is a separate iOS app; its engine copy is checked by `language:check-copies` |
| Apple Mail | **Not tested** | Send and export prepares the files; the device check reports share-menu support |
| Microsoft Office | **Not tested** in Word itself | Word files are checked by the document-compatibility tests |
| Offline work | **Not tested** | Device check, plus the offline browser tests (Phase 3) |
| Large documents | **Not tested** | Device check (25,000 words), plus the Phase 12 timings |
| Photographs | **Not tested** with a camera | Device check, plus the image-pipeline tests |
| Personal vocabulary | **Not tested** | Device check, plus the unit tests |
| One-click grammar correction | **Not tested** | Device check, plus the Fix All browser test |
| Backup restoration | **Not tested** across real devices | The browser restore test on an empty device |

### Mac signing and notarisation

`scripts/build-signed-native.mjs` is ready. It stops unless all of these are in place:
- it runs on a Mac;
- a valid Developer ID Application certificate;
- Apple notarisation details;
- the protected updater signing key, matching the public key built into the app.

None of these can be used from here, and none should be pasted into a chat. You need to run it on your Mac. **Not done.**

## 17.2 The controlled beta

The beta plan, tasks, welcome note and feedback form are already in `docs/beta/`. **The beta has not started.** No one has been invited, and you choose who to invite and how.

The device check gives testers a voluntary way to report: they save the report and send it only if they choose. There is no tracking, and no document is uploaded.

The measures the brief lists come from the feedback form and the hand checks:
- task completion;
- false corrections;
- vocabulary relevance;
- repeat use;
- willingness to pay.

## 17.3 Commercial strategy

Nothing changed. Everything above works free and on the device, with no new service, subscription or cost.

## Not done

- Every hardware test above.
- Signing and notarisation.
- Starting the beta.
