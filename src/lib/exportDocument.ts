import { withNotesHtml } from '../components/editor/references/notesHtml';
import {createEditor,type LexicalEditor} from 'lexical';
import {EDITOR_NODES} from '../components/editor/nodes/editorNodes';
import {exportView,hasTrackedDeletions} from './exportView';
import {$generateHtmlFromNodes} from '@lexical/html';
import {editorStateToMarkdown} from './markdownDocument';
import {sanitizeDocumentHtml} from './sanitizeDocumentHtml';
import {downloadBlob,exportFilename} from './exportPlainText';
const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function createHtmlDocument(editor:LexicalEditor,name:string):string {
 // A web page reads as if every tracked change were accepted: build it from that copy.
 const json=editor.getEditorState().toJSON();
 if(hasTrackedDeletions(json)){const accepted=createEditor({namespace:'html-export',nodes:EDITOR_NODES,onError:e=>{throw e;}});accepted.setEditorState(accepted.parseEditorState(JSON.stringify(exportView(json).state)));editor=accepted;}
 const body=withNotesHtml(editor.read(()=>sanitizeDocumentHtml($generateHtmlFromNodes(editor))),editor);
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(name)}</title><style>body{max-width:800px;margin:40px auto;padding:24px;font-family:Arial,sans-serif;line-height:1.6;color:#172033}table{border-collapse:collapse;width:100%}td,th{border:1px solid #64748b;padding:8px}img{max-width:100%;height:auto}@media print{body{margin:0;padding:0}}</style></head><body>${body}</body></html>`;
}
export async function exportDocument(editor:LexicalEditor,name:string,format:'html'|'md'|'rtf'):Promise<boolean> {
 if(format==='rtf'){const {editorStateToRtf}=await import('./rtfDocument');const {rtf}=await editorStateToRtf(editor.getEditorState().toJSON());return downloadBlob(new Blob([rtf],{type:'application/rtf'}),exportFilename(name,'rtf'));}
 const content=format==='html'?createHtmlDocument(editor,name):editorStateToMarkdown(editor.getEditorState().toJSON());
 return downloadBlob(new Blob([content],{type:format==='html'?'text/html;charset=utf-8':'text/markdown;charset=utf-8'}),exportFilename(name,format));
}
