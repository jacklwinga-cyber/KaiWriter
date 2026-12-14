import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor} from '@testing-library/react';
import {SignatureModal} from '../../components/ui/SignatureModal';
import {saveSignature,listSignatures,removeSignature} from '../signatureStore';
import {setStorageOwner} from '../idb';
const png='data:image/png;base64,c2ln';
vi.mock('../signatureImage',()=>({trimSignatureCanvas:(canvas:HTMLCanvasElement)=>canvas,prepareSignatureImage:async(src:string)=>({src,width:180,height:44})}));
afterEach(()=>{cleanup();localStorage.clear();setStorageOwner('guest');vi.restoreAllMocks();});
it('saves a typed signature and reuses it after closing and reopening the dialog',async()=>{
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({fillText:vi.fn(),measureText:()=>({width:200})} as unknown as CanvasRenderingContext2D);
 vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue(png);
 const first=render(<SignatureModal isOpen onClose={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'Type signature'}));fireEvent.change(screen.getByLabelText('Your signature'),{target:{value:'Test Name'}});fireEvent.change(screen.getByLabelText('Signature name'),{target:{value:'Work signature'}});
 fireEvent.click(screen.getByRole('button',{name:/^Save signature$/}));expect(screen.getByRole('status').textContent).toContain('saved on this device');first.unmount();
 const insert=vi.fn();render(<SignatureModal isOpen onClose={()=>{}} onInsert={insert}/>);
 expect(screen.getByRole('img',{name:'Saved signature: Work signature'})).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Insert signature'}));await waitFor(()=>expect(insert).toHaveBeenCalledWith(png,{width:180,height:44}));
});
it('keeps signatures scoped to the current workspace and avoids duplicate images',()=>{
 const saved=saveSignature('Work',png);expect(saveSignature('Duplicate',png).id).toBe(saved.id);expect(listSignatures()).toHaveLength(1);setStorageOwner('another');expect(listSignatures()).toEqual([]);setStorageOwner('guest');removeSignature(saved.id);expect(listSignatures()).toEqual([]);
});
it('reports storage failure instead of pretending a signature was saved',()=>{vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new DOMException('Full','QuotaExceededError');});expect(()=>saveSignature('Work',png)).toThrow('Could not save');});

it('opens typed entry with fourteen font choices',()=>{
 render(<SignatureModal isOpen onClose={()=>{}}/>);
 expect(screen.getByLabelText('Your signature')).toBeTruthy();
 const styles=screen.getByLabelText('Signature style') as HTMLSelectElement;
 expect(styles.options.length).toBe(14);
 fireEvent.change(styles,{target:{value:'Bradley Hand'}});
 fireEvent.change(screen.getByLabelText('Your signature'),{target:{value:'Example'}});
 expect(screen.getByText('Example').style.fontFamily).toContain('Bradley Hand');
});
