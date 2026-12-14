# Genuine Word documents

These files were saved by Microsoft Word. They come from the Apache POI
project's test data (https://github.com/apache/poi, `test-data/document/`)
and are used under the Apache License, Version 2.0. They are unchanged.

`genuineWord.test.ts` opens each one, checks the text against Word's own
XML, saves it as Word again and checks that nothing is lost on reopening.
