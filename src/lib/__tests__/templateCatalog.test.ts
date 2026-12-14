import {describe,it,expect} from 'vitest';
import {createEditor} from 'lexical';
import {DOCUMENT_TEMPLATES,getTemplateContent} from '../../data/templates';
import {IMPORT_NODES} from '../importDocument';
import {validateDocumentContent} from '../validateDocument';
import {lexicalToDocxBlob} from '../exportDocx';
describe('every selectable template',()=>{
 for(const template of DOCUMENT_TEMPLATES)for(const mode of ['placeholders','sample'] as const){
  it(`opens and exports ${template.id} (${mode})`,async()=>{
   const content=getTemplateContent(template.id,mode)!;validateDocumentContent(content);
   const errors:Error[]=[];const editor=createEditor({namespace:'catalog-test',nodes:IMPORT_NODES,onError:e=>errors.push(e)});
   const state=editor.parseEditorState(content);editor.setEditorState(state);
   expect(errors).toEqual([]);expect(state.toJSON().root.children.length).toBeGreaterThan(0);
   const exported=await lexicalToDocxBlob(state.toJSON(),template.name);expect(exported.size).toBeGreaterThan(0);
  });
 }
});
