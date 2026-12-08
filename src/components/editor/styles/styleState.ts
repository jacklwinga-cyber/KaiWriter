import { createCommand, type LexicalCommand } from 'lexical';
/** Apply a paragraph style by name: Normal, Title, Heading1–Heading3 or Quote. */
export const APPLY_STYLE_COMMAND: LexicalCommand<string> = createCommand('APPLY_STYLE_COMMAND');
