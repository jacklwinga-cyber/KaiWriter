import { describe, it, expect } from 'vitest';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  createEditor,
  type ElementNode,
  type LexicalEditor,
  type TextNode,
  UNDO_COMMAND,
} from 'lexical';
import { registerHistory, createEmptyHistoryState } from '@lexical/history';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { autoFormatEdit, DEFAULT_AUTOFORMAT, startsSentence, type AutoFormatOptions } from '../../components/editor/autoformat/autoFormatRules';
import { registerAutoFormat } from '../../components/editor/autoformat/registerAutoFormat';
import { $changeCase, applyCase, nextCaseInCycle } from '../../components/editor/textTools/textCase';
import { $copyFormat, $pasteFormat } from '../../components/editor/textTools/formatPainter';
import { $getBlockStyle, $setBlockStyle } from '../../components/editor/paragraphStyleState';

/** Type `text` one character at a time through the rules, as the editor would. */
function typeThrough(text: string, options: AutoFormatOptions = DEFAULT_AUTOFORMAT): string {
  let out = '';
  for (const ch of text) {
    out += ch;
    const edit = autoFormatEdit(out, options);
    if (edit) out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  }
  return out;
}

describe('AutoFormat rules', () => {
  it('makes smart quotes and apostrophes', () => {
    expect(typeThrough('She said "it\'s fine" and (\'ok\')')).toBe('She said “it’s fine” and (‘ok’)');
  });

  it('makes dashes', () => {
    expect(typeThrough('Wait--what')).toBe('Wait—what');
    expect(typeThrough('pages 4 - 9 ')).toBe('Pages 4 – 9 ');
  });

  it('makes symbols', () => {
    expect(typeThrough('Acme(tm) (c) 2026... a --> b, 1/2 cup')).toBe('Acme™ © 2026… a → b, ½ cup');
  });

  it('corrects common mistakes, keeping capitals', () => {
    expect(typeThrough('Teh cat and teh dog adn ')).toBe('The cat and the dog and ');
    expect(typeThrough('so i think im right. ')).toBe('So I think I’m right. ');
  });

  it('capitalises sentences but not after abbreviations', () => {
    expect(typeThrough('hello. world! yes e.g. this and Dr. smith ')).toBe('Hello. World! Yes e.g. this and Dr. smith ');
    expect(startsSentence('')).toBe(true);
    expect(startsSentence('It ended. ')).toBe(true);
    expect(startsSentence('See fig. ')).toBe(false);
    expect(startsSentence('J. ')).toBe(false);
  });

  it('leaves addresses alone and respects switched-off options', () => {
    expect(typeThrough('see teh.example.com ')).toBe('See the.example.com '); // only the standalone word before "."
    expect(typeThrough('"teh"', { ...DEFAULT_AUTOFORMAT, smartQuotes: false, autoCorrect: false, capitalizeSentences: false })).toBe('"teh"');
  });
});

function setup(text = ''): LexicalEditor {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  editor.setRootElement(document.createElement('div'));
  registerHistory(editor, createEmptyHistoryState(), 0);
  editor.update(() => {
    const p = $createParagraphNode();
    const t = $createTextNode(text);
    p.append(t);
    $getRoot().append(p);
    t.select(text.length, text.length);
  }, { discrete: true });
  return editor;
}

const typeInEditor = (editor: LexicalEditor, text: string) => {
  for (const ch of text) {
    editor.update(() => {
      const s = $getSelection();
      if ($isRangeSelection(s)) s.insertText(ch);
    }, { discrete: true });
  }
};
const paragraphText = (editor: LexicalEditor) => editor.read(() => $getRoot().getTextContent());

describe('AutoFormat in the editor', () => {
  it('applies as you type, and Ctrl+Z brings back what was typed', () => {
    const editor = setup();
    registerAutoFormat(editor, () => DEFAULT_AUTOFORMAT, () => false);
    typeInEditor(editor, 'Say "hi');
    expect(paragraphText(editor)).toBe('Say “hi');
    typeInEditor(editor, ' teh');
    typeInEditor(editor, ' ');
    expect(paragraphText(editor)).toBe('Say “hi the ');
    editor.dispatchCommand(UNDO_COMMAND, undefined);
    expect(paragraphText(editor)).toBe('Say “hi teh ');
  });

  it('does nothing when switched off', () => {
    const editor = setup();
    registerAutoFormat(editor, () => ({ ...DEFAULT_AUTOFORMAT, smartQuotes: false }), () => false);
    typeInEditor(editor, '"x"');
    expect(paragraphText(editor)).toBe('"x"');
  });
});

describe('Change Case', () => {
  it('applies each case', () => {
    expect(applyCase('hello WORLD. again', 'sentence')).toBe('Hello world. Again');
    expect(applyCase('hello world', 'upper')).toBe('HELLO WORLD');
    expect(applyCase("don't STOP me", 'title')).toBe("Don't Stop Me");
    expect(applyCase('Hello', 'toggle')).toBe('hELLO');
    expect(applyCase('straße', 'upper')).toBe('STRAßE'); // lengths kept
  });

  it('Shift+F3 cycles lowercase → Capitalize Each Word → UPPERCASE → lowercase', () => {
    expect(nextCaseInCycle('hello world')).toBe('title');
    expect(nextCaseInCycle('Hello World')).toBe('upper');
    expect(nextCaseInCycle('HELLO WORLD')).toBe('lower');
  });

  it('changes the selection across formatting, or the word at the cursor', () => {
    const editor = setup();
    editor.update(() => {
      const p = $getRoot().getFirstChildOrThrow<ElementNode>();
      p.clear();
      const a = $createTextNode('make this ');
      const b = $createTextNode('loud').toggleFormat('bold');
      p.append(a, b, $createTextNode(' now'));
      a.select(5, 5);
      const s = $getSelection();
      if ($isRangeSelection(s)) s.focus.set(b.getKey(), 4, 'text');
      $changeCase('upper');
    }, { discrete: true });
    expect(paragraphText(editor)).toBe('make THIS LOUD now');
    editor.update(() => {
      ($getRoot().getFirstChildOrThrow<ElementNode>().getLastDescendant() as TextNode).select(2, 2);
      $changeCase('cycle');
    }, { discrete: true });
    expect(paragraphText(editor)).toBe('make THIS LOUD Now');
  });
});

describe('Format Painter', () => {
  it('copies character formatting, and paragraph formatting for whole paragraphs', () => {
    const editor = setup();
    editor.update(() => {
      const root = $getRoot();
      root.clear();
      const p1 = $createParagraphNode();
      const src = $createTextNode('Source').toggleFormat('bold').setStyle('color: #c00000');
      p1.append(src);
      p1.setFormat('center');
      $setBlockStyle(p1, 'margin-top: 12px');
      const p2 = $createParagraphNode();
      p2.append($createTextNode('plain words here'));
      const p3 = $createParagraphNode();
      p3.append($createTextNode('whole'));
      root.append(p1, p2, p3);
      src.select(1, 1);
      const copied = $copyFormat();
      if (!copied) throw new Error('nothing copied');
      // A word inside a paragraph: character formatting only.
      (p2.getFirstChildOrThrow() as TextNode).select(7, 7);
      $pasteFormat(copied);
      // A whole paragraph: paragraph formatting too.
      (p3.getFirstChildOrThrow() as TextNode).select(0, 5);
      $pasteFormat(copied);
    }, { discrete: true });
    const info = editor.read(() => $getRoot().getChildren<ElementNode>().map((p) => ({
      runs: p.getAllTextNodes().map((t) => `${t.getTextContent()}|${t.getFormat()}|${t.getStyle()}`),
      align: p.getFormatType(),
      style: $getBlockStyle(p),
    })));
    expect(info[1].runs).toEqual(['plain |0|', 'words|1|color: #c00000', ' here|0|']);
    expect(info[1].align).toBe('');
    expect(info[2]).toEqual({ runs: ['whole|1|color: #c00000'], align: 'center', style: 'margin-top: 12px' });
  });
});
