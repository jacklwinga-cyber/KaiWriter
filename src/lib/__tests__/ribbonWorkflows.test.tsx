import {revisionState} from '../revisionState';
import {WordChanges} from '../../components/editor/ribbon/WordChanges';
import {$setState} from 'lexical';
import {getParagraphStyle,setParagraphFormat} from '../paragraphStyleState';
import {afterEach,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup,act} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {createEditor,$getRoot,$createParagraphNode,$createTextNode} from 'lexical';
import JSZip from 'jszip';
import {localGrammarIssues} from '../writingAssist';
import {convertWordFile} from '../convertWordFile';
import {importDocumentFile} from '../importDocument';
import {lexicalToDocxBlob} from '../exportDocx';
import {normalizePageLayout} from '../pageLayout';
import {useOpenDocument} from '../useOpenDocument';
import {ReviewRibbon} from '../../components/editor/ribbon/ReviewRibbon';
import {InsertRibbon} from '../../components/editor/ribbon/InsertRibbon';
import {LayoutRibbon} from '../../components/editor/ribbon/LayoutRibbon';
let editor=createEditor({namespace:'ribbon-tests',onError:e=>{throw e;}});
vi.mock('@lexical/react/LexicalComposerContext',()=>({useLexicalComposerContext:()=>[editor]}));
vi.mock('@tauri-apps/api/core',()=>({isTauri:()=>false}));
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();});
it('routes each Review control to its real operation',()=>{
 const proof=vi.fn(),writing=vi.fn(),assist=vi.fn(),comments=vi.fn(),check=vi.fn();render(<ReviewRibbon onProofread={proof} onWritingSuggestions={writing} onKaiAssist={assist} onComments={comments} onCheckDocument={check}/>);
 for(const name of ['Kai Assist','Spelling & Grammar','Writing Suggestions','Dictionary & alternatives','Show Comments','Check document'])fireEvent.click(screen.getByRole('button',{name}));
 expect(proof).toHaveBeenCalledTimes(2);for(const fn of [writing,assist,comments,check])expect(fn).toHaveBeenCalledTimes(1);
});
it('finds offline errors with exact text offsets and suggested replacements',()=>{
 const text='Teh report report was recieved yesterday!!';const issues=localGrammarIssues(text);expect(issues).toHaveLength(4);for(const issue of issues)expect(text.slice(issue.offset,issue.offset+issue.length)).toBe(issue.original);expect(issues.map(i=>i.suggestions[0])).toEqual(expect.arrayContaining(['The','received','report','!']));
});
it('terminates a stalled Word conversion and cleans up its worker',async()=>{
 vi.useFakeTimers();const terminate=vi.fn();class WorkerMock{terminate=terminate;postMessage=vi.fn();}vi.stubGlobal('Worker',WorkerMock);
 const pending=convertWordFile(new ArrayBuffer(8));const assertion=expect(pending).rejects.toThrow('too long');await vi.advanceTimersByTimeAsync(30001);await assertion;expect(terminate).toHaveBeenCalledTimes(1);expect(vi.getTimerCount()).toBe(0);
});
it('cancels conversion without leaving a background worker',async()=>{
 const terminate=vi.fn();class WorkerMock{terminate=terminate;postMessage=vi.fn();}vi.stubGlobal('Worker',WorkerMock);const controller=new AbortController();const pending=convertWordFile(new ArrayBuffer(8),controller.signal);controller.abort();await expect(pending).rejects.toThrow('cancelled');expect(terminate).toHaveBeenCalledTimes(1);
});
it('rejects a PDF renamed to DOCX with an actionable message',async()=>{
 const data=new TextEncoder().encode('%PDF-1.7 actual PDF');await expect(importDocumentFile({name:'report.pdf.docx',size:data.length,arrayBuffer:async()=>data.buffer} as File)).rejects.toThrow('Renaming a PDF');
});
it('opens the browser picker directly without displaying a second import dialog',()=>{
 const click=vi.spyOn(HTMLInputElement.prototype,'click').mockImplementation(()=>{});function Open(){const {open,notice}=useOpenDocument();return <><button onClick={open}>Open file</button>{notice}</>;}
 render(<MemoryRouter><Open/></MemoryRouter>);fireEvent.click(screen.getByRole('button',{name:'Open file'}));expect(click).toHaveBeenCalledTimes(1);expect(document.querySelector('input[type="file"]')).toBeTruthy();expect(screen.queryByRole('dialog')).toBeNull();cleanup();expect(document.querySelector('input[type="file"]')).toBeNull();
});
it('exports columns, header, footer and real Word page number fields',async()=>{
 const state={root:{children:[{type:'paragraph',children:[{type:'text',text:'Report'}]}]}};const blob=await lexicalToDocxBlob(state,'Report',undefined,{pageSize:'A4',orientation:'Landscape',margins:'Narrow',columns:2,headerText:'Client report',footerText:'Confidential',showPageNumbers:true});
 const data=await new Promise<ArrayBuffer>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result as ArrayBuffer);reader.onerror=reject;reader.readAsArrayBuffer(blob);});
 const zip=await JSZip.loadAsync(data);expect(await zip.file('word/document.xml')!.async('string')).toContain('w:num="2"');const all=(await Promise.all(Object.keys(zip.files).filter(n=>/word\/(header|footer)\d+\.xml/.test(n)).map(n=>zip.file(n)!.async('string')))).join('');expect(all).toContain('Client report');expect(all).toContain('Confidential');expect(all).toContain('PAGE');
});
it('keeps persisted layout options bounded and typed',()=>{expect(normalizePageLayout({columns:999,headerText:1,footerText:'Safe',showPageNumbers:'yes'})).toMatchObject({columns:1,footerText:'Safe'});expect(normalizePageLayout({showPageNumbers:'yes'}).showPageNumbers).toBeUndefined();});
it('applies paragraph indentation at the editor cursor and inserts symbols as text',async()=>{
 editor=createEditor({namespace:'layout-test',onError:e=>{throw e;}});editor.update(()=>{const paragraph=$createParagraphNode().append($createTextNode('Client report'));$getRoot().append(paragraph);paragraph.selectEnd();},{discrete:true});
 render(<LayoutRibbon pageSize="A4" setPageSize={()=>{}} orientation="Portrait" setOrientation={()=>{}} margins="Normal" setMargins={()=>{}}/>);fireEvent.change(screen.getByLabelText('Left indent'),{target:{value:'2.54'}});expect(editor.getEditorState().toJSON().root.children[0]).toMatchObject({$:{paragraphStyle:'margin-left: 96px'}});cleanup();
 render(<InsertRibbon/>);fireEvent.click(screen.getByRole('button',{name:'Symbol'}));fireEvent.click(screen.getByRole('button',{name:'Pound £'}));await act(async()=>{});expect(editor.getEditorState().read(()=>$getRoot().getTextContent())).toContain('£');
});

it('retains paragraph formatting through JSON reload and DOCX export',async()=>{
 const first=createEditor({namespace:'persist-format',onError:e=>{throw e;}});first.update(()=>{const p=$createParagraphNode().append($createTextNode('Business letter'));$getRoot().append(p);setParagraphFormat(p,{indentLeft:24,spaceAfter:12});},{discrete:true});
 const json=first.getEditorState().toJSON();const second=createEditor({namespace:'reload-format',onError:e=>{throw e;}});second.setEditorState(second.parseEditorState(JSON.stringify(json)));expect(second.read(()=>getParagraphStyle($getRoot().getFirstChild() as import('lexical').ElementNode))).toContain('margin-left: 24px');
 const blob=await lexicalToDocxBlob(json);const data=await new Promise<ArrayBuffer>(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result as ArrayBuffer);reader.readAsArrayBuffer(blob);});const zip=await JSZip.loadAsync(data);const xml=await zip.file('word/document.xml')!.async('string');expect(xml).toContain('w:left="360"');expect(xml).toContain('w:after="180"');
});

it('accepts and rejects text revisions without removing ordinary text',async()=>{
 editor=createEditor({namespace:'review-decisions',onError:e=>{throw e;}});
 editor.update(()=>{const old=$createTextNode('Old');$setState(old,revisionState,{kind:'delete' as const,id:'1',author:'Owner',date:'2026-10-16'});const fresh=$createTextNode('New');$setState(fresh,revisionState,{kind:'insert' as const,id:'2',author:'Owner',date:'2026-10-16'});$getRoot().append($createParagraphNode().append($createTextNode('Unchanged '),old,fresh));},{discrete:true});
 render(<WordChanges/>);fireEvent.click(screen.getByRole('button',{name:/Word changes/}));await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Accept all'}));});
 expect(editor.getEditorState().read(()=>$getRoot().getTextContent())).toBe('Unchanged New');expect(JSON.stringify(editor.getEditorState().toJSON())).not.toContain('wordRevision');
});
