import { describe, expect, it } from 'vitest';
import { $createNodeSelection, $createParagraphNode, $getRoot, $getSelection, $isNodeSelection, $setSelection, createEditor, type NodeKey } from 'lexical';
import { EDITOR_NODES } from '../editorNodes';
import { $createImageNode, $isImageNode, ImageNode, normalizePictureLink } from '../ImageNode';
import { $groupKeys, $groupPictures, $movingKeys, $selectedPictureKeys, $ungroupPictures } from '../pictureGroup';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';

function setup(count: number) {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  const keys: NodeKey[] = [];
  editor.update(() => {
    const p = $createParagraphNode();
    for (let i = 0; i < count; i++) { const n = $createImageNode({ src: PNG, altText: `p${i}`, width: 100, height: 80 }); p.append(n); keys.push(n.getKey()); }
    $getRoot().append(p);
  }, { discrete: true });
  return { editor, keys };
}

describe('picture groups', () => {
  it('groups selected pictures so they select and move together, and ungroups them', () => {
    const { editor, keys } = setup(3);
    editor.update(() => { expect($groupPictures([keys[0], keys[1]])).toBe(2); }, { discrete: true });
    editor.read(() => {
      expect($groupKeys(keys[0])).toEqual([keys[0], keys[1]]);
      expect($groupKeys(keys[2])).toEqual([keys[2]]);
      const sel = $getSelection();
      expect($isNodeSelection(sel) && sel.getNodes().map((n) => n.getKey()).sort()).toEqual([keys[0], keys[1]].sort());
      expect($movingKeys(keys[1]).sort()).toEqual([keys[0], keys[1]].sort());
    });
    editor.update(() => { $ungroupPictures(keys[0]); }, { discrete: true });
    editor.read(() => expect($groupKeys(keys[0])).toEqual([keys[0]]));
  });

  it('needs two pictures to make a group', () => {
    const { editor, keys } = setup(2);
    editor.update(() => { expect($groupPictures([keys[0]])).toBe(0); }, { discrete: true });
    editor.read(() => { const n = editor.getEditorState()._nodeMap.get(keys[0]); expect($isImageNode(n) && n.getGroup()).toBe(''); });
  });

  it('counts whole groups as selected when one member is picked', () => {
    const { editor, keys } = setup(3);
    editor.update(() => { $groupPictures([keys[1], keys[2]]); const sel = $createNodeSelection(); sel.add(keys[0]); sel.add(keys[1]); $setSelection(sel); }, { discrete: true });
    editor.read(() => expect($selectedPictureKeys().sort()).toEqual([...keys].sort()));
  });

  it('keeps the group and link when the document is saved and opened again', () => {
    const { editor, keys } = setup(2);
    editor.update(() => { $groupPictures(keys); const n = editor.getEditorState()._nodeMap.get(keys[0]); if ($isImageNode(n)) n.getWritable().setLink('https://example.com/job'); }, { discrete: true });
    const json = editor.getEditorState().toJSON();
    const again = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    again.setEditorState(again.parseEditorState(json));
    again.read(() => {
      const pics = ($getRoot().getFirstChildOrThrow() as unknown as { getChildren: () => ImageNode[] }).getChildren();
      expect(pics[0].getLink()).toBe('https://example.com/job');
      expect(pics[0].getGroup()).not.toBe('');
      expect(pics[0].getGroup()).toBe(pics[1].getGroup());
    });
  });
});

describe('picture links', () => {
  it('keeps only web, email and phone links', () => {
    expect(normalizePictureLink('https://example.com')).toBe('https://example.com');
    expect(normalizePictureLink('mailto:a@b.co')).toBe('mailto:a@b.co');
    expect(normalizePictureLink('javascript:alert(1)')).toBe('');
    expect(normalizePictureLink('data:text/html,x')).toBe('');
    expect(normalizePictureLink(42)).toBe('');
  });
});
