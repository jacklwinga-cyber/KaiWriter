import { createCommand, type LexicalCommand, type NodeKey } from 'lexical';
import type { Drawing } from '../../../lib/drawings';

/** Insert ▸ Shapes / Text Box / Chart. `edit` opens Format straight away (a new text box). */
export const INSERT_DRAWING_COMMAND: LexicalCommand<{ drawing: Drawing; width: number; height: number; edit?: boolean }> = createCommand('INSERT_DRAWING_COMMAND');
/** Open Format Shape / Edit Chart for a drawing. */
export const OPEN_DRAWING_DIALOG_COMMAND: LexicalCommand<NodeKey> = createCommand('OPEN_DRAWING_DIALOG_COMMAND');
