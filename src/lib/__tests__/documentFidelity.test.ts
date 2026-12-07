import {it,expect} from 'vitest';
import JSZip from 'jszip';
import {convertToHtml} from 'mammoth';
import {lexicalToDocxBlob} from '../exportDocx';
import {htmlToEditorState} from '../importDocument';
import {lexicalToPlainText} from '../exportPlainText';
const read=(blob:Blob)=>new Promise<ArrayBuffer>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result as ArrayBuffer);reader.onerror=reject;reader.readAsArrayBuffer(blob);});
it('round-trips business text, formatting, headings, links and table content through a real Word file',async()=>{
 const text=(value:string,format=0)=>({type:'text',text:value,format});
 const paragraph=(value:string)=>({type:'paragraph',children:[text(value)]});
 const state={root:{children:[{type:'heading',tag:'h1',children:[text('Project proposal')]},{type:'paragraph',children:[text('Bold',1),text(' and '),text('italic',2),text(' — café £125.50')]},{type:'paragraph',children:[{type:'link',url:'https://example.com',children:[text('Project details')]}]},{type:'table',children:[{type:'tablerow',children:[{type:'tablecell',children:[paragraph('Item')]},{type:'tablecell',children:[paragraph('Amount')]}]},{type:'tablerow',children:[{type:'tablecell',children:[paragraph('Design')]},{type:'tablecell',children:[paragraph('£125.50')]}]}]},paragraph('Signature date: 22 October 2026')]}};
 const snapshot=JSON.stringify(state);const bytes=await read(await lexicalToDocxBlob(state,'Fidelity fixture'));const zip=await JSZip.loadAsync(bytes);expect(zip.file('[Content_Types].xml')).toBeTruthy();const xml=await zip.file('word/document.xml')!.async('string');expect(xml).toContain('<w:tbl>');
 const converted=await convertToHtml({buffer:Buffer.from(bytes)});const dom=new DOMParser().parseFromString(converted.value,'text/html');expect(dom.querySelector('strong')?.textContent).toBe('Bold');expect(dom.querySelector('em')?.textContent).toBe('italic');expect(dom.querySelector('a')?.getAttribute('href')).toBe('https://example.com');expect(dom.querySelectorAll('td, th')).toHaveLength(4);
 const restored=JSON.parse(htmlToEditorState(converted.value));const plain=lexicalToPlainText(restored);for(const value of ['Project proposal','café £125.50','Project details','Design','22 October 2026'])expect(plain).toContain(value);expect(JSON.stringify(state)).toBe(snapshot);
});
