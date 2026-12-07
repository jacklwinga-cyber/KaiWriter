import {useEffect,useState} from 'react';
import {it,expect,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup,act} from '@testing-library/react';
import {LexicalComposer} from '@lexical/react/LexicalComposer';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {$getRoot,$createParagraphNode,$createTextNode,type LexicalEditor} from 'lexical';
import {DocumentToolsRibbon} from '../../components/editor/ribbon/DocumentToolsRibbon';
import {DEFAULT_PAGE_LAYOUT} from '../pageLayout';
let editor:LexicalEditor;
function Tools(){const [current]=useLexicalComposerContext();useEffect(()=>{editor=current;},[current]);const [layout,setLayout]=useState(DEFAULT_PAGE_LAYOUT);return <DocumentToolsRibbon tab="References" layout={layout} onChange={setLayout}/>;}
afterEach(cleanup);
it('inserts persistent note metadata and editable note text through the ribbon',()=>{render(<LexicalComposer initialConfig={{namespace:'test',onError:e=>{throw e;}}}><Tools/></LexicalComposer>);fireEvent.click(screen.getByRole('button',{name:'Footnote…'}));fireEvent.change(screen.getByLabelText('Text'),{target:{value:'Evidence for the report'}});fireEvent.click(screen.getByRole('button',{name:'Apply'}));const json=JSON.stringify(editor.getEditorState().toJSON());expect(json).toContain('footnote-1-ref');expect(json).toContain('footnote-1');expect(json).toContain('Evidence for the report');expect(json).toContain('[F1]');});
it('stores sources and generates an editable bibliography through the ribbon',()=>{render(<LexicalComposer initialConfig={{namespace:'test',onError:e=>{throw e;}}}><Tools/></LexicalComposer>);fireEvent.click(screen.getByRole('button',{name:'Add source…'}));for(const [label,value] of [['author','Morgan'],['year','2026'],['title','Business writing']])fireEvent.change(screen.getByLabelText(label),{target:{value}});fireEvent.click(screen.getByRole('button',{name:'Save source'}));fireEvent.click(screen.getByRole('button',{name:'Insert / update bibliography'}));expect(JSON.stringify(editor.getEditorState().toJSON())).toContain('Morgan. (2026). Business writing.');fireEvent.click(screen.getByRole('button',{name:'Insert / update bibliography'}));const json=JSON.stringify(editor.getEditorState().toJSON());expect(json.match(/Business writing/g)).toHaveLength(1);});

it('inserting a note preserves selected report text',()=>{render(<LexicalComposer initialConfig={{namespace:'test',onError:e=>{throw e;}}}><Tools/></LexicalComposer>);act(()=>{editor.update(()=>{const text=$createTextNode('Preserve this heading');$getRoot().append($createParagraphNode().append(text));text.select(0,text.getTextContentSize());},{discrete:true});});fireEvent.click(screen.getByRole('button',{name:'Footnote…'}));fireEvent.change(screen.getByLabelText('Text'),{target:{value:'Supporting evidence'}});fireEvent.click(screen.getByRole('button',{name:'Apply'}));expect(JSON.stringify(editor.getEditorState().toJSON())).toContain('Preserve this heading');});
