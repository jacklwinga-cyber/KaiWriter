import {createCommand,type LexicalCommand} from 'lexical';
import type {ImagePayload} from './nodes/ImageNode';
export const INSERT_IMAGE_COMMAND:LexicalCommand<ImagePayload>=createCommand('INSERT_IMAGE_COMMAND');
export const TOGGLE_FIND_REPLACE_COMMAND:LexicalCommand<void>=createCommand('TOGGLE_FIND_REPLACE_COMMAND');
