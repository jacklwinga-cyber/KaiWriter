import {afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {TemplateWizardModal} from '../../components/templates/TemplateWizardModal';
import {getTemplateById} from '../../data/templates';
import {saveBusinessLibrary} from '../businessLibrary';
afterEach(()=>{cleanup();localStorage.clear();});
describe('template creation failures',()=>{
 it('prefills saved profile fields on the initial open and keeps answers after a failed save',async()=>{
  saveBusinessLibrary({businessName:'Example Studio',yourName:'Example Writer',email:'writer@example.test',brand:{},clients:[],sections:[],templates:[]});
  const onComplete=vi.fn(async()=>{throw new Error('Disk full');});
  render(<TemplateWizardModal isOpen template={getTemplateById('proposal')!} onClose={()=>{}} onSkip={()=>{}} onComplete={onComplete}/>);
  expect(screen.getByDisplayValue('Example Studio')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:/Create document/}));
  expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.getByText('Disk full')).toBeTruthy();expect(screen.getByDisplayValue('Example Studio')).toBeTruthy();
  await waitFor(()=>expect(screen.getByRole('button',{name:/Create document/}).hasAttribute('disabled')).toBe(false));
 });
});
