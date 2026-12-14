import {afterEach,expect,it} from 'vitest';
import {safeForAppUpdate} from '../appUpdateSafety';
afterEach(()=>{document.body.innerHTML='';});
it('updates only an idle dashboard and never an open document',()=>{expect(safeForAppUpdate(document,'/app',31000)).toBe(true);expect(safeForAppUpdate(document,'/app',2000)).toBe(false);expect(safeForAppUpdate(document,'/doc/report',90000,true)).toBe(false);});
it('defers while a reader, design, dialog or calendar form is open',()=>{for(const html of ['<div role="dialog"></div>','<div class="kw-reader"></div>','<div class="kw-logo-studio"></div>','<input type="date">','<textarea></textarea>']){document.body.innerHTML=html;expect(safeForAppUpdate(document,'/app',90000,true)).toBe(false);}});
it('protects a focused input even for an explicit update request',()=>{document.body.innerHTML='<input value="unfinished search">';document.querySelector('input')!.focus();expect(safeForAppUpdate(document,'/app',90000,true)).toBe(false);document.querySelector('input')!.blur();expect(safeForAppUpdate(document,'/app',0,true)).toBe(true);});

import {canSaveForAppUpdate} from '../appUpdateSafety';
it('allows a paused editor to request a save without treating it as already safe to reload',()=>{
 Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.body.innerHTML='<div contenteditable="true"></div>';
 expect(canSaveForAppUpdate(document,'/doc/test',31000)).toBe(true);expect(safeForAppUpdate(document,'/doc/test',31000)).toBe(false);
 expect(canSaveForAppUpdate(document,'/doc/test',1000)).toBe(false);
});
it('blocks editor update preparation during a signature dialog or file chooser',()=>{
 for(const html of ['<div role="dialog"></div>','<input type="file">','<div class="kw-reader"></div>']){document.body.innerHTML=html;expect(canSaveForAppUpdate(document,'/doc/test',31000)).toBe(false);}
});
it('does not interrupt a document title being edited',()=>{
 document.body.innerHTML='<input value="Report name">';document.querySelector('input')!.focus();expect(canSaveForAppUpdate(document,'/doc/test',31000)).toBe(false);
});
it('allows a manual update on the landing page, but still protects open fields and dialogs',()=>{
 expect(safeForAppUpdate(document,'/',0,true)).toBe(true);
 expect(safeForAppUpdate(document,'/',0)).toBe(false);
 document.body.innerHTML='<div role="dialog"></div>';
 expect(safeForAppUpdate(document,'/',90000,true)).toBe(false);
});
it('does not mistake a dormant hidden file input for an open file chooser',()=>{
 document.body.innerHTML='<input type="file" hidden>';
 expect(safeForAppUpdate(document,'/app',0,true)).toBe(true);
 document.body.innerHTML='<input type="file">';
 expect(safeForAppUpdate(document,'/app',0,true)).toBe(false);
});
