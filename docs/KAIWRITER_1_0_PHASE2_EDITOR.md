# KaiWriter 1.0, Phase 2: editor reliability check

Date: 27 December 2026. Done in a real Chromium browser against a production build of `main`, by driving the app with the mouse and keyboard.

## Result

No new defects were found in the behaviours checked. Every behaviour below worked. Two of them now have permanent browser tests (`e2e/real-world.e2e.mjs`), so a later change cannot quietly break them.

| Behaviour | Result | Now a permanent test |
|---|---|---|
| Backspace inside a cell edits only the text | Works | Yes |
| Backspace in an empty first cell keeps the table | Works | Yes |
| Backspace on the line after a table keeps the table | Works | Already covered |
| Delete at the end of the line above a table keeps the table | Works | Yes |
| Shift+click selects cells; Delete clears only those; Undo restores them | Works | Yes |
| Shift+arrow across cells selects cells | Works | – |
| Dragging across cells selects them | Works | Already covered |
| Selecting the whole table and pressing Delete removes it; Undo brings it back | Works | Already covered |
| Tab in the last cell adds a row | Works | Yes |
| Ctrl+A selects the whole document (as in Word) | Works | – |
| Undo and redo of typing | Works | – |
| Find and replace all (Ctrl+H), keeping capitals | Works | – |
| Numbered list from "1. " survives reopening | Works | – |
| Link with Ctrl+K | Works | – |
| Bold and italic survive reopening | Works | – |
| Picture pasted from the clipboard | Works | – |
| Picture dropped onto the page | Works | – |
| Picture resize, rotate and caption survive reopening | Works | Yes |
| ...and are the same in the exported Word file (size, 90° turn, caption) | Works | Yes |
| Send & Export shows each file's size, warns above the email size limit, and never says an email was sent | Works | Already covered |

### Note about test speed
The first, very fast automated run reported that Tab and Shift+click "failed". On a second look, those keys had been pressed within about a tenth of a second of the table appearing, before the editor had finished setting up the table. With a person-speed pause (a third of a second) both work every time. This was the test, not KaiWriter, so nothing was changed in the app.

## Not checked here (needs the owner's Mac or iPhone)
- Opening the exported Word files in Microsoft Word and Pages.
- Attaching exported files in Apple Mail on the Mac and the iPhone.
- Safari on iPhone (this check used Chromium).
