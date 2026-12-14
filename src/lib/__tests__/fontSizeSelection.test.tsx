import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,act,cleanup} from '@testing-library/react';
import {createEditor,$getRoot,$createParagraphNode,$createTextNode,$setSelection,$isElementNode} from 'lexical';
import {$createTableNodeWithDimensions,TableNode,TableCellNode,TableRowNode} from '@lexical/table';
import {HomeRibbon} from '../../components/editor/ribbon/HomeRibbon';
let editor=createEditor({namespace:'size',onError:e=>{throw e;},nodes:[TableNode,TableRowNode,TableCellNode]});
vi.mock('@lexical/react/LexicalComposerContext',()=>({useLexicalComposerContext:()=>[editor]}));
vi.mock('../customFonts',()=>({restoreLocalFonts:async()=>[],importLocalFonts:vi.fn()}));
afterEach(()=>{cleanup();vi.restoreAllMocks();});
it('restores table text selection after the size control takes focus, and keeps the chosen size',async()=>{
 editor=createEditor({namespace:'size-table',onError:e=>{throw e;},nodes:[TableNode,TableRowNode,TableCellNode]});
 editor.update(()=>{const table=$createTableNodeWithDimensions(1,1);const row=table.getFirstChild()!;const cell=$isElementNode(row)?row.getFirstChild()!:null;const paragraph=$isElementNode(cell)?cell.getFirstChild():null;const text=$createTextNode('Selected remaining').setStyle('font-size: 11px; font-family: Arial');if(!$isElementNode(paragraph))throw new Error('Missing table paragraph');paragraph.clear().append(text);$getRoot().append(table);text.select(0,8);},{discrete:true});
 render(<HomeRibbon/>);await act(async()=>{});expect((screen.getByLabelText('Font size') as HTMLSelectElement).value).toBe('11');
 act(()=>editor.update(()=>$setSelection(null),{discrete:true}));
 fireEvent.change(screen.getByLabelText('Font size'),{target:{value:'24'}});await act(async()=>{});
 const nodes=editor.getEditorState().read(()=>$getRoot().getAllTextNodes().map(n=>({text:n.getTextContent(),style:n.getStyle()})));
 expect(nodes.find(n=>n.text==='Selected')?.style).toContain('font-size: 24px');expect(nodes.find(n=>n.text===' remaining')?.style).toContain('font-size: 11px');expect((screen.getByLabelText('Font size') as HTMLSelectElement).value).toBe('24');
 act(()=>editor.update(()=>{$getRoot().getAllTextNodes()[0].select(2,2);},{discrete:true}));await act(async()=>{});expect((screen.getByLabelText('Font size') as HTMLSelectElement).value).toBe('24');
});
it('shows imported sizes outside the preset list rather than jumping to a different option',async()=>{
 editor=createEditor({namespace:'size-imported',onError:e=>{throw e;}});editor.update(()=>{const t=$createTextNode('Imported size').setStyle('font-size: 11pt');$getRoot().append($createParagraphNode().append(t));t.select(0,8);},{discrete:true});render(<HomeRibbon/>);await act(async()=>{});expect((screen.getByLabelText('Font size') as HTMLSelectElement).value).toBe('14.67');
});
