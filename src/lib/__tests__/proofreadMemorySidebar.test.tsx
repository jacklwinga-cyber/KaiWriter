import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createEditor, $createParagraphNode, $createTextNode, $getRoot } from 'lexical';
import { WritingAssistSidebarPlugin } from '../../components/editor/plugins/WritingAssistSidebarPlugin';
import { loadCorrectionMemory, setLearning } from '../correctionMemory';
import { getPlainTextFromEditor } from '../plainTextMap';
import type { WritingIssue } from '../writingAssist';

const editor = createEditor({ namespace: 'proofread-memory', onError: e => { throw e; } });
vi.mock('@lexical/react/LexicalComposerContext', () => ({ useLexicalComposerContext: () => [editor] }));
vi.mock('../../contexts/useAuth', () => ({ useAuth: () => ({ accessToken: null }) }));
vi.mock('../../contexts/useEditorPreferences', () => ({ useEditorPreferences: () => ({ languageToolCode: 'en-GB' }) }));
vi.mock('../../components/editor/plugins/WritingTools', () => ({ WritingTools: () => null }));
vi.mock('../../components/editor/plugins/RewritePanel', () => ({ RewritePanel: () => null }));
vi.mock('../writingAssist', async importOriginal => {
  const actual = await importOriginal<typeof import('../writingAssist')>();
  return { ...actual, analyzeWriting: async (text: string): Promise<WritingIssue[]> => [...text.matchAll(/\bdat\b/g)].map((m, i) => ({
    id: `test-${i}`, kind: 'spelling', message: 'Possible spelling error.', context: text,
    offset: m.index!, length: 3, original: 'dat', suggestions: ['data', 'date'], source: 'local', rule: 'spelling',
  })) };
});
const write = (text: string) => editor.update(() => $getRoot().clear().append($createParagraphNode().append($createTextNode(text))), { discrete: true });
const cards = () => screen.getAllByRole('article');
const choices = (card: HTMLElement) => within(card).getAllByRole('button').filter(b => ['data', 'date'].includes(b.textContent ?? '')).map(b => b.textContent);

beforeEach(() => { localStorage.clear(); write('First dat. Second dat.'); });
afterEach(cleanup);

describe('Review & Proofread shares local correction memory', () => {
  it('learns only after a successful manual correction, then ranks the other occurrence first', async () => {
    render(<WritingAssistSidebarPlugin autoRun />);
    await screen.findAllByRole('article');
    expect(choices(cards()[0])).toEqual(['data', 'date']);
    expect(loadCorrectionMemory().choices).toEqual([]);
    await act(async () => { fireEvent.click(within(cards()[0]).getByRole('button', { name: 'date' })); });
    expect(getPlainTextFromEditor(editor)).toBe('First date. Second dat.\n');
    expect(loadCorrectionMemory().choices).toMatchObject([{ typo: 'dat', word: 'date', times: 1 }]);
    expect(choices(cards()[0])).toEqual(['date', 'data']);
    act(() => setLearning(false));
    expect(choices(cards()[0])).toEqual(['data', 'date']);
  });
  it('does not learn from a stale issue', async () => {
    render(<WritingAssistSidebarPlugin autoRun />);
    await screen.findAllByRole('article');
    write('A different document.');
    fireEvent.click(within(cards()[0]).getByRole('button', { name: 'date' }));
    expect(loadCorrectionMemory().choices).toEqual([]);
    expect(getPlainTextFromEditor(editor)).toBe('A different document.\n');
    expect(screen.getByRole('alert').textContent).toContain('out of date');
  });
});
