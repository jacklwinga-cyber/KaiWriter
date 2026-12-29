/**
 * KaiAcademy 2.0 (Module 2.6): the registry of controls a guided tutorial can point at.
 *
 * Each control has a stable name, set on the real control as `data-kw-target`, so tutorials
 * never depend on CSS classes, positions or wording that change when the interface is
 * redesigned. Ribbon tabs use their existing `data-kw-tab` name. A unit test checks that
 * every name used here is set somewhere in the app's source.
 */
export type Workspace = 'dashboard' | 'document';

export interface Target {
  id: string;
  /** The control's name as the person sees it. */
  name: string;
  workspace: Workspace;
  /** What it is for, for "Explain this tool". */
  purpose: string;
  /** Targets to open first when this one is hidden (a tab, a menu or a panel). */
  opens?: string[];
  /** Which ribbon tab, when it is a tab. */
  tab?: string;
}

export const TARGETS: Target[] = [
  { id: 'editor.tab.more', name: 'More ▾', workspace: 'document', purpose: 'On a narrow screen, the ribbon tabs that do not fit are listed here.' },
  { id: 'editor.page', name: 'The page', workspace: 'document', purpose: 'Where you type. Click a word to put the cursor there.' },
  { id: 'editor.tab.Insert', name: 'Insert tab', workspace: 'document', tab: 'Insert', opens: ['editor.tab.more'], purpose: 'Things you can add to a document: tables, pictures, shapes, links and more.' },
  { id: 'editor.tab.Review', name: 'Review tab', workspace: 'document', tab: 'Review', opens: ['editor.tab.more'], purpose: 'Checking a document: spelling and grammar, comments and tracked changes.' },
  { id: 'editor.tab.Table Layout', name: 'Table Layout tab', workspace: 'document', tab: 'Table Layout', opens: ['editor.tab.more'], purpose: 'Appears while the cursor is in a table: add and delete rows and columns, merge cells and set sizes.' },
  { id: 'editor.insert.table', name: 'Table', workspace: 'document', opens: ['editor.tab.Insert'], purpose: 'Opens a grid: move over it to choose how many columns and rows, then click.' },
  { id: 'editor.insert.tableGrid', name: 'Table grid', workspace: 'document', opens: ['editor.insert.table'], purpose: 'Each square is a cell. The label above the grid shows the size, columns first.' },
  { id: 'editor.table.insertRowBelow', name: 'Insert Below', workspace: 'document', opens: ['editor.tab.Table Layout'], purpose: 'Adds a row under the row the cursor is in.' },
  { id: 'editor.table.delete', name: 'Delete', workspace: 'document', opens: ['editor.tab.Table Layout'], purpose: 'Deletes the selected cells, rows, columns or the whole table.' },
  { id: 'editor.table.deleteTable', name: 'Delete Table', workspace: 'document', opens: ['editor.table.delete'], purpose: 'Removes the whole table the cursor is in.' },
  { id: 'editor.undo', name: 'Undo', workspace: 'document', purpose: 'Puts back what you last changed. Ctrl+Z (Cmd+Z on a Mac) does the same.' },
  { id: 'proofread.check', name: 'Spelling & Grammar', workspace: 'document', opens: ['editor.tab.Review'], purpose: 'Checks the whole document and lists each possible mistake. Everything is checked on this device.' },
  { id: 'proofread.pane', name: 'Spelling and grammar pane', workspace: 'document', purpose: 'Lists every possible mistake in the document. Fix or dismiss each one.' },
  { id: 'proofread.fixAll', name: 'Fix All', workspace: 'document', opens: ['editor.tab.Review'], purpose: 'Fixes the mistakes KaiWriter is sure about in one go. Undo puts them all back at once.' },
  { id: 'editor.language', name: 'Proofing language', workspace: 'document', purpose: 'The language name in the status bar below the page. Select it to choose the language spelling and grammar are checked in.' },
  { id: 'language.dialog', name: 'Language window', workspace: 'document', opens: ['editor.language'], purpose: 'Lists the proofing languages. The one you choose applies to all your documents.' },
  { id: 'language.option.en-GB', name: 'English (United Kingdom)', workspace: 'document', opens: ['editor.language'], purpose: 'British English: colour, organise, licence (noun) and practise (verb).' },
  { id: 'language.ok', name: 'OK', workspace: 'document', opens: ['editor.language'], purpose: 'Saves the language you chose.' },
  { id: 'proofread.suggestion', name: 'Suggestion card', workspace: 'document', purpose: 'Shows what may be wrong and the suggested correction. Click a suggestion to use it, or Ignore to keep your word.' },
  { id: 'dashboard.settings', name: 'Settings', workspace: 'dashboard', purpose: 'Your KaiWriter settings, including workspace backups.' },
  { id: 'backup.workspace.export', name: 'Export protected backup', workspace: 'dashboard', opens: ['dashboard.settings'], purpose: 'Saves everything in this workspace into one password-protected file.' },
  { id: 'dashboard.brandStudio', name: 'Brand Studio', workspace: 'dashboard', purpose: 'Brand profiles, the logo designer, KaiStudio and print designs.' },
  { id: 'studio.open', name: 'KaiStudio', workspace: 'dashboard', opens: ['dashboard.brandStudio'], purpose: 'The vector design canvas: shapes, paths, text, colour, gradients and effects.' },
  { id: 'studio.newDesign', name: 'New design…', workspace: 'dashboard', opens: ['studio.open'], purpose: 'Starts a new design at a size you choose. Your other designs are kept.' },
  { id: 'studio.tool.rect', name: 'Rectangle', workspace: 'dashboard', opens: ['studio.open'], purpose: 'Adds a rectangle to the artboard and selects it.' },
  { id: 'studio.fill', name: 'Fill paint', workspace: 'dashboard', purpose: 'How the inside of the selected shape is painted: a colour, a gradient or a colour field.' },
  { id: 'studio.fill.linear', name: 'Linear', workspace: 'dashboard', purpose: 'A gradient that blends in a straight line, at the angle you set.' },
  { id: 'studio.fill.radial', name: 'Radial', workspace: 'dashboard', purpose: 'A gradient that blends outwards from a centre.' },
  { id: 'studio.fill.stops', name: 'Gradient bar', workspace: 'dashboard', purpose: 'Shows the gradient. Click it to add a colour stop; select a stop to change its colour, position and opacity.' },
  { id: 'studio.fill.stop', name: 'Colour stop', workspace: 'dashboard', purpose: 'One colour in the gradient. Drag it along the bar to move it.' },
  { id: 'studio.fill.stopOpacity', name: 'Stop opacity', workspace: 'dashboard', purpose: 'How see-through the selected stop is. 0% fades the gradient to nothing there.' },
  { id: 'backup.dialog', name: 'Export protected backup window', workspace: 'dashboard', purpose: 'Choose a password, confirm it, then save the backup file.' },
];

export const targetById = (id: string) => TARGETS.find((t) => t.id === id);

/** The CSS selector for a target. Tabs use the ribbon's own `data-kw-tab`; the page is Lexical's root. */
export function targetSelector(t: Target): string {
  if (t.tab) return `button[data-kw-tab="${t.tab}"]`;
  if (t.id === 'editor.page') return '[data-lexical-editor="true"]';
  return `[data-kw-target="${t.id}"]`;
}

/** A visible element for the target, or null. */
export function findTarget(id: string, root: ParentNode = document): HTMLElement | null {
  const t = targetById(id);
  if (!t) return null;
  for (const el of root.querySelectorAll<HTMLElement>(targetSelector(t))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden') return el;
  }
  return null;
}
