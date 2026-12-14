import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup,act} from '@testing-library/react';
import {MemoryRouter,Routes,Route,useNavigate} from 'react-router-dom';
import {EditorView} from '../../views/EditorView';
const mocks=vi.hoisted(()=>({get:vi.fn(),save:vi.fn(async()=>{}),patch:vi.fn(async()=>{})}));
vi.mock('../../contexts/useAuth',()=>({useAuth:()=>({user:null,isCloudAccount:false,isPro:true})}));
vi.mock('../documentStore',()=>({getDocument:mocks.get,saveDocument:mocks.save,patchDocument:mocks.patch,migrateFromLocalStorage:async()=>{},updateDocumentName:async()=>{}}));
vi.mock('@lexical/react/LexicalComposer',()=>({LexicalComposer:({initialConfig}:{initialConfig:{editorState?:string}})=><div data-testid="loaded-document">{initialConfig.editorState??'blank'}</div>}));
const content=(text:string)=>JSON.stringify({root:{type:'root',children:[{type:'paragraph',children:[{type:'text',text}]}]}});
function Page(){const navigate=useNavigate();return <><button onClick={()=>navigate('/doc/second')}>Open second</button><EditorView/></>;}
function setup(){render(<MemoryRouter initialEntries={['/doc/first']}><Routes><Route path="/doc/:id" element={<Page/>}/></Routes></MemoryRouter>);}
beforeEach(()=>{mocks.get.mockReset();mocks.save.mockClear();mocks.patch.mockClear();localStorage.clear();});
afterEach(cleanup);
describe('document opening failures',()=>{
 it('shows a retryable error instead of spinning forever after a failed database read',async()=>{mocks.get.mockRejectedValue(new Error('Storage unavailable'));setup();expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.getByText('Storage unavailable')).toBeTruthy();mocks.get.mockResolvedValue({id:'first',name:'First',content:content('Recovered')});fireEvent.click(screen.getByRole('button',{name:'Try again'}));expect(await screen.findByTestId('loaded-document')).toBeTruthy();});
 it('does not mount the previous document content under a newly selected ID',async()=>{let resolveSecond!:(v:unknown)=>void;mocks.get.mockImplementation((id:string)=>id==='first'?Promise.resolve({id,name:'First',content:content('PRIVATE FIRST DOCUMENT')}):new Promise(resolve=>{resolveSecond=resolve;}));setup();await screen.findByTestId('loaded-document');fireEvent.click(screen.getByRole('button',{name:'Open second'}));expect(screen.queryByTestId('loaded-document')).toBeNull();await waitFor(()=>expect(resolveSecond).toBeTypeOf('function'));await act(async()=>resolveSecond({id:'second',name:'Second',content:content('SECOND DOCUMENT')}));expect((await screen.findByTestId('loaded-document')).textContent).toContain('SECOND DOCUMENT');expect(mocks.save).not.toHaveBeenCalled();});
 it('does not replace an unreadable saved document with a blank editor',async()=>{mocks.get.mockResolvedValue({id:'first',name:'First',content:'not JSON'});setup();await screen.findByRole('alert');expect(screen.queryByTestId('loaded-document')).toBeNull();expect(mocks.save).not.toHaveBeenCalled();expect(mocks.patch).not.toHaveBeenCalled();});
});
