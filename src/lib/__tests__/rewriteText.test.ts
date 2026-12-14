import { describe, expect, it } from 'vitest';
import { fromRewriteText, toRewriteText } from '../design/rewriteText';

describe('design text and the rewrite engine', () => {
  it('turns lines into paragraphs and back, dropping empty lines', () => {
    expect(toRewriteText('Line one\n\n  Line two  \nLine three')).toBe('Line one\n\nLine two\n\nLine three');
    expect(fromRewriteText('Line one\n\nLine two\nwrapped\r\n\r\nLine three')).toBe('Line one\nLine two wrapped\nLine three');
    expect(fromRewriteText(toRewriteText('Single line'))).toBe('Single line');
  });
});
