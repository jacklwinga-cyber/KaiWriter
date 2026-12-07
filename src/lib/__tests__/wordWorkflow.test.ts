import {describe,it,expect} from 'vitest';
import JSZip from 'jszip';
import {lexicalToDocxBlob} from '../exportDocx';
import {htmlToEditorState,sanitizeDocumentHtml} from '../importDocument';
import {lexicalToPlainText} from '../exportPlainText';
import {applyMergeFields} from '../mergeFields';
import {createEditor,$getRoot,$createParagraphNode,$createTextNode} from 'lexical';
import {applyPlainTextEditInEditor,getPlainTextFromEditor} from '../plainTextMap';
function readBlob(blob:Blob):Promise<ArrayBuffer>{return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result as ArrayBuffer);r.onerror=reject;r.readAsArrayBuffer(blob);});}
describe('Word replacement workflows',()=>{
 it('exports linked text, formatting, images, tables and page layout into DOCX',async()=>{
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=';
 const root={type:'root',children:[{type:'paragraph',style:'margin-top: 12px',children:[{type:'text',text:'Bold',format:1,style:'font-size: 16px; color: #ff0000'},{type:'link',url:'https://example.com',children:[{type:'text',text:'Linked text'}]}]},{type:'image',src:png,width:100,height:50,altText:'Logo'},{type:'table',children:[{type:'tablerow',children:[{type:'tablecell',colSpan:2,children:[{type:'paragraph',children:[{type:'text',text:'Cell'}]}]}]}]}]};
 const blob=await lexicalToDocxBlob({root},'Report',undefined,{pageSize:'A4',orientation:'Landscape',margins:'Narrow'});
 const zip=await JSZip.loadAsync(await readBlob(blob));const xml=await zip.file('word/document.xml')!.async('string');
 expect(xml).toContain('Linked text');expect(xml).toContain('w:hyperlink');expect(xml).toContain('w:color w:val="ff0000"');expect(xml).toContain('w:sz w:val="24"');expect(xml).toContain('w:orient="landscape"');expect(xml).toContain('w:left="720"');expect(xml).toContain('w:gridSpan w:val="2"');expect(Object.keys(zip.files).some(n=>n.startsWith('word/media/'))).toBe(true);
 });
 it('fails clearly instead of silently replacing unsupported images',async()=>{await expect(lexicalToDocxBlob({root:{children:[{type:'image',src:'https://private.example/image'}]}})).rejects.toThrow('embedded');});
 it('imports headings, hyperlinks, lists and tables as editable text',()=>{const content=htmlToEditorState('<h1>Report</h1><p>Visit <a href="https://example.com">our site</a></p><ul><li>First</li></ul><table><tr><td>Value</td></tr></table>');expect(lexicalToPlainText(JSON.parse(content))).toContain('our site');expect(content).toContain('heading');expect(content).toContain('table');expect(content).toContain('link');});
 it('removes executable HTML, remote image tracking and unsafe links',()=>{const clean=sanitizeDocumentHtml('<script>alert(1)</script><p onclick="evil()">Text</p><a href="javascript:evil()">Link</a><img src="https://tracker.test/a"><iframe src="https://evil.test"></iframe>');expect(clean).not.toMatch(/<script|onclick|javascript:|<iframe|src="https:/);expect(clean).toContain('External image omitted');});
 it('keeps quotation marks, newlines and currency symbols safe in merge fields',()=>{const content=JSON.stringify({root:{children:[{type:'paragraph',children:[{type:'text',text:'[Client Name] owes [Amount]'}]}]}});const filled=applyMergeFields(content,[{id:'client',label:'Client',tokens:['[Client Name]'],type:'text',priority:1},{id:'amount',label:'Amount',tokens:['[Amount]'],type:'currency',priority:2}],{client:'Acme "Studio"\nLondon',amount:'£1,200'});expect(lexicalToPlainText(JSON.parse(filled))).toContain('Acme "Studio"\nLondon owes £1,200');});
 it('corrects across differently formatted text nodes without losing trailing text',()=>{const editor=createEditor({namespace:'test',onError:e=>{throw e;}});editor.update(()=>{$getRoot().append($createParagraphNode().append($createTextNode('The '),$createTextNode('wr').toggleFormat('bold'),$createTextNode('ong word.')));},{discrete:true});expect(applyPlainTextEditInEditor(editor,4,5,'right')).toBe(true);expect(getPlainTextFromEditor(editor)).toBe('The right word.\n');});
});
