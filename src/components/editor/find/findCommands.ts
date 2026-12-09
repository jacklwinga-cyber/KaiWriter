import { createCommand, type LexicalCommand } from 'lexical';

export type FindPanelMode = 'find' | 'replace' | 'goto';

/** Open Find (Ctrl/⌘+F), Replace (Ctrl/⌘+H) or Go To (Ctrl/⌘+G, F5). */
export const OPEN_FIND_COMMAND: LexicalCommand<FindPanelMode> = createCommand('OPEN_FIND_COMMAND');
