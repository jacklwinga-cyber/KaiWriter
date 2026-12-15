# Word 97–2003 (.doc) test files

`word/` holds files saved by Microsoft Word, from the Apache POI project's test data
(https://github.com/apache/poi, `test-data/document/`), used under the Apache License,
Version 2.0, unchanged. They include a Word 6 file, a Word for Windows 2.0 file, a
password-protected file and four files from POI's fuzz testing (damaged on purpose).

`word/libreoffice-words.json` is the text LibreOffice 7 reads from each file it can open
(`soffice --convert-to txt`), split into words. It is the independent reference the
reader is checked against.

`converted/` holds every Word file of the .docx compatibility corpus
(`../docx`, `../docx/genuine-word`, `../corpus`), saved as Word 97–2003 by LibreOffice
(`soffice --convert-to "doc:MS Word 97"`). Each must open with the same words, headings,
tables, list items, pictures, quotes and notes as the original .docx.

`headers/firstoddeven.docx` was made for these tests (different first page, odd and even
headers, custom margins, Roman page numbers starting at 3); `firstoddeven.doc` is LibreOffice's
.doc of it. The .doc must give the same headers, footers and page settings as the .docx.

`shapes/lines.docx` was made for these tests (a flat line and four diagonal lines with flips
and arrowheads); `lines.doc` is LibreOffice's .doc of it. `shapes/shapes.doc` is LibreOffice's
.doc of twelve rectangles, with each shape's type number then set to a different Word shape
(oval, right arrow, star, can, pentagon, left, down, up and left-right arrows, lightning
bolt, flowchart process and terminator); LibreOffice reads those numbers as the same shapes.
