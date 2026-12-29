import { describe, it, expect } from 'vitest';
import { createEditor, $createParagraphNode, $createTextNode, $getRoot } from 'lexical';
import { $wordAtSelection, replaceTarget, type Target } from '../thesaurusSelection';

describe('professional phrase selection', () => {
  it('looks up selected exact phrases without making them replaceable synonyms', () => {
    const editor = createEditor({namespace:'professional-test',onError:err=>{throw err;}});
    let target: Target | null = null;
    editor.update(()=>{
      const text = $createTextNode('Fit the consumer unit here.');
      $getRoot().append($createParagraphNode().append(text));
      text.select(8,21);
      target = $wordAtSelection();
      expect(target?.text).toBe('consumer unit');
    }, {discrete:true});
    expect(target).not.toBeNull();
    expect(replaceTarget(editor,target!,'distribution board')).toBeNull();
    expect(editor.getEditorState().read(()=>$getRoot().getTextContent())).toBe('Fit the consumer unit here.');
  });
  it('continues to reject unknown multiword selections', () => {
    const editor = createEditor({namespace:'professional-test',onError:err=>{throw err;}});
    editor.update(()=>{
      const text = $createTextNode('some ordinary words');
      $getRoot().append($createParagraphNode().append(text));
      text.select(0,19);
      expect($wordAtSelection()).toBeNull();
    }, {discrete:true});
  });
});
