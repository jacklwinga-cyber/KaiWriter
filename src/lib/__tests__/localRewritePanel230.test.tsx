import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createEditor, $createParagraphNode, $createTextNode, $getRoot } from 'lexical';
import { RewritePanel } from '../../components/editor/plugins/RewritePanel';
import { getPlainTextFromEditor } from '../plainTextMap';
import { disconnectAnthropicKey } from '../aiRewrite';
import { disconnectOpenAIKey } from '../aiRewriteOpenAI';
const editor=createEditor({namespace:'local-rewrite-test',onError:e=>{throw e;}});
vi.mock('@lexical/react/LexicalComposerContext',()=>({useLexicalComposerContext:()=>[editor]}));
const write=(value:string)=>editor.update(()=>{
  const node=$createTextNode(value);
  $getRoot().clear().append($createParagraphNode().append(node));node.select(0,value.length);
},{discrete:true});
beforeEach(()=>{disconnectAnthropicKey();disconnectOpenAIKey();write('In order to help, please get in touch with us.');});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('defaults to local, requests no network and previews before replacing',async()=>{
  const fetch=vi.fn(()=>{throw new Error('unexpected network request');});
  vi.stubGlobal('fetch',fetch);
  render(<RewritePanel languageCode="en-GB"/>);
  expect((screen.getByRole('radio',{name:/KaiProofread/}) as HTMLInputElement).checked).toBe(true);
  expect(screen.queryByText('Expand',{exact:true})).toBeNull();
  await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Improve'}));});
  expect(screen.getByLabelText('Rewrite preview')).toBeTruthy();
  expect(getPlainTextFromEditor(editor)).toBe('In order to help, please get in touch with us.\n');
  await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Replace'}));});
  expect(getPlainTextFromEditor(editor)).toBe('To help, please contact us.\n');
  expect(fetch).not.toHaveBeenCalled();
});
it('retains external key setup as an explicit separate choice and discards local previews when switching',async()=>{
  render(<RewritePanel languageCode="en-GB"/>);
  await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Improve'}));});
  fireEvent.click(screen.getByRole('radio',{name:/Claude, by Anthropic/}));
  expect(screen.getByLabelText('AI rewriting setup')).toBeTruthy();
  expect(screen.queryByLabelText('Rewrite preview')).toBeNull();
  expect(screen.getByRole('button',{name:/Use this key/})).toBeTruthy();
  fireEvent.click(screen.getByRole('radio',{name:/KaiProofread/}));
  expect(screen.getByRole('button',{name:'Improve'})).toBeTruthy();
});
it('does not apply an obsolete local rewrite preview',async()=>{
  render(<RewritePanel languageCode="en-GB"/>);
  await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Improve'}));});
  act(()=>write('A different document.'));
  await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Replace'}));});
  expect(screen.getByRole('alert').textContent).toContain('changed');
  expect(getPlainTextFromEditor(editor)).toBe('A different document.\n');
});
