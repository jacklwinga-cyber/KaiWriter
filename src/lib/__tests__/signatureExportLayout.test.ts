import {convertToHtml} from 'mammoth';
import {restoreWordImageLayout} from '../wordImageLayout';
import {htmlToEditorState} from '../importDocument';
import {it,expect} from 'vitest';
import JSZip from 'jszip';
import {lexicalToDocxBlob} from '../exportDocx';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=';
const read=(blob:Blob)=>new Promise<ArrayBuffer>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result as ArrayBuffer);reader.onerror=reject;reader.readAsArrayBuffer(blob);});
it('preserves the inline signature box and anchors a moved signature to its text location',async()=>{
 const state={root:{children:[{type:'paragraph',children:[{type:'text',text:'Signature: '},{type:'image',src:png,width:240,height:80,offsetX:120,offsetY:30,altText:'Signature'},{type:'text',text:' Date: 22 October'}]}]}};
 const snapshot=JSON.stringify(state);const zip=await JSZip.loadAsync(await read(await lexicalToDocxBlob(state,'Signed')));const xml=await zip.file('word/document.xml')!.async('string');
 expect(xml).toContain('relativeFrom="character"');expect(xml).toContain('relativeFrom="line"');expect(xml).toContain('<wp:posOffset>1143000</wp:posOffset>');expect(xml).toContain('<wp:posOffset>285750</wp:posOffset>');
 expect(xml).toContain('Layout spacer');expect(xml).toContain('<wp:inline');expect(xml).toContain('cx="2286000" cy="762000"');
 expect(xml.indexOf('Layout spacer')).toBeLessThan(xml.indexOf('Date: 22 October'));expect(JSON.stringify(state)).toBe(snapshot);
});

it('restores saved signature display size instead of reopening at bitmap resolution',async()=>{
 const state={root:{children:[{type:'paragraph',children:[{type:'image',src:png,width:120,height:32,offsetX:20,offsetY:0,altText:'Signature'}]}]}};
 const bytes=await read(await lexicalToDocxBlob(state,'Signed'));
 const zip=await JSZip.loadAsync(bytes);
 const xml=await zip.file('word/document.xml')!.async('string');
 const converted=await convertToHtml({buffer:Buffer.from(bytes)});
 const html=restoreWordImageLayout(converted.value,xml);
 const dom=new DOMParser().parseFromString(html,'text/html');
 expect(dom.images).toHaveLength(1);expect(dom.images[0].width).toBe(120);expect(dom.images[0].height).toBe(32);
 const imported=JSON.parse(htmlToEditorState(html));
 expect(imported.root.children[0].children[0]).toMatchObject({type:'image',width:120,height:32,altText:'Signature'});
});
