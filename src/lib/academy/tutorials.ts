/**
 * KaiAcademy 2.0 (Module 2): guided tutorials that point at the real controls.
 *
 * Each step names a control from the target registry and how to tell that the action
 * really happened. Steps are checked against the application's state (the tables in the
 * document, its text, the open tab, what is shown on screen), never against clicks alone,
 * so the keyboard, mouse and touch all count.
 */
import { TARGETS, findTarget, targetSelector, type Workspace } from './targets';
import type { PracticeSpec } from './practice';

export type Expect =
  | { kind: 'visible'; target: string }
  | { kind: 'tab'; tab: string }
  | { kind: 'tableAdded'; cols: number; rows: number }
  | { kind: 'rowAdded' }
  | { kind: 'tableRemoved' }
  | { kind: 'tableRestored' }
  | { kind: 'textGone'; text: string }
  | { kind: 'status'; match: string; fresh?: boolean }
  /** More of a control than when the step began (a gradient stop added). */
  | { kind: 'moreOf'; target: string }
  /** A choice is on (a radio or toggle with aria-checked or aria-pressed). */
  | { kind: 'checked'; target: string }
  /** A field holds this value (a number typed or chosen). */
  | { kind: 'value'; target: string; value: string }
  /** A control now shows this text, and (optionally) a window has closed. */
  | { kind: 'shows'; target: string; text: string; closed?: string }
  /** Words that were gone when the step began are all back (one Undo). */
  | { kind: 'textBack'; texts: string[] };

export interface TutorialStep {
  id: string;
  target: string;
  title: string;
  instruction: string;
  /** How to do it from the keyboard. */
  keyboard?: string;
  expect: Expect;
  /** What to try if it does not work. */
  recovery: string;
}

export interface Tutorial {
  id: string;
  title: string;
  /** The written guide it belongs to. */
  lessonId: string;
  featureIds: string[];
  workspace: Workspace;
  /** A separate practice document to work in. Tutorials without one never change a document. */
  practice?: PracticeSpec;
  /** Said before starting, when the tutorial makes something outside a practice document. */
  note?: string;
  /** App version the tutorial was checked against. */
  checkedOn: { version: string; date: string };
  steps: TutorialStep[];
}

const CHECKED = { version: '1.0.0', date: '2026-12-28' };

export const TUTORIALS: Tutorial[] = [
  {
    id: 'tut-table', title: 'Insert, change, delete and restore a table', lessonId: 'qg-insert-table', featureIds: ['insert-table', 'table-layout', 'delete-table'], workspace: 'document', checkedOn: CHECKED,
    practice: { lines: ['Practice: a table of materials for a fictional job.', 'Put the table below this line.'] },
    steps: [
      { id: 'insert-tab', target: 'editor.tab.Insert', title: 'Open the Insert tab', instruction: 'Select Insert. It holds everything you can add to a document.', keyboard: 'Press Alt+Shift+R to go to the ribbon tabs, press Tab until Insert is highlighted, then Enter.', expect: { kind: 'tab', tab: 'Insert' }, recovery: 'The Insert tab is in the row of tabs above the ribbon. On a narrow screen, look under More.' },
      { id: 'table-button', target: 'editor.insert.table', title: 'Open Table', instruction: 'Select Table to open the table grid.', keyboard: 'Move to Table with Tab and press Enter.', expect: { kind: 'visible', target: 'editor.insert.tableGrid' }, recovery: 'If the grid closes, select Table again.' },
      { id: 'choose-size', target: 'editor.insert.tableGrid', title: 'Choose 3 columns and 4 rows', instruction: 'Move over the grid until the label says 3 × 4 table, then click. Columns come first.', keyboard: 'Use Tab to move through the squares; the label shows the size. Press Enter on “3 by 4 table”.', expect: { kind: 'tableAdded', cols: 3, rows: 4 }, recovery: 'If you made a different size, press Ctrl+Z (Cmd+Z on a Mac) and try again.' },
      { id: 'layout-tab', target: 'editor.tab.Table Layout', title: 'Open Table Layout', instruction: 'With the cursor in the table, the Table Design and Table Layout tabs appear. Select Table Layout.', expect: { kind: 'tab', tab: 'Table Layout' }, recovery: 'Click inside any cell of the table first, so the table tabs appear.' },
      { id: 'add-row', target: 'editor.table.insertRowBelow', title: 'Add a row', instruction: 'Select Insert Below to add a row under the row the cursor is in.', expect: { kind: 'rowAdded' }, recovery: 'Click in a cell of the table, then select Insert Below again.' },
      { id: 'open-delete', target: 'editor.table.delete', title: 'Open Delete', instruction: 'Select Delete to see what can be deleted.', expect: { kind: 'visible', target: 'editor.table.deleteTable' }, recovery: 'Delete is on the Table Layout tab, next to the row and column buttons.' },
      { id: 'delete-table', target: 'editor.table.deleteTable', title: 'Delete the table', instruction: 'Select Delete Table. It is only a practice document, and the next step brings it back.', expect: { kind: 'tableRemoved' }, recovery: 'Click in the table, then open Delete again.' },
      { id: 'undo', target: 'editor.undo', title: 'Bring it back with Undo', instruction: 'Select Undo to put the table back.', keyboard: 'Press Ctrl+Z (Cmd+Z on a Mac).', expect: { kind: 'tableRestored' }, recovery: 'Undo is the curved arrow at the top left.' },
    ],
  },
  {
    id: 'tut-proofread', title: 'Fix a spelling mistake and check a whole document', lessonId: 'pr-spelling', featureIds: ['spelling-grammar'], workspace: 'document', checkedOn: CHECKED,
    practice: { lines: ['Thank you for your letter. We will recieve the materials on Monday.', 'Please let us know if the dates suit you.'] },
    steps: [
      { id: 'click-word', target: 'editor.page', title: 'Click the underlined word', instruction: '“recieve” is underlined in red. Click it to see suggestions. Checking happens on this device.', expect: { kind: 'visible', target: 'proofread.suggestion' }, recovery: 'Wait a moment for the underline to appear, then click on the word itself.' },
      { id: 'accept', target: 'proofread.suggestion', title: 'Accept the correction', instruction: 'Select “receive” to correct the word.', expect: { kind: 'textGone', text: 'recieve' }, recovery: 'If the card closed, click the word again.' },
      { id: 'review-tab', target: 'editor.tab.Review', title: 'Open the Review tab', instruction: 'To check a whole document, select Review.', expect: { kind: 'tab', tab: 'Review' }, recovery: 'Review is in the row of tabs above the ribbon.' },
      { id: 'check-all', target: 'proofread.check', title: 'Check the whole document', instruction: 'Select Spelling & Grammar. A pane lists anything else to look at.', keyboard: 'Click in the document, then press F7.', expect: { kind: 'visible', target: 'proofread.pane' }, recovery: 'Spelling & Grammar is the first button on the Review tab.' },
    ],
  },
  {
    id: 'tut-backup', title: 'Make a protected backup of your workspace', lessonId: 'gs-backup', featureIds: ['backups'], workspace: 'dashboard', checkedOn: CHECKED,
    note: 'This saves a real backup file of your workspace to your device. It does not change or remove anything.',
    steps: [
      { id: 'settings', target: 'dashboard.settings', title: 'Open Settings', instruction: 'Select Settings in the side panel.', expect: { kind: 'visible', target: 'backup.workspace.export' }, recovery: 'Settings is near the bottom of the side panel. If the panel is hidden, open it first.' },
      { id: 'export', target: 'backup.workspace.export', title: 'Choose Export protected backup', instruction: 'Under Workspace & backups, select Export protected backup.', expect: { kind: 'visible', target: 'backup.dialog' }, recovery: 'Scroll down in Settings to Workspace & backups.' },
      { id: 'save', target: 'backup.dialog', title: 'Set a password and save', instruction: 'Type a password twice, tick that you understand it cannot be recovered, then save. Keep the password somewhere safe, apart from the file.', expect: { kind: 'status', match: 'Encrypted backup verified' }, recovery: 'Both passwords must match and the box must be ticked before you can save.' },
    ],
  },
  {
    id: 'tut-gradient', title: 'Fill a shape with a gradient that fades to transparent', lessonId: 'ks-gradients', featureIds: ['kaistudio-style'], workspace: 'dashboard', checkedOn: CHECKED,
    note: 'This makes a new KaiStudio design to practise in. Your other designs are not changed.',
    steps: [
      { id: 'brand', target: 'dashboard.brandStudio', title: 'Open Brand Studio', instruction: 'Select Brand Studio in the side panel.', expect: { kind: 'visible', target: 'studio.open' }, recovery: 'Brand Studio is in the side panel on the left. If the panel is hidden, open it first.' },
      { id: 'studio', target: 'studio.open', title: 'Open KaiStudio', instruction: 'Select KaiStudio at the top of Brand Studio.', expect: { kind: 'visible', target: 'studio.newDesign' }, recovery: 'KaiStudio is in the row of Brand Studio tools at the top.' },
      { id: 'new', target: 'studio.newDesign', title: 'Start a practice design', instruction: 'Open New design… and choose any size, such as one under Social media.', keyboard: 'Move to New design… with Tab, then use the arrow keys to choose a size.', expect: { kind: 'status', match: 'New ', fresh: true }, recovery: 'New design… is a list at the top of KaiStudio, next to the design’s name.' },
      { id: 'rect', target: 'studio.tool.rect', title: 'Draw a rectangle', instruction: 'Select Rectangle in the tools down the side, then drag on the artboard to draw one.', keyboard: 'Press R, then drag on the artboard.', expect: { kind: 'visible', target: 'studio.fill' }, recovery: 'Press the mouse button on the artboard and move before letting go. If Properties does not show Fill paint, click the rectangle to select it.' },
      { id: 'linear', target: 'studio.fill.linear', title: 'Choose a linear gradient', instruction: 'Under Fill paint, select Linear. The rectangle now blends between two colours.', expect: { kind: 'visible', target: 'studio.fill.stops' }, recovery: 'Linear is in the row Solid, Linear, Radial, Conic under Fill paint.' },
      { id: 'stop', target: 'studio.fill.stops', title: 'Add a colour stop', instruction: 'Click the middle of the gradient bar to add a third stop, then pick a colour for it below the bar.', expect: { kind: 'moreOf', target: 'studio.fill.stop' }, recovery: 'Click the bar itself, between the stops, not on a stop.' },
      { id: 'fade', target: 'studio.fill.stopOpacity', title: 'Fade one end to transparent', instruction: 'Select the last stop and set Stop opacity to 0. That end of the shape fades to nothing, like a glow.', expect: { kind: 'value', target: 'studio.fill.stopOpacity', value: '0' }, recovery: 'Stop opacity is under the gradient bar once a stop is selected.' },
      { id: 'radial', target: 'studio.fill.radial', title: 'Try a radial gradient', instruction: 'Select Radial. The same stops now spread out from the centre, as for a sun or a glow.', expect: { kind: 'checked', target: 'studio.fill.radial' }, recovery: 'Radial is next to Linear under Fill paint.' },
    ],
  },
  {
    id: 'tut-language', title: 'Choose British English for spelling and grammar', lessonId: 'pr-british', featureIds: ['english-variants'], workspace: 'document', checkedOn: { version: '1.0.0', date: '2026-12-29' },
    note: 'The language you choose applies to all your documents. You can change it back the same way.',
    practice: { lines: ['We will paint the walls a light color before the handover.'] },
    steps: [
      { id: 'open', target: 'editor.language', title: 'Open the language choice', instruction: 'In the status bar below the page, select the language name, for example English (United Kingdom).', expect: { kind: 'visible', target: 'language.dialog' }, recovery: 'The status bar is the thin strip under the page, with the word count. If the window is small, scroll down to it.' },
      { id: 'choose', target: 'language.option.en-GB', title: 'Choose English (United Kingdom)', instruction: 'Select English (United Kingdom) in the list. You can type “United” in the search box to find it.', expect: { kind: 'checked', target: 'language.option.en-GB' }, recovery: 'If it is not listed, clear the search box.' },
      { id: 'ok', target: 'language.ok', title: 'Save it with OK', instruction: 'Select OK. The status bar now shows English (United Kingdom).', expect: { kind: 'shows', target: 'editor.language', text: 'English (United Kingdom)', closed: 'language.dialog' }, recovery: 'Cancel closes the window without saving. Open it again and choose OK.' },
      { id: 'fix', target: 'editor.page', title: 'Fix the American spelling', instruction: '“color” is underlined: British English spells it “colour”. Click the word and choose colour.', expect: { kind: 'textGone', text: 'color' }, recovery: 'Wait a moment for the underline, then click on the word itself. You can also type the correction.' },
    ],
  },
  {
    id: 'tut-fix-all', title: 'Fix the certain mistakes in one click, then undo them in one go', lessonId: 'pr-fix-all', featureIds: ['fix-all'], workspace: 'document', checkedOn: { version: '1.0.0', date: '2026-12-29' },
    practice: { lines: ['We could of left earlier.', 'Please send the the report.', 'The delay will effect the price.'] },
    steps: [
      { id: 'review-tab', target: 'editor.tab.Review', title: 'Open the Review tab', instruction: 'Select Review in the row of tabs.', expect: { kind: 'tab', tab: 'Review' }, recovery: 'On a narrow screen, Review may be under More ▾.' },
      { id: 'fix-all', target: 'proofread.fixAll', title: 'Select Fix All', instruction: 'Select Fix All. It changes only the mistakes KaiWriter is sure about and tells you how many it fixed.', expect: { kind: 'textGone', text: 'could of' }, recovery: 'Fix All is in the Proofing group, beside Spelling & Grammar. If nothing changes, click in the document first.' },
      { id: 'undo', target: 'editor.undo', title: 'Put them all back with one Undo', instruction: 'Select Undo once. All three changes come back together, so you can review them one by one instead.', keyboard: 'Ctrl+Z (Cmd+Z on a Mac).', expect: { kind: 'textBack', texts: ['could of', 'the the', 'will effect'] }, recovery: 'Undo is at the top left, above the ribbon. Press it only once.' },
    ],
  },
];

export const tutorialById = (id: string) => TUTORIALS.find((t) => t.id === id);
export const tutorialsForLesson = (lessonId: string) => TUTORIALS.filter((t) => t.lessonId === lessonId);

/** What a step's check looks at: read from the screen and the document, not from clicks. */
export interface Snapshot { tables: { rows: number; cols: number }[]; text: string; tab: string | null; visible: string[]; status: string; counts: Record<string, number>; checked: string[]; values: Record<string, string>; labels?: Record<string, string> }

export function takeSnapshot(doc: Document = document): Snapshot {
  const ed = doc.querySelector<HTMLElement>('[data-lexical-editor="true"]');
  const tables = ed ? [...ed.querySelectorAll('table')].map((t) => ({ rows: t.rows.length, cols: Math.max(0, ...[...t.rows].map((r) => r.cells.length)) })) : [];
  return {
    tables,
    text: ed?.textContent ?? '',
    tab: doc.querySelector<HTMLElement>('button[data-kw-tab][data-kw-active]')?.dataset.kwTab ?? null,
    visible: TARGETS.filter((t) => findTarget(t.id, doc)).map((t) => t.id),
    status: [...doc.querySelectorAll('[role="status"]')].map((e) => e.textContent ?? '').join('\n'),
    counts: Object.fromEntries(TARGETS.map((t) => [t.id, doc.querySelectorAll(targetSelector(t)).length])),
    values: Object.fromEntries(TARGETS.flatMap((t) => { const el = findTarget(t.id, doc); return el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? [[t.id, el.value]] : []; })),
    checked: TARGETS.filter((t) => { const el = findTarget(t.id, doc); return !!el && (el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-selected') === 'true'); }).map((t) => t.id),
    labels: Object.fromEntries(TARGETS.flatMap((t) => { const el = findTarget(t.id, doc); return el ? [[t.id, (el.textContent ?? '').trim().slice(0, 200)]] : []; })),
  };
}

const total = (s: Snapshot) => s.tables.reduce((n, t) => n + t.rows, 0);

/** Whether the step's action really happened, comparing the screen now with when the step began. */
export function stepDone(e: Expect, before: Snapshot, now: Snapshot): boolean {
  switch (e.kind) {
    case 'visible': return now.visible.includes(e.target);
    case 'tab': return now.tab === e.tab;
    case 'tableAdded': return now.tables.length > before.tables.length && now.tables.some((t) => t.cols === e.cols && t.rows === e.rows);
    case 'rowAdded': return now.tables.length === before.tables.length && total(now) > total(before);
    case 'tableRemoved': return now.tables.length < before.tables.length;
    case 'tableRestored': return now.tables.length > before.tables.length;
    case 'textGone': return before.text.includes(e.text) ? !now.text.includes(e.text) : false;
    case 'status': return now.status.includes(e.match) && (!e.fresh || now.status !== before.status);
    case 'moreOf': return (now.counts[e.target] ?? 0) > (before.counts[e.target] ?? 0);
    case 'checked': return now.checked.includes(e.target);
    case 'value': return now.values[e.target] === e.value;
    case 'shows': return (now.labels?.[e.target] ?? '').includes(e.text) && (!e.closed || !now.visible.includes(e.closed));
    case 'textBack': return e.texts.every((t) => !before.text.includes(t) && now.text.includes(t));
  }
}
