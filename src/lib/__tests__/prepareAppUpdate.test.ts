import {it,expect,vi} from 'vitest';
import {prepareAppUpdate,PREPARE_APP_UPDATE,type AppUpdatePreparation} from '../prepareAppUpdate';
it('waits for the editor to finish saving before permitting an update',async()=>{
 let finish!:()=>void;const saved=new Promise<void>(resolve=>{finish=resolve;});
 const listener=(event:Event)=>(event as CustomEvent<AppUpdatePreparation>).detail.tasks.push(saved);
 window.addEventListener(PREPARE_APP_UPDATE,listener);
 try{const completed=vi.fn();const pending=prepareAppUpdate().then(completed);await Promise.resolve();expect(completed).not.toHaveBeenCalled();finish();await pending;expect(completed).toHaveBeenCalledWith(true);}finally{window.removeEventListener(PREPARE_APP_UPDATE,listener);}
});
it('blocks the update when saving fails',async()=>{
 const listener=(event:Event)=>(event as CustomEvent<AppUpdatePreparation>).detail.tasks.push(Promise.reject(new Error('Disk full')));
 window.addEventListener(PREPARE_APP_UPDATE,listener);
 try{await expect(prepareAppUpdate()).rejects.toThrow('Disk full');}finally{window.removeEventListener(PREPARE_APP_UPDATE,listener);}
});
it('does not assume a document was saved without an editor response',async()=>{expect(await prepareAppUpdate()).toBe(false);});
it('requests a background save without navigating away from the document',async()=>{
 const listener=(event:Event)=>{const detail=(event as CustomEvent<AppUpdatePreparation>).detail;expect(detail.navigateToDashboard).toBe(false);detail.tasks.push(Promise.resolve());};
 window.addEventListener(PREPARE_APP_UPDATE,listener);try{expect(await prepareAppUpdate(false)).toBe(true);}finally{window.removeEventListener(PREPARE_APP_UPDATE,listener);}
});
