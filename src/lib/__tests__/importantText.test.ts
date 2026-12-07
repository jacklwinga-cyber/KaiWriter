import {it,expect,afterEach} from 'vitest';
import {createEditor,$getRoot,$createParagraphNode,$createTextNode,$isTextNode} from 'lexical';
import {selectPlainTextRangeInEditor} from '../plainTextMap';
import {applyImportantText} from '../importantText';
import {saveAdvancedPreferences,DEFAULT_ADVANCED} from '../advancedWriting';
import {lexicalToDocxBlob} from '../exportDocx';
import JSZip from 'jszip';
afterEach(()=>localStorage.clear());
const read=(blob:Blob)=>new Promise<ArrayBuffer>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result as ArrayBuffer);r.onerror=reject;r.readAsArrayBuffer(blob);});
it('formats only selected fields and carries colour, bold and underline into Word',async()=>{
 const editor=createEditor({onError:e=>{throw e;}});editor.update(()=>{$getRoot().append($createParagraphNode().append($createTextNode('Name: Jackson Date: Friday')));},{discrete:true});
 saveAdvancedPreferences({...DEFAULT_ADVANCED,importance:{color:'#b42318',bold:true,underline:true}});selectPlainTextRangeInEditor(editor,6,7);expect(applyImportantText(editor)).toBe(true);
 editor.read(()=>{const nodes=$getRoot().getAllTextNodes();const selected=nodes.find(n=>n.getTextContent()==='Jackson');expect(selected?.hasFormat('bold')).toBe(true);expect(selected?.hasFormat('underline')).toBe(true);expect(selected?.getStyle()).toContain('#b42318');expect(nodes.filter(n=>n!==selected).every(n=>!n.hasFormat('bold')&&!n.hasFormat('underline'))).toBe(true);});
 const zip=await JSZip.loadAsync(await read(await lexicalToDocxBlob(editor.getEditorState().toJSON())));const xml=await zip.file('word/document.xml')!.async('string');expect(xml).toContain('w:color w:val="b42318"');expect(xml).toContain('<w:b/>');expect(xml).toContain('<w:u');expect(xml).toContain('Jackson');
});
it('does not restyle a document when nothing is selected',()=>{const editor=createEditor({onError:e=>{throw e;}});editor.update(()=>{$getRoot().append($createParagraphNode().append($createTextNode('Original')));},{discrete:true});expect(applyImportantText(editor)).toBe(false);editor.read(()=>{expect($isTextNode($getRoot().getAllTextNodes()[0])).toBe(true);});});
