import 'fake-indexeddb/auto';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {render,screen,act,cleanup} from '@testing-library/react';
import {AuthProvider} from '../../contexts/AuthProvider';
import {useAuth} from '../../contexts/useAuth';
import {LOCAL_WORKSPACE_KEY,preferredLocalWorkspace,localWorkspaces} from '../deploymentMode';
import {setStorageOwner,getStorageOwner,openDb} from '../idb';
import {saveDocument,getDocument,setOnSyncStatusChange} from '../documentStore';
import {analyzeWriting} from '../writingAssist';
import {requestTemplateAssist} from '../aiTemplateAssist';
import {startProCheckout,openBillingPortal} from '../stripe';
const mocks=vi.hoisted(()=>({client:vi.fn(()=>{throw new Error('Cloud client must not initialize');}),flush:vi.fn()}));
vi.mock('../offlineSpelling',()=>({offlineSpelling:async()=>[]}));
vi.mock('../supabase',()=>({isSupabaseConfigured:()=>true,getSupabase:mocks.client}));
vi.mock('../cloudSync',()=>({flushSyncQueue:mocks.flush,fetchSubscriptionDetails:vi.fn(),mergeCloudIntoLocal:vi.fn()}));
function State(){const auth=useAuth();return <p>{auth.isSupabaseEnabled?'cloud':'local'}:{auth.isCloudAccount?'account':'device'}</p>;}
beforeEach(()=>{localStorage.clear();sessionStorage.clear();setStorageOwner('guest');mocks.client.mockClear();mocks.flush.mockClear();});
afterEach(()=>{cleanup();vi.unstubAllGlobals();setStorageOwner('guest');setOnSyncStatusChange(null);});
it('opens immediately without a cloud client even when hosted credentials are configured',async()=>{
 await act(async()=>{render(<AuthProvider><State/></AuthProvider>);});
 expect(screen.getByText('local:device')).toBeTruthy();expect(mocks.client).not.toHaveBeenCalled();
});
it('retains the previously downloaded cloud workspace and edits it without uploading',async()=>{
 sessionStorage.setItem('kaiwriter-auth-session',JSON.stringify({id:'offline-writer',accountType:'cloud'}));
 await act(async()=>{render(<AuthProvider><State/></AuthProvider>);});
 expect(getStorageOwner()).toBe('cloud:offline-writer');expect(localStorage.getItem(LOCAL_WORKSPACE_KEY)).toBe('cloud:offline-writer');
 const status=vi.fn();setOnSyncStatusChange(status);
 await saveDocument({id:'local-mode-test',name:'Offline letter',content:'Retained locally',lastModified:1});
 expect((await getDocument('local-mode-test'))?.content).toBe('Retained locally');expect(status).not.toHaveBeenCalled();expect(mocks.flush).not.toHaveBeenCalled();expect(mocks.client).not.toHaveBeenCalled();
});
it('lists existing account workspaces without merging or deleting personal documents',async()=>{
 await openDb('cloud:previous-account');const scopes=await localWorkspaces();expect(scopes).toContain('guest');expect(scopes).toContain('cloud:previous-account');
 localStorage.setItem(LOCAL_WORKSPACE_KEY,'cloud:previous-account');expect(preferredLocalWorkspace()).toBe('cloud:previous-account');
});
it('does not unlock a PIN workspace from a saved workspace preference',async()=>{
 localStorage.setItem(LOCAL_WORKSPACE_KEY,'pin:locked');await act(async()=>{render(<AuthProvider><State/></AuthProvider>);});expect(getStorageOwner()).toBe('guest');
});
it('blocks external proofreading, template AI and billing even with online flags and a token',async()=>{
 const network=vi.fn();vi.stubGlobal('fetch',network);
 // The online check needs the user's own LanguageTool Premium account; without one it refuses rather than sending anything.
 await expect(analyzeWriting('We need to utilize the the report.',{online:true,accessToken:'unused'})).rejects.toThrow('Connect your LanguageTool Premium');
 const issues=await analyzeWriting('We need to utilize the the report.',{accessToken:'unused'});expect(issues.some(i=>i.source==='local')).toBe(true);
 const draft=await requestTemplateAssist({plainText:'[Project Title]',brief:'Local report',online:true,accessToken:'unused'});expect(draft.replacements['[Project Title]']).toBe('Local report');
 await expect(startProCheckout('monthly','unused')).rejects.toThrow('paused');await expect(openBillingPortal('unused')).rejects.toThrow('paused');expect(network).not.toHaveBeenCalled();
});
