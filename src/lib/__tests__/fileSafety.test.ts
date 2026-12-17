import {it,expect} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';
import JSZip from 'jszip';
import {inspectBytes,inspectName,detectFileType,safetySummary} from '../fileSafety';

const FIX='src/lib/__tests__/fixtures';
const enc=(s:string)=>new TextEncoder().encode(s);
const realFiles=readdirSync(FIX,{recursive:true}).map(String).filter(n=>/\.(docx|doc|msg|md|txt|json)$/i.test(n));
const docx=()=>new Uint8Array(readFileSync(`${FIX}/docx/01-styles.docx`));
const kinds=(r:{findings:{kind:string}[]})=>r.findings.map(f=>f.kind);

it('passes every genuine document in the test fixtures without blocking it',async()=>{
  expect(realFiles.length).toBeGreaterThan(100);
  for(const name of realFiles){
    const report=await inspectBytes(name.split('/').pop()!,new Uint8Array(readFileSync(`${FIX}/${name}`)));
    expect(report.level,`${name}: ${report.findings.map(f=>f.message).join(' ')}`).not.toBe('blocked');
  }
  expect((await inspectBytes('01-styles.docx',docx())).level).toBe('safe');
});
it('blocks programs, even when renamed or disguised',async()=>{
  const program=new Uint8Array([0x4d,0x5a,0x90,0,3,0,0,0,...new Array(200).fill(0)]);
  const renamed=await inspectBytes('report.docx',program);
  expect(renamed.level).toBe('blocked');expect(renamed.detected).toBe('Windows program');
  expect(safetySummary(renamed)).toContain("didn't open report.docx");
  expect((await inspectBytes('invoice.pdf.exe',enc('anything'))).findings[0].message).toContain('disguised as a .pdf');
  expect(inspectName('photo\u202egpj.exe')[0].level).toBe('blocked');
  expect(inspectName('letter.docx                    .scr').some(f=>f.level==='blocked')).toBe(true);
  expect((await inspectBytes('notes.txt',new Uint8Array([0x7f,0x45,0x4c,0x46,2,1,1]))).level).toBe('blocked');
  expect(inspectName('install.ps1')[0]).toMatchObject({level:'caution',kind:'active'});
});
it('detects empty, cut-off and wrongly labelled files',async()=>{
  expect(kinds(await inspectBytes('empty.docx',new Uint8Array()))).toEqual(['corrupt']);
  const full=docx();const cut=await inspectBytes('cut.docx',full.subarray(0,Math.floor(full.length/2)));
  expect(cut.level).toBe('blocked');expect(cut.findings[0].message).toMatch(/damaged or incomplete/);
  const notWord=await inspectBytes('report.docx',enc('just some words, not a Word file'));
  expect(notWord).toMatchObject({level:'blocked'});expect(kinds(notWord)).toContain('corrupt');
  expect((await inspectBytes('scan.pdf',enc('%PDF-1.7\n1 0 obj << >> endobj\n'))).findings.map(f=>f.message).join()).toMatch(/cut off/);
  expect((await inspectBytes('notes.txt',new Uint8Array([0x48,0x69,0,0,1,2,3,0]))).findings[0].kind).toBe('corrupt');
  expect((await inspectBytes('photo.jpg',enc('<html>not a picture</html>'))).level).toBe('blocked');
  expect(detectFileType(new Uint8Array([0x89,0x50,0x4e,0x47]))).toBe('png');
});
it('finds a Word file whose required part is missing',async()=>{
  const zip=new JSZip();zip.file('[Content_Types].xml','<Types/>');zip.file('docProps/app.xml','<x/>');
  const report=await inspectBytes('broken.docx',await zip.generateAsync({type:'uint8array'}));
  expect(report.level).toBe('blocked');expect(report.findings[0].message).toContain('word/document.xml');
});
it('reports macros, embedded programs and remote templates in Word files',async()=>{
  const zip=await JSZip.loadAsync(docx());
  zip.file('word/vbaProject.bin','x');zip.file('word/embeddings/setup.exe','MZ');
  zip.file('word/_rels/settings.xml.rels','<Relationships><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/attachedTemplate" Target="http://203.0.113.9/t.dotm" TargetMode="External"/></Relationships>');
  const report=await inspectBytes('offer.docx',await zip.generateAsync({type:'uint8array'}));
  expect(report.level).toBe('caution');
  const text=report.findings.map(f=>f.message).join(' ');
  expect(text,text).toContain('macros');expect(text,text).toContain('setup.exe');expect(text).toContain('from the internet');
});
it('blocks zip bombs that would expand to hundreds of megabytes',async()=>{
  const zip=new JSZip();zip.file('word/document.xml','<w:document/>');zip.file('[Content_Types].xml','<Types/>');
  const bytes=await zip.generateAsync({type:'uint8array'});
  const view=new DataView(bytes.buffer);
  // Claim each entry unpacks to 400 MB in the archive's index.
  for(let i=0;i<bytes.length-4;i++)if(view.getUint32(i,true)===0x02014b50)view.setUint32(i+24,400*1024*1024,true);
  const report=await inspectBytes('bomb.docx',bytes);
  expect(report.level).toBe('blocked');expect(report.findings[0].message).toContain('zip bomb');
});
it('recognises password-protected Office files',async()=>{
  const ole=new Uint8Array(4096);ole.set([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]);
  const name=Array.from('EncryptionInfo').flatMap(c=>[c.charCodeAt(0),0]);ole.set(name,1200);
  const report=await inspectBytes('salary.docx',ole);
  expect(report.level).toBe('blocked');expect(kinds(report)).toEqual(['protected']);
});
it('reports PDF scripts and launch actions, RTF exploits and HTML scripts',async()=>{
  const pdf=await inspectBytes('form.pdf',enc('%PDF-1.4\n1 0 obj<</OpenAction<</S/JavaScript/JS(app.alert(1))>>/Launch<</F(cmd.exe)>>>>endobj\n%%EOF\n'));
  expect(pdf.level).toBe('caution');expect(kinds(pdf)).toEqual(expect.arrayContaining(['active','dangerous']));
  const rtf=await inspectBytes('cv.rtf',enc('{\\rtf1{\\object\\objautlink\\objupdate{\\*\\objdata 0105}}}'));
  expect(rtf.findings[0].kind).toBe('dangerous');
  expect((await inspectBytes('cut.rtf',enc('{\\rtf1{\\b Hello'))).findings[0].kind).toBe('corrupt');
  expect((await inspectBytes('page.html',enc('<p onclick="x()">Hi</p><script>alert(1)</script>'))).findings[0].kind).toBe('active');
  expect((await inspectBytes('notes.md',enc('Let us talk online = soon.'))).level).toBe('safe');
});
