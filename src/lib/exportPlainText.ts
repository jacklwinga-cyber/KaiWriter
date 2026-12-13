import { exportView } from './exportView';
interface SerializedNode {
  type: string;
  children?: SerializedNode[];
  text?: string;
}

/**
 * The document as plain text, read as if every tracked change were accepted.
 * With `notes`, footnotes and endnotes appear as [1] markers with their text at the end
 * (for a .txt export); without, they are left out (for checks and mail merge).
 */
export function lexicalToPlainText(editorStateJson: unknown, options: { notes?: boolean } = {}): string {
  const { state, notes } = exportView(editorStateJson, { unmergeTables: true, ...(options.notes ? { noteMarker: (m: string) => `[${m}]` } : {}) });
  const root = (state as { root?: SerializedNode }).root;

  const walk = (node: SerializedNode): string => {
    if (node.type === 'equation') return (node as { latex?: string }).latex ?? '';
    if (node.type === 'text') return node.text ?? '';
    if (node.type === 'linebreak') return '\n';
    if (node.type === 'tab') return '\t';
    if (node.type === 'table') return (node.children??[]).map(walk).join('\n');
    if (node.type === 'tablerow') return (node.children??[]).map(walk).join('\t');
    if (node.type === 'tablecell') return (node.children??[]).map(walk).join('').trim();
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listitem') {
      return `${(node.children ?? []).map(walk).join('')}\n`;
    }
    if (node.type === 'list') return (node.children ?? []).map(walk).join('');
    if (node.children?.length) return node.children.map(walk).join('');
    return '';
  };

  const body = (root?.children ?? []).map(walk).join('\n').trim();
  if (!notes.length) return body;
  return `${body}\n\n${notes.map((n) => `[${n.mark}] ${n.text}`).join('\n')}`;
}

export async function downloadBlob(blob: Blob, filename: string): Promise<boolean> {
  const {isTauri}=await import('@tauri-apps/api/core');
  if(isTauri()) {
    if(navigator.platform.toLowerCase().includes('mac')){
      const {invoke}=await import('@tauri-apps/api/core');
      const result=await invoke<{path:string;fallback:boolean}|null>('save_document_file',{name:filename,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))});
      if(result)window.dispatchEvent(new CustomEvent('kaiwriter-save-receipt',{detail:{path:result.path,filename,fallback:result.fallback,confirmed:true}}));
      if(result?.fallback)window.dispatchEvent(new CustomEvent('kaiwriter-save-fallback',{detail:result.path}));
      return Boolean(result);
    }
    const {save}=await import('@tauri-apps/plugin-dialog');
    const extension=filename.split('.').pop()??'txt';
    const path=await save({defaultPath:filename,filters:[{name:'Document',extensions:[extension]}]});
    if(!path)return false;
    const {writeFile}=await import('@tauri-apps/plugin-fs');
    await writeFile(path,new Uint8Array(await blob.arrayBuffer()));
    window.dispatchEvent(new CustomEvent('kaiwriter-save-receipt',{detail:{path,filename,confirmed:true}}));
    return true;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display='none';document.body.append(anchor);
  anchor.click();anchor.remove();
  window.dispatchEvent(new CustomEvent('kaiwriter-save-receipt',{detail:{filename,confirmed:false}}));
  // WebKit may consume the blob URL after the click task has returned.
  setTimeout(()=>URL.revokeObjectURL(url),60_000);
  return true;
}

export async function downloadText(content: string, filename: string): Promise<boolean> {
  return downloadBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), filename);
}

export function exportFilename(documentName: string, ext: string): string {
  const base = documentName.replace(/[<>:"/\\|?*]+/g, '-').trim() || 'Document';
  return base.toLowerCase().endsWith(`.${ext}`) ? base : `${base}.${ext}`;
}
