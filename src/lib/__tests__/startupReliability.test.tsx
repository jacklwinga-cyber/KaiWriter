vi.mock('../deploymentMode',()=>({LOCAL_ONLY:false}));
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {render,screen,act,cleanup} from '@testing-library/react';
import {AuthProvider} from '../../contexts/AuthProvider';
import {withTimeout} from '../withTimeout';
const mocks=vi.hoisted(()=>({session:vi.fn(),details:vi.fn(),merge:vi.fn(),flush:vi.fn(async()=>{})}));
vi.mock('../supabase',()=>({isSupabaseConfigured:()=>true,getSupabase:()=>({auth:{getSession:mocks.session,onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>{}}}})}})}));
vi.mock('../cloudSync',()=>({fetchSubscriptionDetails:mocks.details,mergeCloudIntoLocal:mocks.merge,flushSyncQueue:mocks.flush}));
// Fake only the timers under test: the in-memory database finishes its work with setImmediate,
// and faking that left a database open half-way, so the next test's reset waited forever.
beforeEach(()=>{vi.useFakeTimers({toFake:['setTimeout','clearTimeout','setInterval','clearInterval','Date']});localStorage.clear();sessionStorage.clear();mocks.session.mockReset();mocks.details.mockImplementation(()=>new Promise(()=>{}));mocks.merge.mockImplementation(()=>new Promise(()=>{}));});
afterEach(()=>{cleanup();vi.clearAllTimers();vi.useRealTimers();});
describe('workspace availability during cloud failures',()=>{
 it('opens the local workspace even when account details and cloud sync never answer',async()=>{
  mocks.session.mockResolvedValue({data:{session:{user:{id:'cloud-user',email:'writer@example.test',app_metadata:{},user_metadata:{}},access_token:'test-token'}},error:null});
  await act(async()=>{render(<AuthProvider><p>Workspace available</p></AuthProvider>);});
  expect(screen.getByText('Workspace available')).toBeTruthy();
  // The optional requests start after a dynamic import that settles in real time. Wait until both
  // stalled mocks are running, so the bounded waits below are measured and nothing outlives this test.
  await act(async()=>{await vi.waitFor(()=>{expect(mocks.details).toHaveBeenCalledWith('cloud-user');expect(mocks.merge).toHaveBeenCalledWith('cloud-user');});});
  await act(async()=>{await vi.advanceTimersByTimeAsync(16_000);});
  expect(screen.getByText('Workspace available')).toBeTruthy();
 });
 it('leaves the opening screen after a stalled session request',async()=>{
  mocks.session.mockImplementation(()=>new Promise(()=>{}));
  render(<AuthProvider><p>Workspace available</p></AuthProvider>);
  expect(screen.getByText('Opening your workspace…')).toBeTruthy();
  await act(async()=>{await vi.advanceTimersByTimeAsync(12_001);});
  expect(screen.getByText('Workspace available')).toBeTruthy();
 });
 it('bounds optional requests without leaving a timeout running after success',async()=>{
  expect(await withTimeout(Promise.resolve('ok'),1000,'timeout')).toBe('ok');expect(vi.getTimerCount()).toBe(0);
  const pending=withTimeout(new Promise(()=>{}),1000,'Network unavailable');const assertion=expect(pending).rejects.toThrow('Network unavailable');
  await vi.advanceTimersByTimeAsync(1001);await assertion;
 });
});
