import {$getSelection,$isRangeSelection,$isTextNode,HISTORY_PUSH_TAG,type LexicalEditor} from 'lexical';
import {$patchStyleText} from '@lexical/selection';
import {loadAdvancedPreferences} from './advancedWriting';
export function applyImportantText(editor:LexicalEditor):boolean{
 let applied=false;const style=loadAdvancedPreferences().importance;
 editor.update(()=>{const selection=$getSelection();if(!$isRangeSelection(selection)||selection.isCollapsed())return;
  $patchStyleText(selection,{color:style.color});
  for(const node of selection.extract())if($isTextNode(node)){if(node.hasFormat('bold')!==style.bold)node.toggleFormat('bold');if(node.hasFormat('underline')!==style.underline)node.toggleFormat('underline');}
  applied=true;
 },{discrete:true,tag:HISTORY_PUSH_TAG});return applied;
}
