import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor, type ElementNode, type LexicalEditor } from 'lexical';
import { $createHeadingNode } from '@lexical/rich-text';
import { $isLinkNode } from '@lexical/link';
import { $dfs } from '@lexical/utils';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { isOpenableUrl, normalizeLinkUrl, slugify, $getHeadingAnchor } from '../../components/editor/links/linkUtils';
import { $applyLink, $removeLink } from '../../components/editor/links/linkActions';
import { lexicalToDocxBlob } from '../exportDocx';
import { lexicalToPdfDefinition } from '../pdfDocument';
import { importDocumentFile } from '../importDocument';

describe('link addresses', () => {
  it('normalises web, email and phone addresses and refuses unsafe ones', () => {
    expect(normalizeLinkUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(normalizeLinkUrl('example.com/page')).toBe('https://example.com/page');
    expect(normalizeLinkUrl('name@example.com')).toBe('mailto:name@example.com');
    expect(normalizeLinkUrl('tel:+44 20 7946 0000')).toBe('tel:+44 20 7946 0000');
    expect(normalizeLinkUrl('#results')).toBe('#results');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'not a link', '', '#1bad']) {
      expect(normalizeLinkUrl(bad), bad).toBeNull();
    }
    expect(isOpenableUrl('https://x.com')).toBe(true);
    expect(isOpenableUrl('javascript:alert(1)')).toBe(false);
  });

  it('makes heading anchors', () => {
    expect(slugify('Results & Discussion (2026)')).toBe('results-discussion-2026');
    expect(slugify('2026 plan')).toBe('h-2026-plan');
    expect(slugify('Café résumé')).toBe('cafe-resume');
  });
});

function setup(): LexicalEditor {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  editor.update(() => {
    $getRoot().append(
      $createHeadingNode('h1').append($createTextNode('Results')),
      $createParagraphNode().append($createTextNode('See our site for details.')),
    );
  }, { discrete: true });
  return editor;
}

const links = (editor: LexicalEditor) => editor.read(() => [...$dfs()].map((d) => d.node).filter($isLinkNode).map((l) => ({ url: l.getURL(), text: l.getTextContent(), target: l.getTarget() })));

describe('link editing', () => {
  it('links the selected text, edits the link, and removes it', () => {
    const editor = setup();
    editor.update(() => {
      const text = $getRoot().getLastChildOrThrow<ElementNode>().getFirstDescendant()!;
      (text as ReturnType<typeof $createTextNode>).select(8, 12); // "site"
      $applyLink({ url: 'https://example.com', text: 'site', newTab: true });
    }, { discrete: true });
    expect(links(editor)).toEqual([{ url: 'https://example.com', text: 'site', target: '_blank' }]);
    editor.update(() => {
      const link = [...$dfs()].map((d) => d.node).find($isLinkNode)!;
      link.selectStart();
      $applyLink({ url: 'https://kaiwriter.app', text: 'website', newTab: false });
    }, { discrete: true });
    expect(links(editor)).toEqual([{ url: 'https://kaiwriter.app', text: 'website', target: null }]);
    expect(editor.read(() => $getRoot().getTextContent())).toContain('See our website for details.');
    editor.update(() => {
      [...$dfs()].map((d) => d.node).find($isLinkNode)!.selectStart();
      $removeLink();
    }, { discrete: true });
    expect(links(editor)).toEqual([]);
    expect(editor.read(() => $getRoot().getTextContent())).toContain('See our website for details.');
  });

  it('inserts new linked text at the cursor', () => {
    const editor = setup();
    editor.update(() => {
      $getRoot().getLastChildOrThrow().selectEnd();
      $applyLink({ url: 'mailto:hi@example.com', text: '', newTab: false });
    }, { discrete: true });
    expect(links(editor)).toEqual([{ url: 'mailto:hi@example.com', text: 'hi@example.com', target: null }]);
  });

  it('links to a heading, giving it an anchor', () => {
    const editor = setup();
    editor.update(() => {
      const headingKey = $getRoot().getFirstChildOrThrow().getKey();
      $getRoot().getLastChildOrThrow().selectEnd();
      $applyLink({ url: `heading:${headingKey}`, text: 'the results', newTab: false });
    }, { discrete: true });
    expect(links(editor)[0].url).toBe('#results');
    expect(editor.read(() => $getHeadingAnchor($getRoot().getFirstChildOrThrow()))).toBe('results');
  });
});

const docWithLinks = {
  root: {
    type: 'root',
    children: [
      { type: 'heading', tag: 'h1', $: { kwAnchor: 'results-2026' }, children: [{ type: 'text', text: 'Results 2026', format: 0 }] },
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Visit ', format: 0 },
          { type: 'link', url: 'https://example.com/x', children: [{ type: 'text', text: 'our site', format: 0 }] },
          { type: 'text', text: ' or jump to ', format: 0 },
          { type: 'link', url: '#results-2026', children: [{ type: 'text', text: 'the results', format: 0 }] },
        ],
      },
    ],
  },
};

describe('exporting links', () => {
  it('writes real Word hyperlinks and a bookmark on the linked heading', async () => {
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(docWithLinks, 'Doc'));
    const xml = (await zip.file('word/document.xml')?.async('string')) ?? '';
    const rels = (await zip.file('word/_rels/document.xml.rels')?.async('string')) ?? '';
    expect(xml).toMatch(/<w:hyperlink [^>]*r:id="[^"]+"[\s\S]*?our site/);
    expect(rels).toContain('Target="https://example.com/x"');
    expect(xml).toMatch(/<w:hyperlink [^>]*w:anchor="results_2026"[\s\S]*?the results/);
    expect(xml).toMatch(/<w:bookmarkStart [^>]*w:name="results_2026"/);
  });

  it('makes links and in-document jumps in the PDF', () => {
    const def = lexicalToPdfDefinition(docWithLinks, { title: 'T' });
    const flat = JSON.stringify(def.content);
    expect(flat).toContain('"link":"https://example.com/x"');
    expect(flat).toContain('"linkToDestination":"results-2026"');
    expect(flat).toContain('"id":"results-2026"');
  });

  it('keeps links and heading bookmarks through a round trip via Word', async () => {
    const blob = await lexicalToDocxBlob(docWithLinks, 'Doc');
    const buffer = await new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); });
    const result = await importDocumentFile(new File([buffer], 'Doc.docx'));
    const json = result.content;
    expect(json).toContain('"url":"https://example.com/x"');
    expect(json).toContain('"url":"#results_2026"');
    expect(json).toContain('"kwAnchor":"results_2026"');
  });
});
