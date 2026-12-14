import {useEffect,useState} from 'react';
import {it,expect,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup,act} from '@testing-library/react';
import {LexicalComposer} from '@lexical/react/LexicalComposer';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {$getRoot,$createParagraphNode,$createTextNode,type LexicalEditor} from 'lexical';
import {DocumentToolsRibbon} from '../../components/editor/ribbon/DocumentToolsRibbon';
import {DEFAULT_PAGE_LAYOUT} from '../pageLayout';
import {ReferencesRibbon} from '../../components/editor/ribbon/ReferencesRibbon';
import {ReferencesPlugin} from '../../components/editor/references/ReferencesPlugin';
import {BookmarkNode,CaptionNumberNode,CrossRefNode,NoteNode,TocNode} from '../../components/editor/references/ReferenceNodes';
let editor:LexicalEditor;
function Tools(){const [current]=useLexicalComposerContext();useEffect(()=>{editor=current;},[current]);const [layout,setLayout]=useState(DEFAULT_PAGE_LAYOUT);return <DocumentToolsRibbon tab="References" layout={layout} onChange={setLayout}/>;}
afterEach(cleanup);
// Contents, footnotes and captions now live in the References ribbon (real notes, exported as Word footnotes).
const refsConfig={namespace:'test',nodes:[BookmarkNode,NoteNode,CaptionNumberNode,CrossRefNode,TocNode],onError:(e:Error)=>{throw e;}};
function RefTools(){const [current]=useLexicalComposerContext();useEffect(()=>{editor=current;},[current]);return <><ReferencesPlugin/><ReferencesRibbon/></>;}
it('inserts a real footnote through the References ribbon',async()=>{render(<LexicalComposer initialConfig={refsConfig}><RefTools/></LexicalComposer>);act(()=>{editor.update(()=>{const text=$createTextNode('Evidence');$getRoot().append($createParagraphNode().append(text));text.select(8,8);},{discrete:true});});await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Insert Footnote'}));});const json=JSON.stringify(editor.getEditorState().toJSON());expect(json).toContain('"type":"note"');expect(json).toContain('"kind":"footnote"');expect(json).toContain('Evidence');});
it('stores sources and generates an editable bibliography through the ribbon',()=>{render(<LexicalComposer initialConfig={{namespace:'test',onError:e=>{throw e;}}}><Tools/></LexicalComposer>);fireEvent.click(screen.getByRole('button',{name:'Add source…'}));for(const [label,value] of [['Author / organisation','Morgan'],['Publication year','2026'],['Book title','Business writing']])fireEvent.change(screen.getByLabelText(label),{target:{value}});fireEvent.click(screen.getByRole('button',{name:'Save source'}));fireEvent.click(screen.getByRole('button',{name:'Insert / update bibliography'}));expect(JSON.stringify(editor.getEditorState().toJSON())).toContain('Morgan. (2026). Business writing.');fireEvent.click(screen.getByRole('button',{name:'Insert / update bibliography'}));const json=JSON.stringify(editor.getEditorState().toJSON());expect(json.match(/Business writing/g)).toHaveLength(1);});

it('inserting a note preserves selected report text',async()=>{render(<LexicalComposer initialConfig={refsConfig}><RefTools/></LexicalComposer>);act(()=>{editor.update(()=>{const text=$createTextNode('Preserve this heading');$getRoot().append($createParagraphNode().append(text));text.select(0,text.getTextContentSize());},{discrete:true});});await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Insert Footnote'}));});const json=JSON.stringify(editor.getEditorState().toJSON());expect(json).toContain('Preserve this heading');expect(json).toContain('"type":"note"');});
