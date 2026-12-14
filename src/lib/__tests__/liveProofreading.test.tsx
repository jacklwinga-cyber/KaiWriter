import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {LiveProofreading} from '../../components/ui/LiveProofreading';
const spelling=vi.hoisted(()=>vi.fn(async()=>[]));
vi.mock('../offlineSpelling',()=>({offlineSpelling:spelling}));
afterEach(()=>{cleanup();vi.useRealTimers();vi.clearAllMocks();});
it('checks prose after a pause without changing what was typed',async()=>{
 vi.useFakeTimers();render(<><textarea aria-label="Letter"/><LiveProofreading/></>);const input=screen.getByLabelText('Letter');fireEvent.input(input,{target:{value:'He have a idea.'}});
 await act(async()=>{await vi.advanceTimersByTimeAsync(1300);});expect(spelling).toHaveBeenCalled();expect(screen.getByLabelText('Automatic writing check').textContent).toContain('possible issue');expect((input as HTMLTextAreaElement).value).toBe('He have a idea.');
});
it('never checks password or API credential fields',async()=>{
 vi.useFakeTimers();render(<><input type="password" aria-label="Password"/><input aria-label="API key"/><LiveProofreading/></>);
 fireEvent.input(screen.getByLabelText('Password'),{target:{value:'secret'}});fireEvent.input(screen.getByLabelText('API key'),{target:{value:'secret'}});
 await act(async()=>{await vi.advanceTimersByTimeAsync(1400);});expect(spelling).not.toHaveBeenCalled();
});
it('applies a clicked suggestion to a normal field without replacing surrounding text',async()=>{
 vi.useFakeTimers();render(<><textarea aria-label="Draft"/><LiveProofreading/></>);const input=screen.getByLabelText('Draft');fireEvent.input(input,{target:{value:'He have a plan.'}});
 await act(async()=>{await vi.advanceTimersByTimeAsync(1300);});fireEvent.click(screen.getByRole('button',{name:'He has'}));expect((input as HTMLTextAreaElement).value).toBe('He has a plan.');
});
