import { describe, expect, it } from 'vitest';
import type { LexicalEditor } from 'lexical';
import { focusThen } from '../../components/editor/focusThen';

describe('focusThen', () => {
  it('runs the action once even when the editor calls the focus callback twice', () => {
    const editor = { focus: (cb: () => void) => { cb(); cb(); } } as unknown as LexicalEditor;
    let runs = 0;
    focusThen(editor, () => { runs++; });
    expect(runs).toBe(1);
  });
});
