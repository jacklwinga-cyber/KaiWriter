import {storeCheckpoint,startCheckpoints} from '../../lib/backupCheckpoints';
import {getStorageOwner} from '../../lib/idb';
import {useState} from 'react';
import {isTauri,invoke} from '@tauri-apps/api/core';
import {useDialogFocus} from './useDialogFocus';
import {createWorkspaceBackup,restoreWorkspaceBackupDetailed,summariseBackup,describeBackup,BACKUP_COVERAGE} from '../../lib/workspaceBackup';
import {encryptBackup,decryptBackup,protectedBackupFilename,MAX_BACKUP_BYTES,formatBackupSize} from '../../lib/protectedBackup';
import {downloadBlob} from '../../lib/exportPlainText';
import './WorkspaceTools.css';
interface Directory {name:string;getFileHandle(name:string,options:{create:boolean}):Promise<{createWritable():Promise<{write(data:Uint8Array<ArrayBuffer>):Promise<void>;close():Promise<void>;abort():Promise<void>}>}>;}
interface Props {file?:File;onClose:()=>void;onRestored?:()=>Promise<void>;}
export function ProtectedBackupModal({file,onClose,onRestored}:Props) {
 const [automatic,setAutomatic]=useState(false);
 const [password,setPassword]=useState('');const [confirm,setConfirm]=useState('');const [ack,setAck]=useState(false);
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');
 useDialogFocus(()=>{if(!busy)onClose();});
 const native=isTauri();const restoring=Boolean(file);
 const canChooseFolder=native||typeof (window as unknown as {showDirectoryPicker?:unknown}).showDirectoryPicker==='function';
 const run=async(destination:'folder'|'download')=>{
  if(busy)return;setError('');setSuccess('');
  if(!restoring&&(password!==confirm||!ack||Array.from(password).length<12)){setError('Use at least 12 characters, confirm the same password, and acknowledge the recovery warning.');return;}
  setBusy(true);
  try {
   if(file) {
    if(file.size>MAX_BACKUP_BYTES+57)throw new Error(`This protected backup is larger than ${formatBackupSize(MAX_BACKUP_BYTES)}.`);
    const text=await decryptBackup(new Uint8Array(await file.arrayBuffer()),password);
    const r=await restoreWorkspaceBackupDetailed(new File([text],'restored.json',{type:'application/json'}));
    setPassword('');setConfirm('');await onRestored?.();setSuccess(`Restored ${r.documents} documents and ${r.presentations} presentations as new copies. Your existing work is unchanged.${r.warnings.length?` Not restored: ${r.warnings.join('; ')}`:''}`);
   }else {
    let directory:Directory|undefined;
    if(destination==='folder'&&!native) {
     const picker=(window as unknown as {showDirectoryPicker?: (options:{mode:string;id:string})=>Promise<Directory>}).showDirectoryPicker;
     if(!picker)throw new Error('This browser cannot write directly to a folder. Choose Download encrypted copy, then move it into Developer/KaiWriter Backups.');
     directory=await picker.call(window,{mode:'readwrite',id:'kaiwriter-protected-backups'});
    }
    const plain=await createWorkspaceBackup();const holds=describeBackup(summariseBackup(plain));const bytes=await encryptBackup(plain,password);
    if(await decryptBackup(bytes,password)!==plain)throw new Error('Backup verification failed. Nothing was saved.');
    const filename=protectedBackupFilename();let location='';
    if(destination==='folder'&&native)location=await invoke<string>('save_protected_backup',{filename,bytes:Array.from(bytes)});
    else if(directory) {
     const target=await directory.getFileHandle(filename,{create:true});const writable=await target.createWritable();
     try{await writable.write(bytes);await writable.close();}catch(e){try{await writable.abort();}catch{/* already closed */}throw e;}
     location=`${directory.name}/${filename}`;
    }else {if(!await downloadBlob(new Blob([bytes],{type:'application/octet-stream'}),filename)){setSuccess('Save cancelled. No backup was saved.');return;}location=`Downloaded ${filename}. Move it into Developer/KaiWriter Backups.`;}
    let recoveryNote='';if(automatic){try{await storeCheckpoint(bytes,getStorageOwner());startCheckpoints(password,getStorageOwner());recoveryNote=' Automatic encrypted recovery is unlocked for this window.';}catch{recoveryNote=' External backup saved, but local recovery storage is unavailable.';}}
    setPassword('');setConfirm('');setSuccess(`Encrypted backup verified: ${holds}. ${location} Copy the .kwbackup file to your external drive; keep its password separately.${recoveryNote}`);
   }
  }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 };
 return <div className="kw-overlay"><section className="kw-dialog" role="dialog" aria-modal="true" aria-labelledby="protected-backup-title" data-kw-target="backup.dialog">
 <header><h2 id="protected-backup-title">{restoring?'Restore protected backup':'Export protected backup'}</h2><button disabled={busy} onClick={onClose} aria-label="Close protected backup">×</button></header>
 <p>{restoring?`Unlock ${file?.name}. Restoration creates new copies.`:'Protect this whole workspace with a password: documents and their history, presentations, designs, brand profiles, logos, business details, calendar, fonts, your dictionary and saved signatures. Encryption happens on this device.'}</p>
 {!restoring&&<p className="kw-muted">Not included: {BACKUP_COVERAGE.excluded.join('; ')}.</p>}
 {!restoring&&<p className="kw-notice">Dedicated Mac folder: <strong>~/Developer/KaiWriter Backups</strong>. Copy the encrypted .kwbackup file to any external hard drive. In a browser, choose that folder when asked, or move the downloaded file there.</p>}
 <label className="kw-field">Backup password<input type="password" autoComplete="new-password" value={password} disabled={busy||Boolean(success)} onChange={e=>setPassword(e.target.value)}/></label>
 {!restoring&&<><label className="kw-field">Confirm backup password<input type="password" autoComplete="new-password" value={confirm} disabled={busy||Boolean(success)} onChange={e=>setConfirm(e.target.value)}/></label>
 <label><input type="checkbox" checked={ack} disabled={busy||Boolean(success)} onChange={e=>setAck(e.target.checked)}/> I understand this password cannot be recovered. I will keep it separately from the backup.</label></>}
 {!restoring&&<label><input type="checkbox" checked={automatic} disabled={busy||Boolean(success)} onChange={e=>setAutomatic(e.target.checked)}/> Keep encrypted recovery checkpoints every 15 minutes while this window stays open. The password stays in memory only; re-enable after reopening.</label>}
 <p className="kw-muted">AES-256 encryption with tamper detection. Your device PIN does not unlock this backup. The backup password is not written to disk by KaiWriter. This protects the exported copy; your working documents remain in local app storage.</p>
 {busy&&<p role="status">{restoring?'Decrypting and restoring…':'Encrypting, verifying and saving…'}</p>}{error&&<p role="alert">{error}</p>}{success&&<p role="status" className="kw-notice">{success}</p>}
 {!success&&<div className="kw-tools">{restoring?<button className="kw-primary" disabled={busy||!password} onClick={()=>void run('download')}>Unlock and restore</button>:<>{canChooseFolder&&<button className="kw-primary" disabled={busy} onClick={()=>void run('folder')}>{native?'Save to Developer folder':'Choose backup folder and save'}</button>}<button className={canChooseFolder?'':'kw-primary'} disabled={busy} onClick={()=>void run('download')}>{native?'Save to external drive / other folder':'Download encrypted copy'}</button></>}</div>}
 <button disabled={busy} onClick={onClose}>{success?'Done':'Cancel'}</button>
 </section></div>;
}
