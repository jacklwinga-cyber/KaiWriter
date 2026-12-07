import { withNotesHtml } from '../components/editor/references/notesHtml';
import type {LexicalEditor} from 'lexical';
import {$generateHtmlFromNodes} from '@lexical/html';
import {$convertToMarkdownString,TRANSFORMERS} from '@lexical/markdown';
import {sanitizeDocumentHtml} from './importDocument';
import {downloadBlob,exportFilename} from './exportPlainText';
const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function createHtmlDocument(editor:LexicalEditor,name:string):string {
 const body=withNotesHtml(editor.read(()=>sanitizeDocumentHtml($generateHtmlFromNodes(editor))),editor);
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(name)}</title><style>body{max-width:800px;margin:40px auto;padding:24px;font-family:Arial,sans-serif;line-height:1.6;color:#172033}table{border-collapse:collapse;width:100%}td,th{border:1px solid #64748b;padding:8px}img{max-width:100%;height:auto}@media print{body{margin:0;padding:0}}</style></head><body>${body}</body></html>`;
}
export async function exportDocument(editor:LexicalEditor,name:string,format:'html'|'md'):Promise<boolean> {
 const content=format==='html'?createHtmlDocument(editor,name):editor.read(()=>$convertToMarkdownString(TRANSFORMERS));
 return downloadBlob(new Blob([content],{type:format==='html'?'text/html;charset=utf-8':'text/markdown;charset=utf-8'}),exportFilename(name,format));
}
