/** File types KaiWriter opens beyond word-processing documents. No imports: the opener loads this eagerly. */
/** Plain-text formats that open as editable text, one paragraph per line. */
export const TEXT_EXTENSIONS=['json','xml','yaml','yml','log','ini','cfg','conf','toml','env','tex','srt','vtt','js','mjs','ts','tsx','jsx','py','java','c','h','cpp','hpp','cs','go','rs','rb','php','swift','kt','sh','bat','ps1','sql','css','scss','r','lua','pl','properties','gradle'];
/** Word packages with the same structure as .docx: templates and macro-enabled files. */
export const WORD_PACKAGE_EXTENSIONS=['dotx','docm','dotm'];
export const PRESENTATION_EXTENSIONS=['pptx','pptm','ppsx','potx','odp'];
export const EMAIL_EXTENSIONS=['eml','msg'];
export const EBOOK_EXTENSIONS=['epub','fb2','mobi','azw','azw3'];
export const WORKBOOK_DOCUMENT_EXTENSIONS=['xlsx','xls','xlsb','xlsm','ods','csv','tsv'];

