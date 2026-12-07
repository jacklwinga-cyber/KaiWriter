/** Never reload a document, reader, design or unfinished dialog automatically. */
export function safeForAppUpdate(doc:Document,path:string,idleMs:number,manual=false):boolean{
 if(!/^(?:\/|\/app\/?)$/.test(path))return false;
 if(!manual&&idleMs<30000)return false;
 if(doc.querySelector('[role="dialog"], [contenteditable="true"], .kw-reader, .kw-logo-studio, .kw-notice[role="status"], body > input[type="file"]:not([hidden]), textarea, input[type="date"], input[type="datetime-local"]'))return false;
 const focused=doc.activeElement;
 return !(focused instanceof HTMLElement&&(focused.matches('input,textarea,select,[contenteditable="true"]')));
}

/** A quiet editor may update only after its own durable-save handshake succeeds. */
export function canSaveForAppUpdate(doc:Document,path:string,idleMs:number):boolean{
 if(!/^\/doc\//.test(path)||idleMs<30000||doc.visibilityState==='hidden')return false;
 if(doc.querySelector('[role="dialog"],.kw-reader,.kw-logo-studio,.kw-notice[role="status"],body > input[type="file"]:not([hidden]),textarea,input[type="date"],input[type="datetime-local"]'))return false;
 const focused=doc.activeElement;
 return !(focused instanceof HTMLElement&&focused.matches('input,textarea,select'));
}
