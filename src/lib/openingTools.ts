export const loadLocalReader=()=>import('../components/reader/LocalReader');
export const loadEmailReader=()=>import('../components/reader/EmailReader');
export const loadWorkbookReader=()=>import('../components/reader/WorkbookReader');
/** Warm imports without delaying the native file chooser or reading user files. */
export function preloadOpeningTools(name=''){
 void loadLocalReader().catch(()=>{});
 if(!name)return;
 if(/\.pdf$/i.test(name))void import('./pdfRuntime').then(m=>m.loadPdfRuntime()).catch(()=>{});
 if(/\.docx$/i.test(name))void import('./convertWordFile').then(m=>m.prewarmWordConverter()).catch(()=>{});
 if(name==='picker'||/\.(docx|odt|txt|md|markdown|html?|kaiwriter)$/i.test(name)){
  void import('./importDocument').catch(()=>{});void import('../views/EditorView').catch(()=>{});
 }
 if(name==='picker'||/\.eml$/i.test(name))void loadEmailReader().catch(()=>{});
 if(name==='picker'||/\.(xlsx|xls|xlsb|xlsm|ods|csv|tsv)$/i.test(name))void loadWorkbookReader().catch(()=>{});
}
