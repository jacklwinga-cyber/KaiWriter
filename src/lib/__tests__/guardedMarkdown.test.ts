import { describe, it, expect } from 'vitest';
import { BOLD_STAR, HEADING, ITALIC_UNDERSCORE, LINK, ORDERED_LIST, UNORDERED_LIST } from '@lexical/markdown';
import { mightTransform } from '../../components/editor/autoformat/guardedMarkdownShortcuts';

const T = [HEADING, UNORDERED_LIST, ORDERED_LIST, BOLD_STAR, ITALIC_UNDERSCORE, LINK];

describe('mightTransform', () => {
  it('is false for ordinary typing', () => {
    for (const s of ['H', 'Hello', 'Hello world ', 'a * b', 'snake_case', 'Total (net)']) expect(mightTransform(s, T)).toBe(false);
  });
  it('is false after the shortcut point in a paragraph that starts with literal Markdown', () => {
    // e.g. "# " typed, the heading conversion undone, then typing carries on
    for (const s of ['# T', '# Title', '# Title goes on ', '1. item', '1. item and more ', '- a', '- a b ']) expect(mightTransform(s, T)).toBe(false);
  });
  it('is true where a shortcut can apply', () => {
    for (const s of ['# ', '## ', '- ', '1. ', 'some **bold**', 'an _idea_', 'see [site](https://example.com)']) expect(mightTransform(s, T)).toBe(true);
  });
});
