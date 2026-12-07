import 'fake-indexeddb/auto';
import {beforeEach,it,expect,vi,afterEach} from 'vitest';
import JSZip from 'jszip';
import {createEditor,$getRoot,$createParagraphNode,$createTextNode} from 'lexical';
import {importDocumentFile,sanitizeDocumentHtml,IMPORT_NODES,readDocumentText} from '../importDocument';
import {openDocumentArchive,parseDocumentXml} from '../safeArchive';
import {validateDocumentContent} from '../validateDocument';
import {restoreWorkspaceBackup} from '../workspaceBackup';
import {setStorageOwner,openDb} from '../idb';
import {listDocuments} from '../documentStore';
import {createHtmlDocument} from '../exportDocument';
import {lexicalToPreviewHtml} from '../lexicalPreviewHtml';
const content=JSON.stringify({root:{type:'root',children:[{type:'paragraph',children:[{type:'text',text:'Retained report'}]}]}});
const backup=(extra:Record<string,unknown>={})=>({format:'kaiwriter-backup',version:1,documents:[{id:'old',name:'Report',content,lastModified:1}],...extra});
const jsonFile=(data:unknown)=>({size:100,text:async()=>JSON.stringify(data)}) as File;
const archiveFile=(data:ArrayBuffer,name:string)=>({size:data.byteLength,name,arrayBuffer:async()=>data}) as File;
beforeEach(()=>{localStorage.clear();setStorageOwner(`cloud:test-${crypto.randomUUID()}`);});
afterEach(()=>{vi.restoreAllMocks();setStorageOwner('guest');});
it('rejects executable JSON links, CSS URLs and heading tag injection',()=>{
 for(const node of [{type:'link',url:'javascript:alert(1)',children:[]},{type:'text',text:'x',style:'background:url(https://tracker)'},{type:'heading',tag:'img src=x onerror=alert(1)',children:[]}])expect(()=>validateDocumentContent(JSON.stringify({root:{type:'root',children:[node]}}))).toThrow();
 expect(lexicalToPreviewHtml({root:{children:[{type:'heading',tag:'img src=x onerror=alert(1)',children:[]}]}})).not.toContain('<img');
});
it('removes resource-loading HTML and CSS from imported documents',()=>{
 const html=sanitizeDocumentHtml('<link rel="stylesheet" href="https://tracker"><video src="https://tracker"></video><p style="background:url(https://tracker)">Safe</p>');expect(html).not.toMatch(/tracker|<video|<link/);expect(html).toContain('Safe');
});
it('rejects broken archives and XML entity declarations before conversion',async()=>{
 await expect(openDocumentArchive(new ArrayBuffer(2))).rejects.toThrow('valid');expect(()=>parseDocumentXml('<!DOCTYPE x [<!ENTITY y "test">]><x>&y;</x>')).toThrow('declarations');expect(()=>parseDocumentXml('<broken>')).toThrow('damaged');
});
it('checks actual expanded archive bytes',async()=>{
 const zip=new JSZip();zip.file('oversized',new Uint8Array(21*1024*1024));const data=await zip.generateAsync({type:'arraybuffer',compression:'DEFLATE'});await expect(openDocumentArchive(data)).rejects.toThrow('safe import limit');
});
it('opens OpenDocument headings, emphasis, lists and table cells as editable content',async()=>{
 const zip=new JSZip();zip.file('mimetype','application/vnd.oasis.opendocument.text');zip.file('content.xml','<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"><office:body><office:text><text:h text:outline-level="1">Quarterly report</text:h><text:list><text:list-item><text:p>First item</text:p></text:list-item></text:list><table:table><table:table-row><table:table-cell><text:p>Revenue</text:p></table:table-cell></table:table-row></table:table></office:text></office:body></office:document-content>');
 const result=await importDocumentFile(archiveFile(await zip.generateAsync({type:'arraybuffer'}),'report.odt'));expect(result.content).toContain('Quarterly report');expect(result.content).toContain('heading');expect(result.content).toContain('tablecell');expect(result.content).toContain('listitem');expect(result.warnings.join(' ')).toContain('Review');
});
it('rejects duplicate backup IDs and unsafe hidden versions before any writes',async()=>{
 const b=backup();await expect(restoreWorkspaceBackup(jsonFile({...b,documents:[...b.documents,...b.documents]}))).rejects.toThrow('duplicate');
 await expect(restoreWorkspaceBackup(jsonFile(backup({stores:{versions:[{id:'v',documentId:'old',name:'Bad history',createdAt:1,content:JSON.stringify({root:{type:'root',children:[{type:'script'}]}})}]}})))).rejects.toThrow();expect(await listDocuments()).toHaveLength(0);
});
it('restores folders and history with new references without overwriting originals',async()=>{
 const result=await restoreWorkspaceBackup(jsonFile(backup({documents:[{id:'old',name:'Report',content,lastModified:1,folderId:'f'}],stores:{folders:[{id:'f',name:'Clients',createdAt:1,lastModified:1}],versions:[{id:'v',documentId:'old',name:'Earlier',createdAt:1,content,source:'manual'}]}})));
 expect(result).toBe(1);const docs=await listDocuments();expect(docs[0].id).not.toBe('old');expect(docs[0].folderId).toBeTruthy();const db=await openDb();const versions=await new Promise<Array<{documentId:string}>>(resolve=>{const req=db.transaction('versions').objectStore('versions').getAll();req.onsuccess=()=>resolve(req.result);});expect(versions[0].documentId).toBe(docs[0].id);
});
it('rolls back all documents and workspace metadata after a failed restore write',async()=>{
 const original=IDBObjectStore.prototype.put;let writes=0;vi.spyOn(IDBObjectStore.prototype,'put').mockImplementation(function(this:IDBObjectStore,...args:Parameters<typeof original>){if(this.name==='documents'&&++writes===2)throw new Error('Device full');return original.apply(this,args);});
 const b=backup();await expect(restoreWorkspaceBackup(jsonFile({...b,documents:[...b.documents,{...b.documents[0],id:'second'}],calendar:[{id:'event',title:'Meeting',start:'2026-10-15T10:00',end:'2026-10-15T11:00',allDay:false,notes:'',location:''}]}))).rejects.toThrow('Device full');expect(await listDocuments()).toHaveLength(0);expect(localStorage.length).toBe(0);
});
it('exports portable HTML with escaped titles and no executable markup',()=>{
 const editor=createEditor({namespace:'export-test',nodes:IMPORT_NODES,onError:e=>{throw e;}});editor.update(()=>{$getRoot().append($createParagraphNode().append($createTextNode('Business report').toggleFormat('bold')));},{discrete:true});const html=createHtmlDocument(editor,'<script>alert(1)</script>');expect(html).toContain('&lt;script&gt;');expect(html).not.toContain('<script>');expect(html).toContain('Business report');expect(html).toMatch(/font-weight: 700|<b>|<strong>/);
});

it('decodes UTF-16 files without corrupting text and rejects invalid UTF-8',async()=>{
 const bytes=new Uint8Array([255,254,82,0,101,0,112,0,111,0,114,0,116,0]);
 expect(await readDocumentText(archiveFile(bytes.buffer,'report.txt'))).toBe('Report');
 await expect(readDocumentText(archiveFile(new Uint8Array([255,255,128]).buffer,'bad.txt'))).rejects.toThrow('encoding');
});
