import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DictionaryConnectPanel } from '../DictionaryConnectPanel';
import { GLOSSARY_STORAGE_KEY, readLocalGlossaries } from '../../../../lib/localDictionaryGlossaries';
const sample = {format:'kailexicon-glossary',schema:1,id:'my-notes',title:'Trade notes',author:'Example author',rights:'original',rightsNote:'I wrote these entries.',entries:[{term:'project handover',definition:'Our final document delivery.'}]};
afterEach(()=>{cleanup();localStorage.removeItem(GLOSSARY_STORAGE_KEY);});
describe('Dictionary Connect panel',()=>{
  it('requires consent, persists local add-ons, and removes them without document edits',async()=>{
    const ui=render(<DictionaryConnectPanel query="project handover"/>);
    const input=screen.getByLabelText('Import glossary JSON') as HTMLInputElement;
    expect(input.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(input.disabled).toBe(false);
    const file=new File([JSON.stringify(sample)],'notes.json',{type:'application/json'});
    Object.defineProperty(file,'text',{value:async()=>JSON.stringify(sample)});
    fireEvent.change(input,{target:{files:[file]}});
    await waitFor(()=>expect(screen.getByText('Our final document delivery.')).toBeTruthy());
    expect(readLocalGlossaries(localStorage)).toHaveLength(1);
    ui.unmount();
    render(<DictionaryConnectPanel query="project handover"/>);
    expect(screen.getByText('Our final document delivery.')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Remove Trade notes'));
    expect(screen.queryByText('Our final document delivery.')).toBeNull();
    expect(readLocalGlossaries(localStorage)).toEqual([]);
  });
  it('uses static external URLs without document terms or referer',()=>{
    render(<DictionaryConnectPanel query="secret document"/>);
    const link=screen.getByText('Merriam-Webster').closest('a');
    expect(link?.getAttribute('href')).toBe('https://www.merriam-webster.com/');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.getAttribute('referrerpolicy')).toBe('no-referrer');
  });
  it('does not overwrite corrupt local data',()=>{
    localStorage.setItem(GLOSSARY_STORAGE_KEY,'corrupt');
    render(<DictionaryConnectPanel query="project handover"/>);
    expect((screen.getByLabelText('Import glossary JSON') as HTMLInputElement).disabled).toBe(true);
    expect(localStorage.getItem(GLOSSARY_STORAGE_KEY)).toBe('corrupt');
  });
});
