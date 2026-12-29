import {createCommand,type LexicalCommand} from 'lexical';
import type {ImagePayload} from './nodes/ImageNode';
export const INSERT_IMAGE_COMMAND:LexicalCommand<ImagePayload>=createCommand('INSERT_IMAGE_COMMAND');
export const TOGGLE_FIND_REPLACE_COMMAND:LexicalCommand<void>=createCommand('TOGGLE_FIND_REPLACE_COMMAND');
/** Fix All / Fix Grammar / Fix Spelling: apply the high-confidence corrections in one step (see lib/fixAll.ts). */
export const FIX_ALL_COMMAND:LexicalCommand<'all'|'grammar'|'spelling'>=createCommand('FIX_ALL_COMMAND');
/** Open Spelling & Grammar to review the suggestions Fix All left. */
export const OPEN_PROOFREAD_EVENT='kaiwriter:open-proofread';
