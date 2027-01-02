import {beforeEach,expect,it,vi} from 'vitest';
import {createEditor,$getRoot,$createParagraphNode,$createTextNode,$getSelection,$isRangeSelection} from 'lexical';
import {registerTypedVocabulary,committedTypedWord} from '../typedVocabularyLearning';
import {clearCorrectionMemory,loadCorrectionMemory,rememberCompletion,rememberVerifiedTypedWord,setLearning,setTypedLearning,learnedCompletions,mergeCorrectionMemory} from '../../../../lib/correctionMemory';
import {setStorageOwner} from '../../../../lib/idb';
beforeEach(()=>{setStorageOwner('guest');localStorage.clear();});
it('recognises just one inserted delimiter with a complete ordinary word',()=>{
 expect(committedTypedWord('sweetener','sweetener ',10)).toBe('sweetener');
 expect(committedTypedWord('a sweetener','a sweetener ',12)).toBe('sweetener');
 for(const [before,after,caret] of [
  ['', 'sweetener ',10],['sweetener','sweetener  ',11],['email@sweetener','email@sweetener ',16],
  ['https://sweetener','https://sweetener ',18],['sweetener123','sweetener 123',10],
  ['Sweetener','Sweetener ',10],['sweetener','sweet ener',6],['a\nsweetener','a\nsweetener ',12]
 ] as const)expect(committedTypedWord(before,after,caret),after).toBeNull();
});
it('keeps typed memory off by default, bounded, subordinate to explicit choices, and clearable',()=>{
 rememberVerifiedTypedWord('sweetener',100);
 expect(loadCorrectionMemory().completions).toBeUndefined();
 setTypedLearning(true);
 rememberVerifiedTypedWord('sweetener',100);
 rememberVerifiedTypedWord('sweetener',200);
 expect(loadCorrectionMemory().completions).toEqual([{word:'sweetener',times:1,last:100,typed:true}]);
 rememberVerifiedTypedWord('sweetener',30101);
 rememberCompletion('sweeteners',30102);
 expect(learnedCompletions('sweeten')).toEqual(['sweeteners','sweetener']);
 rememberCompletion('sweetener',30103);
 expect(loadCorrectionMemory().completions?.find(x=>x.word==='sweetener')?.typed).toBeUndefined();
 setLearning(false);rememberVerifiedTypedWord('invoice',40000);
 expect(learnedCompletions('sweeten')).toEqual([]);
 expect(loadCorrectionMemory().completions?.some(x=>x.word==='invoice')).toBe(false);
 clearCorrectionMemory();
 expect(loadCorrectionMemory().completions??[]).toEqual([]);
});
it('a restore never enables passive learning and preserves typed provenance and explicit cap',()=>{
 const completions=Array.from({length:180},(_,i)=>({word:'letter'+String.fromCharCode(97+Math.floor(i/26),97+i%26),times:1,last:i,typed:true}));
 mergeCorrectionMemory({learn:true,learnTyped:true,completions});
 expect(loadCorrectionMemory().learnTyped).toBeUndefined();
 expect(loadCorrectionMemory().completions?.length).toBe(100);
 expect(loadCorrectionMemory().completions?.every(c=>c.typed)).toBe(true);
});
it('actual Lexical updates remember a completed known word only while opted in, never a bulk paste or unknown word',async()=>{
 const editor=createEditor({namespace:'typed-learning-test',onError:e=>{throw e}});
 const verify=vi.fn(async (word:string)=>word==='sweetener');
 const off=registerTypedVocabulary(editor,'en-GB',verify);
 const set=(str:string,tag?:string)=>editor.update(()=>{const root=$getRoot();root.clear();const node=$createTextNode(str);root.append($createParagraphNode().append(node));node.selectEnd();},{discrete:true,tag});
 const space=()=>editor.update(()=>{const sel=$getSelection();if($isRangeSelection(sel))sel.insertText(' ');},{discrete:true});
 try{
  set('sweetener');space();await Promise.resolve();expect(verify).not.toHaveBeenCalled();
  setTypedLearning(true);
  set('sweetener ' ,'paste');await Promise.resolve();expect(verify).not.toHaveBeenCalled();
  set('sweetener');space();await vi.waitFor(()=>expect(loadCorrectionMemory().completions?.[0]?.word).toBe('sweetener'));
  expect(verify).toHaveBeenCalledWith('sweetener','en-GB');
  set('zzunknown');space();await vi.waitFor(()=>expect(verify).toHaveBeenCalledWith('zzunknown','en-GB'));
  expect(loadCorrectionMemory().completions?.some(x=>x.word==='zzunknown')).toBe(false);
  expect(JSON.stringify(loadCorrectionMemory())).not.toContain('zzunknown');
 }finally{off();}
});
it('does not save an asynchronous result in a different workspace or after consent is withdrawn',async()=>{
 const editor=createEditor({namespace:'typed-scope-test',onError:e=>{throw e}});
 let resolve!: (known:boolean)=>void;
 const verify=vi.fn(()=>new Promise<boolean>(r=>{resolve=r;}));
 const off=registerTypedVocabulary(editor,'en-GB',verify);
 setTypedLearning(true);
 try{
  editor.update(()=>{const node=$createTextNode('sweetener');$getRoot().append($createParagraphNode().append(node));node.selectEnd();},{discrete:true});
  editor.update(()=>{const sel=$getSelection();if($isRangeSelection(sel))sel.insertText(' ');},{discrete:true});
  expect(verify).toHaveBeenCalled();
  setStorageOwner('another-user');setTypedLearning(true);resolve(true);await Promise.resolve();
  expect(loadCorrectionMemory().completions).toBeUndefined();
 }finally{off();setStorageOwner('guest');}
});
