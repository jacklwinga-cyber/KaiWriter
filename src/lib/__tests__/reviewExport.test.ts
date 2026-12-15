import { describe, expect, it, vi } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor } from 'lexical';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';

const saved: Blob[] = [];
vi.mock('../exportPlainText', async (orig) => ({ ...(await orig<typeof import('../exportPlainText')>()), downloadBlob: async (blob: Blob) => { saved.push(blob); } }));
vi.mock('../commentStore', () => ({ listComments: async () => [{ authorName: 'Ana', body: 'Check <this>', resolved: false }] }));

describe('review copy', () => {
  it('saves the document text and open comments as a web page', async () => {
    const { exportReviewCopy } = await import('../reviewExport');
    const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    editor.update(() => { $getRoot().append($createParagraphNode().append($createTextNode('Quarterly summary'))); }, { discrete: true });
    await exportReviewCopy(editor, 'Report', 'doc-1');
    expect(saved).toHaveLength(1);
    const html = await new Promise<string>((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.readAsText(saved[0]); });
    expect(html).toContain('Quarterly summary');
    expect(html).toContain('Check &lt;this&gt;');
  });
});
