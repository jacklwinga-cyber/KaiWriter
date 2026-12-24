# Real-world acceptance tests (KaiWriter)

`npm run test:e2e` builds the app, serves the production build and drives it in Chromium the way a
person would: picking files, clicking the ribbon, pressing keys. It then opens the files the app
produces (the Word package and the PDF) and checks what is really inside them. Nothing in the app
is mocked. The only stand-in is the device share sheet, which this browser does not have; the test
records exactly which files KaiWriter hands to it.

The test photos are made fresh on every run: four 4000 × 3000 camera-sized JPEGs, a PNG, a WebP, a
GIF, a DNG camera RAW file carrying a full-size JPEG preview, and a file named `.jpg` that is not a
picture.

| Journey | What is checked |
| --- | --- |
| Insert several real photographs | 4 photos at once (layout chooser), then PNG, WebP, GIF and DNG one by one. All 8 display; camera photos are resized to at most 2400 px; the DNG goes in as a full-size JPEG. |
| A picture that cannot be read | The two good photos go in, the broken file is named to the person, no uncaught error, typing still works. |
| Photos in a table, delete, Undo | Two photos placed inside table cells. The table handle selects the whole table; Delete removes it and its photos and keeps the text around it; Ctrl+Z restores the table with both photos. |
| Close and reopen a complex document | Text, a 3 × 3 table with content and 3 photos are all there after reopening. |
| Export with photos and tables | Send & Export: the Word file has 1 table, 3 placed pictures with real image data and the text. The PDF is complete, its text can be read back, and both files together are under 20 MB. |
| Share sheet | The files handed over are a real PDF (`%PDF-`) and a real Word file (`PK`), with the right MIME types, non-empty, and with names mail apps accept. |
| Interrupted export | Cancel part-way through preparing; nothing half-made is offered; preparing again gives a complete PDF. |
| Offline | After the app has been opened once, the network is cut: type, add a photo, save, export Word and PDF, then reopen the document in a new tab, all with no connection. |

## Bug found and fixed

**Offline pictures broke when the host sends `Vary: Origin`.** The offline copy of the app is stored
when it installs. Code loaded later as a module (the picture editor, equations) is requested with an
`Origin` header that the install step's requests did not send. If the web host marks its files
`Vary: Origin`, the cache refuses the match, the browser goes to the network, and offline the picture
shows "An error was thrown". kaiwriter.kainoter.com does not send `Vary` today, so production was not
affected. Other hosts, including the preview server used here, do. The offline worker now matches
with `ignoreVary`. Regression test: `src/lib/__tests__/pwa.test.ts`.

## Not covered here

- The real iOS/Android share sheets and mail apps. The test proves the files handed over are valid;
  sending is done by the device.
- HEIC photos: Chromium on Linux cannot decode HEIC. Safari and the desktop app can.
- KaiKeys runs on iPhone and is tested with its own Swift tests (see the KaiKeys repository).
