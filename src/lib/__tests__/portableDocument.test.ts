import {describe,it,expect} from 'vitest';
import {importDocumentFile} from '../importDocument';
const content=JSON.stringify({root:{type:'root',children:[{type:'paragraph',children:[{type:'text',text:'Client letter'}]}]}});
const portable={format:'kaiwriter-document',version:1,name:'Letter',content,pageLayout:{pageSize:'A4',orientation:'Landscape',margins:'Narrow'},branding:{companyName:'Studio'}};
const file=(value:unknown)=>({name:'Letter.kaiwriter',size:1024,text:async()=>JSON.stringify(value)}) as File;
describe('portable KaiWriter files',()=>{
 it('round trips content, branding and layout',async()=>{const imported=await importDocumentFile(file(portable));expect(imported.content).toBe(content);expect(imported.pageLayout).toEqual(portable.pageLayout);expect(imported.branding).toEqual(portable.branding);});
 it('rejects invalid editor nodes and remote images',async()=>{await expect(importDocumentFile(file({...portable,content:JSON.stringify({root:{type:'root',children:[{type:'script'}]}})}))).rejects.toThrow();await expect(importDocumentFile(file({...portable,branding:{logoDataUrl:'https://tracker.test/logo.png'}}))).rejects.toThrow('embedded');});
 it('does not accept arbitrary JSON or unsupported versions',async()=>{await expect(importDocumentFile(file({...portable,version:2}))).rejects.toThrow('valid KaiWriter');});
});
