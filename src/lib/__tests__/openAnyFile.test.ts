import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {File as NodeFile} from 'node:buffer';
import JSZip from 'jszip';
import {parseOutlookMessage,isOutlookMessage} from '../outlookMessage';
import {parseEmailFile} from '../emailFile';
import {rtfEncapsulatedHtml,isEncapsulatedHtml} from '../rtfEncapsulatedHtml';
import {presentationToHtml,emailToHtml} from '../extraFormats';
import {importDocumentFile} from '../importDocument';
import {conversionFormats,canConvert} from '../documentConversion';
const fixture=(name:string)=>{const b=readFileSync(`src/lib/__tests__/fixtures/msg/${name}`);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer;};
const asFile=(parts:unknown[],name:string)=>new NodeFile(parts as never,name) as unknown as File;
const text=(state:string)=>JSON.stringify(JSON.parse(state));

it('reads Outlook MSG messages with mixed-language bodies',()=>{
  const data=fixture('hello-cjk.msg');expect(isOutlookMessage(data)).toBe(true);
  const mail=parseOutlookMessage(data);
  expect(mail.html??mail.text).toMatch(/你好[\s\S]*こんにちは[\s\S]*안녕하세요/);
});
it('decodes non-Unicode Japanese Outlook messages using their code page',()=>{
  expect(parseOutlookMessage(fixture('non-unicode-cp932.msg')).subject).toBe('日本語 Non Unicode タイトル');
});
it('extracts Outlook attachments and routes MSG through the e-mail reader',async()=>{
  const mail=await parseEmailFile(fixture('attachment-files.msg'));
  expect(mail.attachments.length).toBeGreaterThan(0);
  for(const a of mail.attachments){expect(a.filename).toBeTruthy();expect((a.content as ArrayBuffer).byteLength).toBeGreaterThan(0);}
});
it('rejects files that are neither EML nor MSG',async()=>{await expect(parseEmailFile(new TextEncoder().encode('just words').buffer)).rejects.toThrow('Outlook MSG');});

it('recovers HTML from RTF-encapsulated Outlook bodies and decodes font charsets',()=>{
  const rtf=String.raw`{\rtf1\ansi\ansicpg1252\fromhtml1 {\fonttbl{\f0\fswiss Arial;}{\f1\fcharset128 MS Gothic;}}{\*\htmltag19 <p>}\htmlrtf {\htmlrtf0 Caf\'e9 \f1\'93\'fa\f0\par}{\*\htmltag244 </p>}}`;
  expect(isEncapsulatedHtml(rtf)).toBe(true);
  const html=rtfEncapsulatedHtml(rtf);
  expect(html).toContain('<p>');expect(html).toContain('Café');expect(html).toContain('日');expect(html).toContain('</p>');
});

it('opens PowerPoint slides as headed sections in slide order',async()=>{
  const zip=new JSZip();
  const slide=(title:string,body:string)=>`<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${title}</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:txBody><a:p><a:r><a:t>${body}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
  zip.file('[Content_Types].xml','<Types/>');zip.file('ppt/slides/slide10.xml',slide('Last','Ten'));zip.file('ppt/slides/slide2.xml',slide('Second','Two'));zip.file('ppt/slides/slide1.xml',slide('First','One'));
  const html=await presentationToHtml(asFile([await zip.generateAsync({type:'arraybuffer'})],'deck.pptx'));
  expect(html.indexOf('Slide 1: First')).toBeLessThan(html.indexOf('Slide 2: Second'));
  expect(html.indexOf('Slide 2: Second')).toBeLessThan(html.indexOf('Slide 3: Last'));
  expect(html).toContain('<p>Two</p>');
  const state=await importDocumentFile(asFile([await zip.generateAsync({type:'arraybuffer'})],'deck.pptx'));
  expect(text(state.content)).toContain('Slide 1: First');
});
it('opens ODP slides without speaker notes',async()=>{
  const zip=new JSZip();zip.file('mimetype','application/vnd.oasis.opendocument.presentation');
  zip.file('content.xml','<office:document-content xmlns:office="o" xmlns:draw="d" xmlns:text="t" xmlns:presentation="p"><office:body><office:presentation><draw:page draw:name="One"><draw:frame><draw:text-box><text:p>Visible point</text:p></draw:text-box></draw:frame><presentation:notes><draw:frame><draw:text-box><text:p>Secret note</text:p></draw:text-box></draw:frame></presentation:notes></draw:page></office:presentation></office:body></office:document-content>');
  const html=await presentationToHtml(asFile([await zip.generateAsync({type:'arraybuffer'})],'deck.odp'));
  expect(html).toContain('Visible point');expect(html).not.toContain('Secret note');
});
it('turns an e-mail into a document with headers and attachment names',async()=>{
  const eml='From: Ann <ann@example.invalid>\r\nTo: bob@example.invalid\r\nSubject: Quarterly <report>\r\nDate: Tue, 01 Dec 2026 10:00:00 +0000\r\nContent-Type: multipart/mixed; boundary="b"\r\n\r\n--b\r\nContent-Type: text/plain\r\n\r\nHello team\r\n--b\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename="figures.xlsx"\r\nContent-Transfer-Encoding: base64\r\n\r\nAAEC\r\n--b--\r\n';
  const html=await emailToHtml(asFile([eml],'mail.eml'));
  expect(html).toContain('Quarterly &lt;report&gt;');expect(html).toContain('ann@example.invalid');expect(html).toContain('Hello team');expect(html).toContain('figures.xlsx');expect(html).not.toContain('<report>');
});
it('opens JSON, code and Word template files as editable documents',async()=>{
  const json=await importDocumentFile(asFile(['{"name":"KaiWriter"}'],'data.json'));expect(text(json.content)).toContain('KaiWriter');
  const code=await importDocumentFile(asFile(['print("hi")\n'],'script.py'));expect(text(code.content)).toContain('print');
  const quote=await importDocumentFile(asFile([JSON.stringify({format:'kaihub-quote',version:1,createdAt:1,createdBy:'KaiInvoice',kind:'estimate',reference:'DEMO-1',date:'',validUntil:'',currency:'GBP',title:'Demo job',description:'',notes:'',company:{name:''},customer:{name:''},lines:[{description:'Labour',detail:'',category:'labour',quantity:1,unitPence:10000,amountPence:10000}],totals:{subtotalPence:10000,vatRate:0,vatPence:0,cisRate:null,cisPence:0,totalPence:10000,depositPence:null}})],'Estimate-DEMO-1.kaiquote.json'));
  expect(quote.name).toBe('Proposal – Demo job');expect(text(quote.content)).toContain('£100.00');
});
it('offers every conversion target, except PDF to PDF',()=>{
  expect(conversionFormats('notes.pptx')).toEqual(['pdf','docx','rtf','html','md','txt']);
  expect(conversionFormats('scan.pdf')).not.toContain('pdf');expect(conversionFormats('mail.msg')).toContain('pdf');
  expect(canConvert('mail.msg')).toBe(true);expect(canConvert('archive.zip')).toBe(false);
});
