# Send & Export Centre

One window for preparing a document and its photographs to email or share.
Open it from the **Send** button in the title bar or **File ▸ Send & Export…**.
On a browser without a device share menu, **Share** opens it too.

## What it can prepare

| Item | How it is made | Check before it is offered |
|---|---|---|
| Document as PDF (all pages or a range such as `1-3, 5`) | The same renderer as Export as PDF, then the chosen pages with pdf-lib | Opens with pdf-lib; page count shown |
| Document as Word (.docx) | The same exporter as Save, with comments | ZIP opens; `word/document.xml` has a body |
| Pictures one by one | Read from the document, resized and re-encoded at the chosen size | File signature, then decoded to get its size |
| Pictures in one PDF | One A4 page each (landscape for wide pictures), caption underneath | Opens; page count shown |
| Pictures in a ZIP, or everything in one ZIP | JSZip; pictures, PDFs and Word files stored, text compressed | Every entry read back |

Picture sizes: Original, High (2400 px), Medium (1600 px, the default) and Small (1024 px).
Pictures with transparency stay PNG. A picture is never made larger than it was.

Files are named from the File name box. Characters that mail programs or Windows refuse are replaced,
and repeated names get " (2)", " (3)". Each prepared file can be renamed, previewed (first three
PDF pages, the picture, or the list of a ZIP's contents) or removed.

## What each message means

KaiWriter never says that a file was sent: only the person's own mail app can send it.

- **Prepared** – the file exists in this window and passed its check.
- **Download started** – the browser was asked to save it (the web app cannot see the Downloads folder).
- **Saved** – the desktop app wrote it where the person chose.
- **Given to the share menu** – the device share menu accepted the files; the person finishes in the app they picked.
- **Start an email** – opens a draft with the subject and the list of files. A `mailto:` link cannot carry attachments, and the window says so.

## Safeguards

- Files are made from the editor at the moment Prepare is pressed. If the document changes while the
  window is open, the files are marked out of date and cannot be shared or downloaded until prepared again.
- Prepare can be cancelled; nothing half-made is kept.
- A failed item is listed with the reason and a Try again button; the rest are still prepared.
- Over 20 MB in total, the window warns that most email services will refuse the message.
- Everything runs on the device. No AI or paid service is used.

## Limits

- The desktop app's share command takes one file at a time (PDF, Word or a picture); for several
  files, use Download all or one ZIP.
- Browsers on most desktop computers cannot attach files to another app; Download then attach is the
  route there. Safari, Edge and phones offer Share.

Code: `src/components/send/SendExportCentre.tsx`, `src/lib/sendExport/`. Tests: `src/lib/sendExport/__tests__/`.
