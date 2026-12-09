/** Opens Review ▸ Word Count (also Ctrl+Shift+G, or clicking the word count in the status bar). */
export const OPEN_WORD_COUNT_EVENT = 'kaiwriter-open-word-count';
export const openWordCount = () => window.dispatchEvent(new Event(OPEN_WORD_COUNT_EVENT));
