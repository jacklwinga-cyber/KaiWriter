import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {VersionHistoryModal} from '../../components/ui/Modals';
const mock=vi.hoisted(()=>({list:vi.fn(),save:vi.fn()}));
vi.mock('../versionStore',()=>({listVersions:mock.list,saveVersion:mock.save}));
const version={id:'v1',documentId:'doc',name:'Earlier report',content:'earlier',createdAt:100,source:'manual'};
beforeEach(()=>{mock.list.mockResolvedValue([version]);mock.save.mockResolvedValue(version);vi.spyOn(window,'confirm').mockReturnValue(true);});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
describe('version history failure handling',()=>{
 it('keeps the history open and reports a failed restore',async()=>{
  const close=vi.fn();const restore=vi.fn(async()=>{throw new Error('Could not save restored content');});
  render(<VersionHistoryModal isOpen isPro documentId="doc" documentName="Report" currentContent="current" onClose={close} onRestore={restore} onRequestUpgrade={()=>{}}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Restore'}));
  expect((await screen.findByRole('alert')).textContent).toContain('Could not save restored content');expect(close).not.toHaveBeenCalled();
 });
 it('reports snapshot failures and allows another attempt',async()=>{
  mock.save.mockRejectedValue(new Error('Storage full'));
  render(<VersionHistoryModal isOpen isPro documentId="doc" documentName="Report" currentContent="current" onClose={()=>{}} onRestore={()=>{}} onRequestUpgrade={()=>{}}/>);
  fireEvent.click(screen.getByRole('button',{name:'Save current version'}));
  expect((await screen.findByRole('alert')).textContent).toContain('Storage full');
  await waitFor(()=>expect(screen.getByRole('button',{name:'Save current version'}).hasAttribute('disabled')).toBe(false));
 });
});
