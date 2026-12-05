import { createCommand, type LexicalCommand } from 'lexical';

/** Open the Insert/Edit link dialog (Insert ▸ Link, Ctrl/⌘+K). */
export const OPEN_LINK_DIALOG_COMMAND: LexicalCommand<void> = createCommand('OPEN_LINK_DIALOG_COMMAND');
