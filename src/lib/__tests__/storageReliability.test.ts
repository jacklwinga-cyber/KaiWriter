import {afterEach,describe,it,expect,vi} from 'vitest';
import {openDb,resetDatabaseForTests} from '../idb';
import {listVersions,saveVersion} from '../versionStore';
afterEach(async()=>{vi.restoreAllMocks();await resetDatabaseForTests();});
describe('storage failure recovery',()=>{
 it('retries after storage access throws rather than caching the failed connection forever',async()=>{
  vi.spyOn(indexedDB,'open').mockImplementationOnce(()=>{throw new DOMException('Temporarily blocked','SecurityError');});
  await expect(openDb('retry')).rejects.toThrow('Temporarily blocked');
  const db=await openDb('retry');expect(db.objectStoreNames.contains('documents')).toBe(true);
 });
 it('keeps both snapshots when two saves occur during the same millisecond',async()=>{
  vi.spyOn(Date,'now').mockReturnValue(1_800_000_000_000);
  const first=await saveVersion('report','Report','first','manual');const next=await saveVersion('report','Report','second','manual');
  expect(first.id).not.toBe(next.id);expect((await listVersions('report')).map(v=>v.content)).toEqual(expect.arrayContaining(['first','second']));
 });
});
