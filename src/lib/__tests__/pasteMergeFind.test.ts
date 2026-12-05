// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor } from 'lexical';
import { $createHeadingNode } from '@lexical/rich-text';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { mergeFormattingHtml } from '../../components/editor/paste/cleanPastedHtml';
import { $findMatches } from '../../components/editor/find/findLexical';
import { DEFAULT_FIND_OPTIONS } from '../../components/editor/find/findCore';

describe('Paste ▸ Merge Formatting', () => {
  it('keeps emphasis, lists and links; drops fonts, colours and headings', () => {
    const html = mergeFormattingHtml(
      '<h1 style="color:red">Title</h1>'
      + '<p style="font-family:Comic Sans MS;font-size:20pt"><span style="font-weight:700;color:#f00">Bold</span> and <font face="Arial" color="blue">plain</font> <a href="https://example.com" class="x">link</a></p>'
      + '<ul><li style="color:green"><i>item</i></li></ul>',
    );
    expect(html).toBe('<p>Title</p><p><b>Bold</b> and plain <a href="https://example.com">link</a></p><ul><li><i>item</i></li></ul>');
  });

  it('drops Google Docs’ non-bold <b> wrapper', () => {
    expect(mergeFormattingHtml('<b style="font-weight:normal" id="docs-internal-guid-1"><p>Text</p></b>')).toBe('<p>Text</p>');
  });
});

describe('Find formatting', () => {
  function setup() {
    const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    editor.update(() => {
      $getRoot().append(
        $createParagraphNode().append($createTextNode('apple '), $createTextNode('apple pie').toggleFormat('bold'), $createTextNode(' end')),
        $createHeadingNode('h1').append($createTextNode('apple heading')),
      );
    }, { discrete: true });
    return editor;
  }
  const find = (query: string) => ({ ...DEFAULT_FIND_OPTIONS, query });

  it('finds only text with the formatting', () => {
    const editor = setup();
    editor.read(() => {
      expect($findMatches(find('apple')).matches).toHaveLength(3);
      expect($findMatches(find('apple'), { bold: true }).matches.map((m) => m.offset)).toEqual([6]);
      expect($findMatches(find('apple'), { style: 'Heading1' }).matches).toHaveLength(1);
    });
  });

  it('with nothing typed, finds every run of text with the formatting', () => {
    const editor = setup();
    editor.read(() => {
      expect($findMatches(find(''), { bold: true }).matches.map((m) => m.original)).toEqual(['apple pie']);
      expect($findMatches(find('')).matches).toEqual([]);
    });
  });
});
