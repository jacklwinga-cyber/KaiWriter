import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WordSuggestionsPanel } from '../WordSuggestionsPanel';
import { saveWritingPreferences } from '../../../../lib/writingPreferences';
import { suggestWords } from '../../../../lib/wordSuggestions';

const mockFetch = vi.fn(async (url: string) => {
  if (url === '/lexicon/catalog/s.tsv') return new Response('sweeten\t40\t24\nsweetener\t40\t24\nsweeteners\t40\t24\n');
  if (url === '/lexicon/catalog/c.tsv') return new Response('color\t35\t16\ncolour\t35\t8\n');
  if (url === '/lexicon/catalog/t.tsv') return new Response('to\t35\t24\n');
  if (url === '/lexicon/catalog/k.tsv') return new Response('know\t35\t24\n');
  if (url === '/lexicon/catalog/p.tsv') return new Response('', { status: 503 });
  return new Response('');
});
beforeEach(() => { vi.stubGlobal('fetch', mockFetch); saveWritingPreferences({ autoCorrect: true, words: ['SweetenerPlus'] }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); mockFetch.mockClear(); });

describe('local word suggestions in the thesaurus', () => {
  it('keeps the fully typed singular and approved personal words, and does not replace automatically', async () => {
    const onLookup = vi.fn(), onReplace = vi.fn();
    render(<WordSuggestionsPanel initialPrefix="sweetener" language="en-GB" onLookup={onLookup} onReplace={onReplace} />);
    fireEvent.click(screen.getByText('Word suggestions'));
    fireEvent.click(screen.getByText('Find suggestions'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Look up sweetener' })).toBeTruthy());
    const buttons = screen.getAllByRole('button', { name: /^Look up / });
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual(['Look up sweetener', 'Look up SweetenerPlus', 'Look up sweeteners']);
    expect(onReplace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Use SweetenerPlus' }));
    expect(onReplace).toHaveBeenCalledWith('SweetenerPlus');
    fireEvent.change(screen.getByLabelText('Word beginning'), { target: { value: 'sweeten' } });
    expect(screen.queryByRole('button', { name: 'Use SweetenerPlus' })).toBeNull();
    expect(mockFetch.mock.calls.map(call => call[0])).toEqual(['/lexicon/catalog/s.tsv']);
  });
  it('offers next words as reference only when there is no prefix to replace', async () => {
    const onLookup = vi.fn(), onReplace = vi.fn();
    render(<WordSuggestionsPanel initialPrefix="" language="en-GB" onLookup={onLookup} onReplace={onReplace} />);
    fireEvent.click(screen.getByText('Word suggestions'));
    fireEvent.change(screen.getByLabelText('Previous word(s)'), { target: { value: 'according' } });
    fireEvent.click(screen.getByText('Find suggestions'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Look up to' })).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Use to' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Look up to' }));
    expect(onLookup).toHaveBeenCalledWith('to');
    expect(onReplace).not.toHaveBeenCalled();
    expect(mockFetch.mock.calls.every(call => /^\/lexicon\/catalog\/[a-z]\.tsv$/.test(call[0]))).toBe(true);
  });
  it('respects the active UK/US language and exact-word option', async () => {
    const gb = await suggestWords('colo', '', 'en-GB', []);
    const us = await suggestWords('colo', '', 'en-US', []);
    expect(gb.words.map(w => w.word)).toEqual(['colour','colourisations']);
    expect(us.words.map(w => w.word)).toEqual(['color','colorizations']);
  });
  it('shows personal words when the dictionary is unavailable, without linking document text to a request', async () => {
    const result = await suggestWords('prov', '', 'en-GB', ['ProvenName']);
    expect(result).toEqual({ words: [{ word: 'ProvenName', personal: true }], dictionaryUnavailable: true });
    expect(mockFetch.mock.calls.map(call => call[0])).toEqual(['/lexicon/catalog/p.tsv']);
    await expect(suggestWords('prov', 'https://example.com', 'en-GB', [])).rejects.toThrow();
  });
});

it('learns only successful explicit Use actions and reoffers the selected singular', async()=>{
  const {loadCorrectionMemory}=await import('../../../../lib/correctionMemory');
  const onReplace=vi.fn(()=>true);
  render(<WordSuggestionsPanel initialPrefix="sweeten" language="en-GB" onLookup={vi.fn()} onReplace={onReplace}/>);
  fireEvent.click(screen.getByText('Find suggestions'));
  const use=await screen.findByRole('button',{name:'Use sweetener'});
  expect(loadCorrectionMemory().completions).toBeUndefined();
  fireEvent.click(use);
  expect(onReplace).toHaveBeenCalledWith('sweetener');
  expect(loadCorrectionMemory().completions?.[0].word).toBe('sweetener');
  const found=await suggestWords('swee','','en-GB',[]);
  expect(found.words[0]).toEqual({word:'sweetener',personal:false,learned:true});
  const pack=await suggestWords('profe','','en-GB',[],['ProfessionalTerm']);
  expect(pack.words[0]).toEqual({word:'ProfessionalTerm',personal:false,source:'pack'});
});

it('supports a longer preceding phrase and rejects context across a line',async()=>{
  const result=await suggestWords('','please let me','en-GB',[]);
  expect(result.words[0]?.word).toBe('know');
  await expect(suggestWords('','please\nlet me','en-GB',[])).rejects.toThrow();
  await expect(suggestWords('','one two three four five','en-GB',[])).rejects.toThrow();
});

it('reoffers an accepted singular spelling correction in the actual completion path',async()=>{
  const {rememberChoice,setLearning}=await import('../../../../lib/correctionMemory');
  rememberChoice('sweetner','sweetener',1);
  const result=await suggestWords('swee','','en-GB',[]);
  expect(result.words[0]).toEqual({word:'sweetener',personal:false,learned:true});
  rememberChoice('colur','colour',2);
  const us=await suggestWords('colo','','en-US',[]);
  expect(us.words.map(w=>w.word)).toEqual(['color','colorizations']);
  setLearning(false);
  expect((await suggestWords('swee','','en-GB',[])).words.some(w=>w.learned)).toBe(false);
});

it('accepts explicit gap editing and invalidates stale suggestions without sending prose',async()=>{
  const onReplace=vi.fn();
  render(<WordSuggestionsPanel initialPrefix="" language="en-GB" onLookup={vi.fn()} onReplace={onReplace}/>);
  fireEvent.change(screen.getByLabelText('Previous word(s)'),{target:{value:'according'}});
  fireEvent.change(screen.getByLabelText('Following word (optional)'),{target:{value:'the'}});
  fireEvent.click(screen.getByText('Find suggestions'));
  await screen.findByRole('button',{name:'Look up to'});
  expect(onReplace).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Following word (optional)'),{target:{value:'the report'}});
  expect(screen.queryByRole('button',{name:'Look up to'})).toBeNull();
  fireEvent.click(screen.getByText('Find suggestions'));
  await screen.findByText('Enter one following word and valid preceding words for gap suggestions.');
  expect(mockFetch.mock.calls.every(call=>/^\/lexicon\/catalog\/[a-z]\.tsv$/.test(call[0]))).toBe(true);
});

it('explicitly remembers a fully typed singular without replacing it',async()=>{
 const {loadCorrectionMemory}=await import('../../../../lib/correctionMemory');
 const onReplace=vi.fn();
 render(<WordSuggestionsPanel initialPrefix="sweetener" language="en-GB" onLookup={vi.fn()} onReplace={onReplace}/>);
 fireEvent.click(screen.getByText('Find suggestions'));
 fireEvent.click(await screen.findByRole('button',{name:'Remember sweetener'}));
 expect(onReplace).not.toHaveBeenCalled();
 expect(loadCorrectionMemory().completions?.[0]?.word).toBe('sweetener');
 expect(await screen.findByText('Remembered locally for future suggestions.')).toBeTruthy();
});
