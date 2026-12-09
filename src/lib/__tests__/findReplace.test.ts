import { describe, it, expect } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor, type LexicalEditor } from 'lexical';
import { $createHeadingNode } from '@lexical/rich-text';
import { registerHistory, createEmptyHistoryState } from '@lexical/history';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { buildMatcher, findInText, replacementFor, type FindOptions } from '../../components/editor/find/findCore';
import {
  $adjacentMatchIndex,
  $currentMatchIndex,
  $findMatches,
  $goToAdjacent,
  $replaceMatches,
  $selectMatch,
} from '../../components/editor/find/findLexical';
import { UNDO_COMMAND } from 'lexical';

const opts = (query: string, o: Partial<FindOptions> = {}): FindOptions => ({ query, matchCase: false, wholeWord: false, regex: false, ...o });
const re = (query: string, o: Partial<FindOptions> = {}) => {
  const m = buildMatcher(opts(query, o));
  if (!m || !m.ok) throw new Error('no matcher');
  return m.re;
};

describe('matching', () => {
  it('finds plain text literally, ignoring case by default', () => {
    expect(findInText('Cat cat CAT', re('cat')).length).toBe(3);
    expect(findInText('Cat cat CAT', re('cat', { matchCase: true })).length).toBe(1);
    // Special characters are not patterns unless asked.
    expect(findInText('a.b axb (x)?', re('.')).length).toBe(1);
    expect(findInText('a.b axb (x)?', re('(x)?')).length).toBe(1);
  });

  it('matches whole words, in any language', () => {
    expect(findInText('art party art-deco smart', re('art', { wholeWord: true })).map((m) => m.start)).toEqual([0, 10]);
    expect(findInText('café cafés', re('café', { wholeWord: true })).length).toBe(1);
  });

  it('supports regular expressions with groups in the replacement', () => {
    const [m] = findInText('Smith, John', re('(\\w+), (\\w+)', { regex: true }));
    expect(replacementFor(m, '$2 $1', true)).toBe('John Smith');
    expect(replacementFor(m, '[$&] $$1', true)).toBe('[Smith, John] $1');
    expect(replacementFor(m, '$2 $1', false)).toBe('$2 $1');
  });

  it('keeps the found text\'s capitalisation when Match case is off', () => {
    const [m1, m2, m3] = findInText('colour Colour COLOUR', re('colour'));
    expect([m1, m2, m3].map((m) => replacementFor(m, 'color', false, true))).toEqual(['color', 'Color', 'COLOR']);
    expect(replacementFor(m2, 'Hue', false, true)).toBe('Hue'); // a capitalised replacement is used as typed
    expect(replacementFor(m2, 'color', false, false)).toBe('color');
  });

  it('reports a broken pattern instead of failing', () => {
    const m = buildMatcher(opts('(unclosed', { regex: true }));
    expect(m && !m.ok && m.error).toBeTruthy();
    expect(buildMatcher(opts(''))).toBeNull();
  });

  it('skips empty matches', () => {
    expect(findInText('aaa b', re('a*', { regex: true })).map((m) => [m.start, m.end])).toEqual([[0, 3]]);
  });
});

function setup(): LexicalEditor {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  editor.setRootElement(document.createElement('div'));
  registerHistory(editor, createEmptyHistoryState(), 0);
  editor.update(() => {
    const h = $createHeadingNode('h1');
    h.append($createTextNode('Colour report'));
    const p1 = $createParagraphNode();
    // "colour" is split across a plain and a bold node.
    p1.append($createTextNode('The col'), $createTextNode('our is red. ').toggleFormat('bold'), $createTextNode('Colour matters.'));
    const p2 = $createParagraphNode();
    p2.append($createTextNode('No colour here? colour!'));
    $getRoot().append(h, p1, p2);
  }, { discrete: true });
  return editor;
}

const docText = (editor: LexicalEditor) => editor.read(() => $getRoot().getTextContent());

describe('find and replace in the document', () => {
  it('counts matches across formatting changes, and steps through them', () => {
    const editor = setup();
    const matches = editor.read(() => $findMatches(opts('colour')).matches);
    expect(matches.length).toBe(5);
    editor.update(() => {
      const found = $findMatches(opts('colour')).matches;
      $selectMatch(found[$adjacentMatchIndex(found, 'next')]);
    }, { discrete: true });
    expect(editor.read(() => $currentMatchIndex($findMatches(opts('colour')).matches))).toBe(0);
    editor.update(() => {
      const found = $findMatches(opts('colour')).matches;
      $selectMatch(found[$adjacentMatchIndex(found, 'next')]);
    }, { discrete: true });
    expect(editor.read(() => $currentMatchIndex($findMatches(opts('colour')).matches))).toBe(1);
    editor.update(() => {
      const found = $findMatches(opts('colour')).matches;
      $selectMatch(found[$adjacentMatchIndex(found, 'previous')]);
    }, { discrete: true });
    expect(editor.read(() => $currentMatchIndex($findMatches(opts('colour')).matches))).toBe(0);
  });

  it('replaces all in one undo step, keeping the first part\'s formatting', () => {
    const editor = setup();
    let count = 0;
    editor.update(() => {
      count = $replaceMatches($findMatches(opts('colour')).matches, 'color', opts(''), null);
    }, { discrete: true });
    expect(count).toBe(5);
    expect(docText(editor)).toBe('Color report\n\nThe color is red. Color matters.\n\nNo color here? color!');
    editor.dispatchCommand(UNDO_COMMAND, undefined);
    expect(docText(editor)).toContain('The colour is red. Colour matters.');
    expect(docText(editor)).toContain('Colour report');
  });

  it('matches case and whole words when asked', () => {
    const editor = setup();
    expect(editor.read(() => $findMatches(opts('Colour', { matchCase: true })).matches.length)).toBe(2);
    expect(editor.read(() => $findMatches(opts('col', { wholeWord: true })).matches.length)).toBe(0);
  });

  it('tracks replacements when track changes is on', () => {
    const editor = setup();
    editor.update(() => {
      $replaceMatches($findMatches(opts('red')).matches, 'blue', opts(''), { author: 'Ann', date: 1 });
    }, { discrete: true });
    const json = JSON.stringify(editor.getEditorState().toJSON());
    expect(json).toContain('"type":"tracked-delete"');
    expect(json).toContain('"type":"tracked-insert"');
    // Deleted text is not found again; the new text is.
    expect(editor.read(() => $findMatches(opts('red')).matches.length)).toBe(0);
    expect(editor.read(() => $findMatches(opts('blue')).matches.length)).toBe(1);
  });

  it('goes to the next heading', () => {
    const editor = setup();
    editor.update(() => { $getRoot().getLastChildOrThrow().selectEnd(); }, { discrete: true });
    const text = editor.read(() => $goToAdjacent('heading', 'next')?.getTextContent());
    expect(text).toBe('Colour report'); // wraps around to the first
    expect(editor.read(() => $goToAdjacent('table', 'next'))).toBeNull();
  });
});
