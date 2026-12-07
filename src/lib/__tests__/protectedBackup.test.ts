import 'fake-indexeddb/auto';
import {webcrypto,pbkdf2Sync,createDecipheriv} from 'node:crypto';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {encryptBackup,decryptBackup,protectedBackupFilename} from '../protectedBackup';
import {createWorkspaceBackup,restoreWorkspaceBackup} from '../workspaceBackup';
import {setStorageOwner} from '../idb';
import {saveDocument,listDocuments} from '../documentStore';
const password='A long unique backup password';
beforeEach(()=>{vi.stubGlobal('crypto',webcrypto);localStorage.clear();setStorageOwner(`protected-test-${crypto.randomUUID()}`);});
afterEach(()=>{vi.unstubAllGlobals();setStorageOwner('guest');});
it('round trips Unicode without exposing document names or text in the encrypted file',async()=>{
 const plain=JSON.stringify({name:'Private client report',text:'Business £ € 日本語'});const bytes=await encryptBackup(plain,password);
 expect(new TextDecoder().decode(bytes)).not.toContain('Private client report');expect(await decryptBackup(bytes,password)).toBe(plain);
});
it('uses new salts and IVs for each backup and authenticates tampered data',async()=>{
 const a=await encryptBackup('private',password);const b=await encryptBackup('private',password);expect(a).not.toEqual(b);
 a[a.length-1]^=1;await expect(decryptBackup(a,password)).rejects.toThrow('damaged');await expect(decryptBackup(b,'wrong password')).rejects.toThrow('Incorrect password');
});
it('produces a standard AES-256-GCM file independently decryptable with its documented header',async()=>{
 const data=await encryptBackup('Independent verification',password);const header=data.slice(0,41);const iv=header.slice(29,41);const salt=header.slice(13,29);
 const key=pbkdf2Sync(password,salt,600000,32,'sha256');const decipher=createDecipheriv('aes-256-gcm',key,iv);decipher.setAAD(header);decipher.setAuthTag(data.slice(-16));
 expect(Buffer.concat([decipher.update(data.slice(41,-16)),decipher.final()]).toString('utf8')).toBe('Independent verification');
});
it('rejects unsupported KDF settings and incomplete backups before trying to decrypt',async()=>{
 await expect(encryptBackup('text','short')).rejects.toThrow('12 characters');await expect(decryptBackup(new Uint8Array(20),password)).rejects.toThrow('supported');const bytes=await encryptBackup('private',password);new DataView(bytes.buffer).setUint32(9,4000000000,true);await expect(decryptBackup(bytes,password)).rejects.toThrow('supported');
});
it('restores a protected workspace as new copies and wrong passwords add nothing',async()=>{
 const content=JSON.stringify({root:{type:'root',children:[{type:'paragraph',children:[{type:'text',text:'Protected letter'}]}]}});
 await saveDocument({id:'original',name:'Protected letter',content,lastModified:1});const plain=await createWorkspaceBackup();const bytes=await encryptBackup(plain,password);
 await expect(decryptBackup(bytes,'wrong')).rejects.toThrow();expect(await listDocuments()).toHaveLength(1);
 const text=await decryptBackup(bytes,password);expect(await restoreWorkspaceBackup({size:text.length,text:async()=>text} as File)).toBe(1);const docs=await listDocuments();expect(docs).toHaveLength(2);expect(docs.find(d=>d.id!=='original')?.content).toBe(content);
});
it('makes unique portable filenames without document or account names',()=>{
 const a=protectedBackupFilename();expect(a).toMatch(/^KaiWriter-[a-zA-Z0-9.-]+\.kwbackup$/);expect(a).not.toBe(protectedBackupFilename());
});
