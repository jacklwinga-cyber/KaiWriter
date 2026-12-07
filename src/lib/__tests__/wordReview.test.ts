import {expect,it} from 'vitest';
import {Document,Packer,Paragraph,TextRun,InsertedTextRun,DeletedTextRun,PageBreak} from 'docx';
import {convertToHtml} from 'mammoth';
import JSZip from 'jszip';
import {prepareWordReview,applyWordReview} from '../wordReview';
import {htmlToEditorState} from '../importDocument';
import {lexicalToDocxBlob} from '../exportDocx';
async function bytes(blob:Blob){return new Promise<ArrayBuffer>(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result as ArrayBuffer);r.readAsArrayBuffer(blob);});}
it('preserves inserted and deleted Word text, authors and dates through editable state and export',async()=>{
 const original=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph({children:[new TextRun('Hello '),new DeletedTextRun({id:1,author:'Reviewer',date:'2026-10-16T10:00:00Z',text:'old terms'}),new InsertedTextRun({id:2,author:'Reviewer',date:'2026-10-16T10:00:00Z',text:'new terms'})]})]}]}));
 const xml=await (await JSZip.loadAsync(original)).file('word/document.xml')!.async('string');
 const review=await prepareWordReview(original.buffer.slice(original.byteOffset,original.byteOffset+original.byteLength) as ArrayBuffer,xml);
 expect(review.revisions).toHaveLength(2);
 const converted=await convertToHtml({buffer:Buffer.from(review.data)},{styleMap:review.styleMap});
 const state=JSON.parse(htmlToEditorState(applyWordReview(converted.value,review.revisions)));
 expect(JSON.stringify(state)).toContain('old terms');expect(JSON.stringify(state)).toContain('new terms');expect(JSON.stringify(state)).toContain('wordRevision');
 const result=await lexicalToDocxBlob(state,'Reviewed letter');const output=await (await JSZip.loadAsync(await bytes(result))).file('word/document.xml')!.async('string');
 expect(output).toContain('<w:del ');expect(output).toContain('<w:ins ');expect(output).toContain('w:author="Reviewer"');expect(output).toContain('old terms');
});
it('preserves explicit page breaks between text when opening and exporting',async()=>{
 const buffer=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph({children:[new TextRun('First page'),new PageBreak(),new TextRun('Second page')]})]}]}));
 const html=await convertToHtml({buffer},{styleMap:["br[type='page'] => br.kw-word-pagebreak"]});
 const state=JSON.parse(htmlToEditorState(html.value));
 expect(state.root.children.map((n:{type:string})=>n.type)).toEqual(['paragraph','pagebreak','paragraph']);
 const result=await lexicalToDocxBlob(state,'Page test');const xml=await (await JSZip.loadAsync(await bytes(result))).file('word/document.xml')!.async('string');expect(xml).toContain('w:type="page"');
});

it('converts paragraph page-break-before without treating disabled breaks as active',async()=>{
 const buffer=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('Cover'),new Paragraph({text:'Report starts',pageBreakBefore:true})]}]}));
 const xml=await (await JSZip.loadAsync(buffer)).file('word/document.xml')!.async('string');
 const prepared=await prepareWordReview(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength) as ArrayBuffer,xml);
 const revised=await (await JSZip.loadAsync(prepared.data)).file('word/document.xml')!.async('string');expect(revised).toContain('<w:br w:type="page"/>');
});
