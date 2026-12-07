import {useEffect} from 'react';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {$addUpdateTag,$getSelection,$isRangeSelection,$isTextNode,COMMAND_PRIORITY_LOW,KEY_DOWN_COMMAND,HISTORY_PUSH_TAG} from 'lexical';
import {useEditorPreferences} from '../../../contexts/useEditorPreferences';
import {correctCommonTypo} from '../../../lib/writingPreferences';
export function AutoCorrectPlugin(){
 const [editor]=useLexicalComposerContext();const {languageToolCode}=useEditorPreferences();
 useEffect(()=>editor.registerCommand(KEY_DOWN_COMMAND,event=>{
  if(!languageToolCode.startsWith('en')||!event||editor.isComposing()||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||![' ','.',',','!','?',':',';'].includes(event.key))return false;
  const selection=$getSelection();if(!$isRangeSelection(selection)||!selection.isCollapsed()||selection.anchor.type!=='text')return false;
  const node=selection.anchor.getNode();if(!$isTextNode(node)||node.hasFormat('code')||!node.isSimpleText())return false;
  const offset=selection.anchor.offset;const text=node.getTextContent();
  if(/[A-Za-z]/.test(text[offset]??''))return false;
  const match=text.slice(0,offset).match(/(?:^|\s)([A-Za-z]+)$/);if(!match)return false;
  const word=match[1],fixed=correctCommonTypo(word,undefined,languageToolCode);if(!fixed)return false;
  event.preventDefault();$addUpdateTag(HISTORY_PUSH_TAG);node.spliceText(offset-word.length,word.length,fixed+event.key,true);
  return true;
 },COMMAND_PRIORITY_LOW),[editor,languageToolCode]);
 return null;
}
