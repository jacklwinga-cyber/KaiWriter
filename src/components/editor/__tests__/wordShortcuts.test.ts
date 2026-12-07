import { describe, expect, it } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor, type ParagraphNode, type TextNode } from 'lexical';
import { EDITOR_NODES } from '../nodes/editorNodes';
import { $setLineSpacing, $toggleAlignment } from '../shortcuts/paragraphShortcuts';
import { $getBlockStyle } from '../paragraphStyleState';
import { SHORTCUTS, shortcutKeysFor } from '../shortcuts/shortcutList';

function setup() {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  editor.update(() => {
    const root = $getRoot();
    for (const t of ['One', 'Two']) root.append($createParagraphNode().append($createTextNode(t)));
    // Select across both paragraphs.
    const first = root.getFirstChild<ParagraphNode>()!.getFirstChild<TextNode>()!;
    const last = root.getLastChild<ParagraphNode>()!.getFirstChild<TextNode>()!;
    first.select(0, 0).focus.set(last.getKey(), 3, 'text');
  }, { discrete: true });
  return editor;
}
const formats = (editor: ReturnType<typeof setup>) => editor.getEditorState().read(() => $getRoot().getChildren().map((p) => (p as ParagraphNode).getFormatType()));

describe('Word paragraph shortcuts', () => {
  it('Ctrl+E centres every selected paragraph, and again returns them to the left', () => {
    const editor = setup();
    editor.update(() => $toggleAlignment('center'), { discrete: true });
    expect(formats(editor)).toEqual(['center', 'center']);
    editor.update(() => $toggleAlignment('center'), { discrete: true });
    expect(formats(editor)).toEqual(['left', 'left']);
    editor.update(() => $toggleAlignment('justify'), { discrete: true });
    expect(formats(editor)).toEqual(['justify', 'justify']);
  });

  it('Ctrl+1/2/5 set line spacing, keeping other paragraph formatting', () => {
    const editor = setup();
    editor.update(() => $setLineSpacing(2), { discrete: true });
    editor.update(() => $setLineSpacing(1.5), { discrete: true });
    const styles = editor.getEditorState().read(() => $getRoot().getChildren().map((p) => $getBlockStyle(p as ParagraphNode)));
    expect(styles).toEqual(['line-height: 1.5', 'line-height: 1.5']);
  });

  it('lists every shortcut once, with Mac keys', () => {
    const keys = SHORTCUTS.map((s) => s.keys);
    expect(new Set(keys).size).toBe(keys.length);
    expect(shortcutKeysFor(SHORTCUTS.find((s) => s.label === 'Heading 1')!, true)).toBe('Cmd+Option+1');
    expect(shortcutKeysFor(SHORTCUTS.find((s) => s.label === 'Redo')!, true)).toBe('Cmd+Shift+Z');
    expect(shortcutKeysFor(SHORTCUTS.find((s) => s.label === 'Center')!, false)).toBe('Ctrl+E');
  });
});

describe('Tell me matching', () => {
  const a = { label: 'Insert page break', keywords: 'new page', run: () => {} };
  it('matches word starts in any order, from the label or keywords', async () => {
    const { matchesQuery } = await import('../shortcuts/tellMeState');
    expect(matchesQuery(a, 'page br')).toBe(true);
    expect(matchesQuery(a, 'new')).toBe(true);
    expect(matchesQuery(a, 'BREAK insert')).toBe(true);
    expect(matchesQuery(a, 'reak')).toBe(false);
    expect(matchesQuery(a, 'table')).toBe(false);
  });
});

describe('openableUrl (context menu "Open link")', async () => {
  const { openableUrl } = await import('../links/openableUrl');
  it('opens web, mail and phone links only', () => {
    expect(openableUrl(' https://example.com ')).toBe('https://example.com');
    expect(openableUrl('mailto:a@b.c')).toBe('mailto:a@b.c');
    expect(openableUrl('tel:+123')).toBe('tel:+123');
    expect(openableUrl('javascript:alert(1)')).toBeNull();
    expect(openableUrl('JaVaScRiPt:alert(1)')).toBeNull();
    expect(openableUrl('data:text/html,x')).toBeNull();
    expect(openableUrl('#heading')).toBeNull();
  });
});

describe('Remove link on a typed address', async () => {
  const { $createAutoLinkNode, $isAutoLinkNode } = await import('@lexical/link');
  const { $linkAt, $removeLink } = await import('../links/linkActions');
  it('marks the auto-link unlinked so it is not linked again', () => {
    const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    editor.update(() => {
      const p = $createParagraphNode();
      const link = $createAutoLinkNode('https://example.com');
      const text = $createTextNode('https://example.com');
      link.append(text);
      p.append(link);
      $getRoot().append(p);
      text.select(3, 3);
      expect($linkAt(text)).not.toBeNull();
      expect($removeLink()).toBe(true);
      expect($isAutoLinkNode(link) && link.getIsUnlinked()).toBe(true);
      expect($linkAt(text)).toBeNull();
    }, { discrete: true });
  });
});
