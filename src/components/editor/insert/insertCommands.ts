import { createCommand, type LexicalCommand } from 'lexical';

/** Insert ▸ Date & Time: as text, or as a field that updates itself. */
export const INSERT_DATE_COMMAND: LexicalCommand<{ format: string; auto: boolean }> = createCommand('INSERT_DATE_COMMAND');
/** Insert ▸ Horizontal Line. */
export const INSERT_LINE_COMMAND: LexicalCommand<void> = createCommand('INSERT_LINE_COMMAND');
