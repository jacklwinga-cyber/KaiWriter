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
  { id: 'editor.page', name: 'The page', workspace: 'document', purpose: 'Where you type. Click a word to put the cursor there.' },
  { id: 'editor.tab.Insert', name: 'Insert tab', workspace: 'document', tab: 'Insert', purpose: 'Things you can add to a document: tables, pictures, shapes, links and more.' },
  { id: 'editor.tab.Review', name: 'Review tab', workspace: 'document', tab: 'Review', purpose: 'Checking a document: spelling and grammar, comments and tracked changes.' },
  { id: 'editor.tab.Table Layout', name: 'Table Layout tab', workspace: 'document', tab: 'Table Layout', purpose: 'Appears while the cursor is in a table: add and delete rows and columns, merge cells and set sizes.' },
  { id: 'editor.insert.table', name: 'Table', workspace: 'document', opens: ['editor.tab.Insert'], purpose: 'Opens a grid: move over it to choose how many columns and rows, then click.' },
  { id: 'editor.insert.tableGrid', name: 'Table grid', workspace: 'document', opens: ['editor.insert.table'], purpose: 'Each square is a cell. The label above the grid shows the size, columns first.' },
  { id: 'editor.table.insertRowBelow', name: 'Insert Below', workspace: 'document', opens: ['editor.tab.Table Layout'], purpose: 'Adds a row under the row the cursor is in.' },
  { id: 'editor.table.delete', name: 'Delete', workspace: 'document', opens: ['editor.tab.Table Layout'], purpose: 'Deletes the selected cells, rows, columns or the whole table.' },
  { id: 'editor.table.deleteTable', name: 'Delete Table', workspace: 'document', opens: ['editor.table.delete'], purpose: 'Removes the whole table the cursor is in.' },
  { id: 'editor.undo', name: 'Undo', workspace: 'document', purpose: 'Puts back what you last changed. Ctrl+Z (Cmd+Z on a Mac) does the same.' },
  { id: 'proofread.check', name: 'Spelling & Grammar', workspace: 'document', opens: ['editor.tab.Review'], purpose: 'Checks the whole document and lists each possible mistake. Everything is checked on this device.' },
  { id: 'proofread.pane', name: 'Spelling and grammar pane', workspace: 'document', purpose: 'Lists every possible mistake in the document. Fix or dismiss each one.' },
  { id: 'proofread.suggestion', name: 'Suggestion card', workspace: 'document', purpose: 'Shows what may be wrong and the suggested correction. Click a suggestion to use it, or Ignore to keep your word.' },
  { id: 'dashboard.settings', name: 'Settings', workspace: 'dashboard', purpose: 'Your KaiWriter settings, including workspace backups.' },
  { id: 'backup.workspace.export', name: 'Export protected backup', workspace: 'dashboard', opens: ['dashboard.settings'], purpose: 'Saves everything in this workspace into one password-protected file.' },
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
