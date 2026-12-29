/**
 * Every keyboard shortcut KaiWriter has, for the Keyboard Shortcuts dialog.
 * Keys are written for Windows and Linux; on a Mac, Ctrl is Cmd (⌘) and Alt is
 * Option (⌥) unless `mac` says otherwise.
 */
export interface ShortcutInfo {
  keys: string;
  /** Mac keys, when not simply Ctrl→Cmd and Alt→Option. */
  mac?: string;
  label: string;
  group: 'Text' | 'Paragraph' | 'Insert' | 'Editing' | 'Review' | 'File and view';
  /** Some browsers keep these for themselves (a tab or window shortcut). */
  browserMayKeep?: boolean;
}

export const SHORTCUTS: ShortcutInfo[] = [
  { keys: 'Ctrl+B', label: 'Bold', group: 'Text' },
  { keys: 'Ctrl+I', label: 'Italic', group: 'Text' },
  { keys: 'Ctrl+U', label: 'Underline', group: 'Text' },
  { keys: 'Ctrl+Shift+>', label: 'Increase font size', group: 'Text' },
  { keys: 'Ctrl+Shift+<', label: 'Decrease font size', group: 'Text' },
  { keys: 'Ctrl+Shift+P', label: 'Font size (Font dialog)', group: 'Text' },
  { keys: 'Ctrl+]', label: 'Increase font size by 1 point', group: 'Text' },
  { keys: 'Ctrl+[', label: 'Decrease font size by 1 point', group: 'Text' },
  { keys: 'Shift+F3', mac: 'Shift+F3', label: 'Change case (lower, UPPER, Title)', group: 'Text' },
  { keys: 'Ctrl+D', label: 'Font dialog', group: 'Text' },

  { keys: 'Ctrl+E', label: 'Center', group: 'Paragraph' },
  { keys: 'Ctrl+L', label: 'Align left', group: 'Paragraph' },
  { keys: 'Ctrl+R', label: 'Align right', group: 'Paragraph' },
  { keys: 'Ctrl+J', label: 'Justify', group: 'Paragraph' },
  { keys: 'Ctrl+1', label: 'Single line spacing', group: 'Paragraph', browserMayKeep: true },
  { keys: 'Ctrl+2', label: 'Double line spacing', group: 'Paragraph', browserMayKeep: true },
  { keys: 'Ctrl+5', label: '1.5 line spacing', group: 'Paragraph', browserMayKeep: true },
  { keys: 'Ctrl+Shift+N', label: 'Normal style', group: 'Paragraph', browserMayKeep: true },
  { keys: 'Ctrl+Alt+1', label: 'Heading 1', group: 'Paragraph' },
  { keys: 'Ctrl+Alt+2', label: 'Heading 2', group: 'Paragraph' },
  { keys: 'Ctrl+Alt+3', label: 'Heading 3', group: 'Paragraph' },

  { keys: 'Ctrl+K', label: 'Insert or edit a link', group: 'Insert' },
  { keys: 'Ctrl+Enter', label: 'Page break', group: 'Insert' },
  { keys: 'Alt+=', label: 'Insert a new equation', group: 'Insert' },
  { keys: 'Ctrl+Shift+Enter', label: 'Column break (in a table: split the table)', group: 'Insert' },
  { keys: 'Ctrl+Alt+F', label: 'Footnote', group: 'Insert' },

  { keys: 'Ctrl+Z', label: 'Undo', group: 'Editing' },
  { keys: 'Ctrl+Y', mac: 'Cmd+Shift+Z', label: 'Redo', group: 'Editing' },
  { keys: 'Ctrl+F', label: 'Find', group: 'Editing' },
  { keys: 'Ctrl+H', label: 'Find and replace', group: 'Editing' },
  { keys: 'Ctrl+G', label: 'Go To (page, heading, table, picture, link)', group: 'Editing' },

  { keys: 'Ctrl+Alt+M', label: 'New comment', group: 'Review' },
  { keys: 'F7', mac: 'F7', label: 'Spelling & Grammar', group: 'Review' },
  { keys: 'Shift+F7', mac: 'Shift+F7', label: 'Thesaurus', group: 'Review' },

  { keys: 'Alt+Q', label: 'Tell me what you want to do', group: 'File and view' },
  { keys: 'Alt+Shift+R', label: 'Move to the ribbon tabs', group: 'File and view' },
  { keys: 'Alt+Shift+G', label: 'Move between a guided tutorial and KaiWriter', group: 'File and view' },
  { keys: 'Ctrl+/', label: 'Keyboard shortcuts (this list)', group: 'File and view' },
  { keys: 'Ctrl+P', label: 'Print (with preview and page range)', group: 'File and view' },
  { keys: 'Ctrl+Shift+G', label: 'Word count and readability', group: 'File and view' },
  { keys: 'F1', label: 'Help on KaiWriter’s tools', group: 'File and view' },
  { keys: 'Ctrl+F1', label: 'Collapse or show the ribbon', group: 'File and view' },
  { keys: 'Ctrl+Shift+8', label: 'Show or hide formatting marks (¶)', group: 'File and view' },
];

export function shortcutKeysFor(s: ShortcutInfo, apple: boolean): string {
  if (!apple) return s.keys;
  return s.mac ?? s.keys.replace(/\bCtrl\b/g, 'Cmd').replace(/\bAlt\b/g, 'Option');
}
