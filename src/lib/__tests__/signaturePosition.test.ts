import {it,expect} from 'vitest';
import {createEditor,$getRoot,$createParagraphNode} from 'lexical';
import {$createImageNode,ImageNode} from '../../components/editor/nodes/ImageNode';
it('keeps moved signature coordinates through save and reopen',()=>{
 const editor=createEditor({nodes:[ImageNode],onError:e=>{throw e;}});
 editor.update(()=>{const image=$createImageNode({src:'data:image/png;base64,eA==',altText:'Signature',width:240,height:80});image.setPosition(123,47);$getRoot().append($createParagraphNode().append(image));},{discrete:true});
 const saved=JSON.stringify(editor.getEditorState().toJSON());const reopened=createEditor({nodes:[ImageNode]});reopened.setEditorState(reopened.parseEditorState(saved));
 const image=reopened.getEditorState().toJSON().root.children[0] as unknown as {children:{offsetX:number;offsetY:number;width:number}[]};expect(image.children[0]).toMatchObject({offsetX:123,offsetY:47,width:240});
});
it('centers an image at its own width rather than reserving a full-width empty row',()=>{
 const editor=createEditor({nodes:[ImageNode]});editor.update(()=>{
  const node=$createImageNode({src:'data:image/png;base64,eA==',altText:'Signature',width:180,height:33,alignment:'center'});
  const dom=node.createDOM({namespace:'test',theme:{}});
  expect(dom.style.width).toBe('fit-content');expect(dom.style.marginLeft).toBe('auto');expect(dom.style.marginRight).toBe('auto');expect(dom.style.verticalAlign).toBe('middle');
 },{discrete:true});
});
