/**
 * The reference index of an editor (note, caption and bookmark numbers and
 * texts, heading texts) kept up to date, and where each page is, so numbers,
 * cross-references and the table of contents can show them.
 */
import { useSyncExternalStore } from 'react';
import type { LexicalEditor, NodeKey } from 'lexical';
import { emptyIndex, indexDocument, type CrossRefKind, type ReferenceIndex } from '../../../lib/references';

export interface EditorReferenceIndex extends ReferenceIndex {
  /** Node of each target, as "kind:id". */
  keys: Map<string, NodeKey>;
  /** Changes whenever the index does (cheap comparison). */
  signature: string;
}

interface Store {
  index: EditorReferenceIndex;
  listeners: Set<() => void>;
}

const EMPTY: EditorReferenceIndex = { ...emptyIndex(), keys: new Map(), signature: '' };
const stores = new WeakMap<LexicalEditor, Store>();

function storeOf(editor: LexicalEditor): Store {
  let s = stores.get(editor);
  if (!s) { s = { index: EMPTY, listeners: new Set() }; stores.set(editor, s); }
  return s;
}

export function getReferenceIndex(editor: LexicalEditor): EditorReferenceIndex {
  const index = storeOf(editor).index;
  if (index !== EMPTY) return index;
  // An editor without the References plugin (conversion, export): number from its saved state.
  try {
    return { ...indexDocument(editor.getEditorState().toJSON().root as never), keys: new Map(), signature: '' };
  } catch {
    return EMPTY;
  }
}

export function setReferenceIndex(editor: LexicalEditor, index: EditorReferenceIndex): void {
  const s = storeOf(editor);
  if (s.index.signature === index.signature) return;
  s.index = index;
  s.listeners.forEach((l) => l());
}

export function useReferenceIndex(editor: LexicalEditor): EditorReferenceIndex {
  const s = storeOf(editor);
  return useSyncExternalStore(
    (cb) => { s.listeners.add(cb); return () => { s.listeners.delete(cb); }; },
    () => s.index,
    () => s.index,
  );
}

export const targetKey = (kind: CrossRefKind, id: string) => `${kind}:${id}`;

// ── Pages ───────────────────────────────────────────────────────────────────

/** The page number shown on the page an element is on ("3", "iv"), or null if unknown. */
type PageLocator = (el: Element) => string | null;

const locators = new WeakMap<LexicalEditor, PageLocator>();
const pageListeners = new WeakMap<LexicalEditor, Set<() => void>>();
const pageVersions = new WeakMap<LexicalEditor, number>();

/** Set by the page layout whenever pages are re-flowed. */
export function setPageLocator(editor: LexicalEditor, locate: PageLocator | null): void {
  if (locate) locators.set(editor, locate);
  else locators.delete(editor);
  pageVersions.set(editor, (pageVersions.get(editor) ?? 0) + 1);
  pageListeners.get(editor)?.forEach((l) => l());
}

export function pageOfElement(editor: LexicalEditor, el: Element | null): string | null {
  if (!el) return null;
  return locators.get(editor)?.(el) ?? null;
}

/** Re-renders when pages are re-flowed. */
export function usePageVersion(editor: LexicalEditor): number {
  let set = pageListeners.get(editor);
  if (!set) { set = new Set(); pageListeners.set(editor, set); }
  const listeners = set;
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => pageVersions.get(editor) ?? 0,
    () => 0,
  );
}
