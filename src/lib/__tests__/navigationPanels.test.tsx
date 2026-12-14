import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,act,cleanup} from '@testing-library/react';
import {createEditor,$getRoot,$createParagraphNode,$createTextNode,$getSelection} from 'lexical';
import {NavigationSidebarPlugin} from '../../components/editor/plugins/NavigationSidebarPlugin';
const editor=createEditor({namespace:'navigation-panels',onError:e=>{throw e;}});
vi.mock('@lexical/react/LexicalComposerContext',()=>({useLexicalComposerContext:()=>[editor]}));
afterEach(cleanup);
it('renders a clickable page summary and selects document-wide search matches',async()=>{
 editor.update(()=>{$getRoot().clear().append($createParagraphNode().append($createTextNode('Annual report for the client.')));},{discrete:true});
 render(<NavigationSidebarPlugin/>);await act(async()=>{});
 fireEvent.click(screen.getByRole('tab',{name:'Pages'}));expect(screen.getByRole('button',{name:/Page 1/})).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Search document'),{target:{value:'client'}});expect(screen.getByRole('tab',{name:'Results'}).getAttribute('aria-selected')).toBe('true');fireEvent.click(screen.getByRole('button',{name:/1\. Annual report/}));await act(async()=>{});expect(editor.getEditorState().read(()=>$getSelection()?.getTextContent())).toBe('client');
});
