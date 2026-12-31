import { act,cleanup,fireEvent,render,screen,waitFor } from '@testing-library/react';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfOrganiser } from '../PdfOrganiser';
import { producePdf } from '../../../lib/pdfProductionClient';
import { downloadBlob } from '../../../lib/exportPlainText';
vi.mock('../../../lib/pdfProductionClient',()=>({producePdf:vi.fn()}));
vi.mock('../../../lib/exportPlainText',()=>({downloadBlob:vi.fn()}));
vi.mock('../../../lib/pdfStudio',()=>({makeSearchable:vi.fn(),makeSmaller:vi.fn(),savePictures:vi.fn()}));
const file=new File(['%PDF-1.7'],'inspection.pdf',{type:'application/pdf'});
Object.defineProperty(file,'arrayBuffer',{value:async()=>new Uint8Array([37,80,68,70]).buffer});
const pdf={numPages:2,getPage:vi.fn().mockRejectedValue(new Error('mock preview'))} as unknown as PDFDocumentProxy;
const output=new Uint8Array([37,80,68,70]);
const button=(name:string)=>screen.getByRole('button',{name}) as HTMLButtonElement;
async function open(){
  const close=vi.fn();render(<PdfOrganiser file={file} pdf={pdf} onClose={close}/>);
  await waitFor(()=>expect(button('Save as new PDF').disabled).toBe(false));return close;
}
beforeEach(()=>{vi.clearAllMocks();vi.mocked(producePdf).mockResolvedValue(output);vi.mocked(downloadBlob).mockResolvedValue(true);});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
describe('KaiDocs page setup in existing organiser',()=>{
  it('creates blank after selection, reorders it and applies setup to export plan',async()=>{
    await open();
    fireEvent.click(button('Page 1'));
    fireEvent.click(button('Insert blank A4'));
    expect(button('Page 2, blank A4')).toBeTruthy();
    fireEvent.click(button('Move earlier'));
    expect(button('Page 1, blank A4')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:/Page setup/}));
    fireEvent.click(screen.getByLabelText('Fit to paper'));
    fireEvent.change(screen.getByLabelText('Paper size'),{target:{value:'letter'}});
    fireEvent.click(screen.getByLabelText('Page numbers'));
    expect(button('Make searchable').disabled).toBe(true);
    fireEvent.click(button('Save as new PDF'));
    await waitFor(()=>expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob),'inspection (organised).pdf'));
    const req=vi.mocked(producePdf).mock.calls[0][0];
    expect(req.plan.map(p=>p.source)).toEqual([-1,0,0]);
    expect(req.plan[0].blank).toEqual({width:595.28,height:841.89});
    expect(req.layout).toMatchObject({fit:{paper:'letter'},pageNumbers:{start:1,total:true}});
  });
  it('exports only chosen pages when requested',async()=>{
    await open();fireEvent.click(button('Page 2'));
    fireEvent.click(button('Page setup'));fireEvent.click(screen.getByLabelText('Text watermark'));
    fireEvent.change(screen.getByLabelText('Watermark text'),{target:{value:'Review'}});
    fireEvent.click(button('Save selected pages'));
    await waitFor(()=>expect(downloadBlob).toHaveBeenCalled());
    expect(vi.mocked(producePdf).mock.calls[0][0].plan).toEqual([{source:0,index:1,rotation:0,blank:undefined}]);
  });
  it('blocks invalid page setup and retains draft on declined close',async()=>{
    const close=await open();const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);
    fireEvent.click(button('Page setup'));fireEvent.click(screen.getByLabelText('Page numbers'));
    fireEvent.change(screen.getByLabelText('Start number'),{target:{value:'0'}});
    expect(button('Save as new PDF').disabled).toBe(true);
    fireEvent.click(button('Close'));expect(confirm).toHaveBeenCalled();expect(close).not.toHaveBeenCalled();
    fireEvent.click(button('Reset page setup'));expect(button('Save as new PDF').disabled).toBe(false);
  });
  it('cancels local worker and suppresses a late result',async()=>{
    let resolve!: (bytes:Uint8Array)=>void;
    vi.mocked(producePdf).mockImplementation(()=>new Promise(r=>{resolve=r;}));
    await open();fireEvent.click(button('Insert blank A4'));fireEvent.click(button('Save as new PDF'));
    const signal=vi.mocked(producePdf).mock.calls[0][1];fireEvent.click(button('Cancel'));
    expect(signal.aborted).toBe(true);
    await act(async()=>resolve(output));expect(downloadBlob).not.toHaveBeenCalled();
    expect(screen.getByText('Cancelled. Nothing was saved.')).toBeTruthy();
  });
  it('preserves selected page when typing Backspace into a header input',async()=>{
    await open();fireEvent.click(button('Page 1'));fireEvent.click(button('Page setup'));
    const input=screen.getByLabelText('Header text');fireEvent.keyDown(input,{key:'Backspace'});
    expect(button('Page 1').getAttribute('aria-pressed')).toBe('true');expect(button('Page 2')).toBeTruthy();
  });
});
