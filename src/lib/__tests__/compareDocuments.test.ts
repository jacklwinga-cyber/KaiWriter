import { describe, expect, it } from 'vitest';
import { createEditor, $getRoot, type LexicalEditor } from 'lexical';
import { EDITOR_NODES } from '../../components/editor/nodes/editorNodes';
import { $acceptChange, $getAllChanges, $rejectChange } from '../../components/editor/trackChanges';
import { compareDocuments, diffKeys } from '../compareDocuments';

const text = (t: string, format = 0) => ({ type: 'text', text: t, format, style: '', mode: 'normal', detail: 0, version: 1 });
const para = (...children: object[]) => ({ type: 'paragraph', version: 1, direction: null, format: '', indent: 0, textFormat: 0, textStyle: '', children });
const heading = (t: string) => ({ type: 'heading', tag: 'h1', version: 1, direction: null, format: '', indent: 0, children: [text(t)] });
const doc = (...children: object[]) => JSON.stringify({ root: { type: 'root', version: 1, direction: null, format: '', indent: 0, children } });

function load(content: string): LexicalEditor {
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
  editor.setEditorState(editor.parseEditorState(content));
  return editor;
}
/** Paragraph texts after accepting (or rejecting) every change. */
function resolve(content: string, how: 'accept' | 'reject'): string[] {
  const editor = load(content);
  editor.update(() => $getAllChanges().forEach(how === 'accept' ? $acceptChange : $rejectChange), { discrete: true });
  return editor.getEditorState().read(() => $getRoot().getChildren().map((c) => c.getTextContent()));
}
const formats = (content: string, how: 'accept' | 'reject') => {
  const editor = load(content);
  editor.update(() => $getAllChanges().forEach(how === 'accept' ? $acceptChange : $rejectChange), { discrete: true });
  return JSON.stringify(editor.getEditorState().toJSON()).match(/"format":1/g)?.length ?? 0;
};

const ME = { author: 'Reviewer', date: 5 };

describe('compare documents', () => {
  it('diffs key lists', () => {
    const ops = diffKeys(['a', 'b', 'c'], ['a', 'x', 'c']).map((o) => o.op).join();
    expect(ops).toBe('eq,del,ins,eq');
  });

  it('shows changed words as tracked changes; accept gives the revision, reject the original', () => {
    const original = doc(heading('Report'), para(text('The quick brown fox jumps.')), para(text('Goodbye.')));
    const revised = doc(heading('Report'), para(text('The slow brown fox leaps over.')), para(text('New paragraph here.')), para(text('Goodbye.')));
    const result = compareDocuments(original, revised, ME);
    expect(result.changes).toBeGreaterThan(0);
    expect(result.content).toContain('"author":"Reviewer"');
    expect(resolve(result.content, 'accept')).toEqual(['Report', 'The slow brown fox leaps over.', 'New paragraph here.', 'Goodbye.']);
    expect(resolve(result.content, 'reject')).toEqual(['Report', 'The quick brown fox jumps.', 'Goodbye.']);
  });

  it('shows a removed paragraph as a deletion that accepts away cleanly', () => {
    const original = doc(heading('Title'), para(text('Remove me entirely please.')), para(text('Stays.')));
    const revised = doc(heading('Title'), para(text('Stays.')));
    const result = compareDocuments(original, revised, ME);
    expect(resolve(result.content, 'accept')).toEqual(['Title', 'Stays.']);
    expect(resolve(result.content, 'reject')).toEqual(['Title', 'Remove me entirely please.', 'Stays.']);
    // The heading keeps its type after the deleted paragraph goes.
    const editor = load(result.content);
    editor.update(() => $getAllChanges().forEach($acceptChange), { discrete: true });
    expect(editor.getEditorState().read(() => $getRoot().getChildren().map((c) => c.getType()))).toEqual(['heading', 'paragraph']);
  });

  it('records formatting differences', () => {
    const original = doc(para(text('Make '), text('this'), text(' bold')));
    const revised = doc(para(text('Make '), text('this', 1), text(' bold')));
    const result = compareDocuments(original, revised, ME);
    expect(result.content).toContain('"type":"tracked-format"');
    expect(formats(result.content, 'accept')).toBe(1);
    expect(formats(result.content, 'reject')).toBe(0);
  });

  it('identical documents have no changes', () => {
    const same = doc(para(text('Nothing changed.')));
    expect(compareDocuments(same, same, ME).changes).toBe(0);
  });

  it('notes table changes it cannot track', () => {
    const table = (rows: number) => ({ type: 'table', version: 1, children: Array.from({ length: rows }, () => ({ type: 'tablerow', version: 1, children: [{ type: 'tablecell', version: 1, headerState: 0, children: [para(text('cell'))] }] })) });
    const result = compareDocuments(doc(table(1)), doc(table(2)), ME);
    expect(result.notices.join()).toMatch(/table/);
  });
});

describe('combine documents', () => {
  it('keeps this document’s pending changes and adds the other copy’s', () => {
    const mine = doc(para(text('Hello '), { type: 'tracked-insert', version: 1, author: 'Me', date: 1, direction: null, format: '', indent: 0, children: [text('dear ')] }, text('world.')));
    const theirs = doc(para(text('Hello world, again.')));
    const result = compareDocuments(mine, theirs, { ...ME, mode: 'combine' });
    expect(result.content).toContain('"author":"Me"');
    expect(result.content).toContain('"author":"Reviewer"');
    expect(resolve(result.content, 'accept')).toEqual(['Hello dear world, again.']);
    expect(resolve(result.content, 'reject')).toEqual(['Hello world.']);
  });
  it('keeps this document’s pending deletion when the other copy still has the text', () => {
    const mine = doc(para(text('Keep '), { type: 'tracked-delete', version: 1, author: 'Me', date: 1, direction: null, format: '', indent: 0, children: [text('old ')] }, text('words.')));
    const theirs = doc(para(text('Keep old words here.')));
    const result = compareDocuments(mine, theirs, { ...ME, mode: 'combine' });
    expect(resolve(result.content, 'accept')).toEqual(['Keep words here.']);
    expect(resolve(result.content, 'reject')).toEqual(['Keep old words.']);
  });
});

describe('compare lists', () => {
  it('compares list items word by word', () => {
    const item = (t: string, value: number) => ({ type: 'listitem', value, version: 1, direction: null, format: '', indent: 0, children: [text(t)] });
    const list = (...items: object[]) => ({ type: 'list', listType: 'bullet', start: 1, tag: 'ul', version: 1, direction: null, format: '', indent: 0, children: items });
    const result = compareDocuments(doc(list(item('Apples and pears', 1), item('Bread', 2))), doc(list(item('Apples and plums', 1), item('Bread', 2), item('Milk', 3))), ME);
    const editor = load(result.content);
    editor.update(() => $getAllChanges().forEach($acceptChange), { discrete: true });
    expect(editor.getEditorState().read(() => $getRoot().getTextContent().split(/\n+/))).toEqual(['Apples and plums', 'Bread', 'Milk']);
    const rejected = load(result.content);
    rejected.update(() => $getAllChanges().forEach($rejectChange), { discrete: true });
    expect(rejected.getEditorState().read(() => $getRoot().getTextContent().split(/\n+/))).toEqual(['Apples and pears', 'Bread']);
  });
});
