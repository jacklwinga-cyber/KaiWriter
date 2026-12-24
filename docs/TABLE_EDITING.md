# Table editing

Everything below is on the table right-click menu. Most of it is also on the Table Design and Table Layout tabs.
Code: `src/components/editor/table/` (actions in `tableActions.ts`, commands in `useTableCommand.ts`, menu in `TableMenu.tsx`), and `plugins/TableDesignPlugin.tsx`, `plugins/TableHandlesPlugin.tsx`.

| Task | How |
|---|---|
| Select a cell, row, column or the table | Right-click ▸ Select cell / row / column / table; ribbon Select; the ⊕ handle at the table's top-left; drag across cells |
| Copy or cut the whole table | Right-click ▸ Copy table / Cut table. It goes on the clipboard as a table (HTML and text), so it pastes into KaiWriter, Word, Outlook and Gmail |
| Duplicate | Right-click ▸ Duplicate table puts a copy straight below, with an empty paragraph between |
| Move the table | Right-click ▸ Move table up / down moves it past the paragraph or block next to it; or drag the ⊕ handle |
| Move a row | Right-click ▸ Move row up / down, or **Alt+Shift+↑ / ↓** (as in Word). Rows joined by a merged cell are refused with a message |
| Add a row at the end | **Tab** in the last cell, as in Word |
| Insert and delete rows and columns, merge and split | Right-click menu or Table Layout |
| Sizes | Distribute rows/columns evenly, AutoFit to contents or window, drag borders |
| Sort, split, convert to text, formulas | Right-click menu or Table Layout |
| Delete the table | Right-click ▸ Delete table; select it, then Delete or Backspace |

With Track Changes on, changes to a table's structure (rows, columns, merges, moves, duplicate, cut) are refused with a message, because they can't be tracked. Selecting and copying still work.

Every change can be undone with Ctrl+Z.

A selection made from the menu or ribbon now shades only the selected cells. Before this change it shaded the whole table.
