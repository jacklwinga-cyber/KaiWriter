import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { PdfFormDesigner } from '../PdfFormDesigner';
import { authorPdfForm, discoverPdfDesign } from '../../../lib/kaiDocsFormsClient';
import { downloadBlob } from '../../../lib/exportPlainText';
vi.mock('../../../lib/kaiDocsFormsClient',()=>({authorPdfForm:vi.fn(),discoverPdfDesign:vi.fn()}));
vi.mock('../../../lib/exportPlainText',()=>({downloadBlob:vi.fn()}));
vi.mock('../PdfView',()=>({PdfPage:({children,onViewport}: {children:ReactNode;onViewport:(v:unknown)=>void})=>{
  useEffect(()=>{onViewport({ rotation:0, viewBox:[0,0,600,800] });},[onViewport]);
  return <div data-testid="mock-preview">{children}</div>;
}}));
const file=new File(['%PDF-1.7'],'contract.pdf',{type:'application/pdf'});
const pdf={numPages:2} as PDFDocumentProxy;
const source={ok:true as const,pages:[{x:0,y:0,width:600,height:800},{x:0,y:0,width:600,height:800}]};
const result={bytes:new Uint8Array([37,80,68,70]),pageCount:2,fieldCount:1,widgetCount:1};
const saveButton=()=>screen.getByRole('button',{name:'Save fillable PDF copy'}) as HTMLButtonElement;
async function open(onClose=vi.fn()) {
  render(<PdfFormDesigner file={file} pdf={pdf} initialPage={1} onClose={onClose}/>);
  await screen.findByRole('button',{name:'Add'});return onClose;
}
beforeEach(()=>{vi.resetAllMocks();vi.mocked(discoverPdfDesign).mockResolvedValue(source);vi.mocked(authorPdfForm).mockResolvedValue(result);vi.mocked(downloadBlob).mockResolvedValue(true);});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
describe('KaiDocs new-form designer',()=>{
  it('adds a field, changes geometry and properties, validates, saves only a copy',async()=>{
    await open();expect(saveButton().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button',{name:'Add'}));
    fireEvent.change(screen.getByLabelText('Field name'),{target:{value:'bad.name'}});
    expect(saveButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Field name'),{target:{value:'Company'}});
    fireEvent.change(screen.getByLabelText('Initial text'),{target:{value:'Prowire'}});
    fireEvent.click(screen.getByLabelText('Required'));
    fireEvent.change(screen.getByLabelText('Left (%)'),{target:{value:'20'}});
    expect(authorPdfForm).not.toHaveBeenCalled();
    await waitFor(()=>expect(saveButton().disabled).toBe(false));
    fireEvent.click(saveButton());
    await waitFor(()=>expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob),'contract (fillable).pdf'));
    expect(vi.mocked(authorPdfForm).mock.calls[0][1].fields[0]).toMatchObject({name:'Company',value:'Prowire',required:true,widgets:[{x:0.2,pageIndex:0}]});
    expect(await screen.findByText(/Created 1 interactive fields/)).toBeTruthy();
  });
  it('moves the field to page two using the separately labelled field and preview controls',async()=>{
    await open();fireEvent.click(screen.getByRole('button',{name:'Add'}));
    fireEvent.change(screen.getByLabelText('Field page',{exact:true}),{target:{value:'1'}});
    expect((screen.getByLabelText('Preview page',{exact:true}) as HTMLSelectElement).value).toBe('2');
    await waitFor(()=>expect(saveButton().disabled).toBe(false));
    fireEvent.click(saveButton());await waitFor(()=>expect(authorPdfForm).toHaveBeenCalled());
    expect(vi.mocked(authorPdfForm).mock.calls[0][1].fields[0].widgets[0].pageIndex).toBe(1);
  });
  it('does not offer authoring for existing forms',async()=>{
    vi.mocked(discoverPdfDesign).mockResolvedValue({ok:false,message:'Existing form; use Fill PDF form.'});
    render(<PdfFormDesigner file={file} pdf={pdf} initialPage={1} onClose={vi.fn()}/>);
    expect((await screen.findByRole('alert')).textContent).toContain('Existing form');
    expect(screen.queryByRole('button',{name:'Add'})).toBeNull();expect(saveButton().disabled).toBe(true);
  });
  it('supports radio option editing and separate widget placement',async()=>{
    await open();fireEvent.change(screen.getByLabelText('Field type'),{target:{value:'radio'}});
    fireEvent.click(screen.getByRole('button',{name:'Add'}));
    fireEvent.change(screen.getByLabelText('Radio option'),{target:{value:'1'}});
    fireEvent.change(screen.getByLabelText('Option value'),{target:{value:'Decline'}});
    fireEvent.change(screen.getByLabelText('Field page',{exact:true}),{target:{value:'1'}});
    fireEvent.change(screen.getByLabelText('Initial selection'),{target:{value:'Decline'}});
    await waitFor(()=>expect(saveButton().disabled).toBe(false));
    fireEvent.click(saveButton());
    await waitFor(()=>expect(authorPdfForm).toHaveBeenCalled());
    const field=vi.mocked(authorPdfForm).mock.calls[0][1].fields[0];
    expect(field.value).toBe('Decline');expect(field.widgets[1]).toMatchObject({exportValue:'Decline',pageIndex:1});
  });
  it('changes field creation order without changing field identity',async()=>{
    await open();fireEvent.click(screen.getByRole('button',{name:'Add'}));fireEvent.click(screen.getByRole('button',{name:'Add'}));
    fireEvent.click(screen.getByRole('button',{name:'Move up'}));
    fireEvent.click(saveButton());await waitFor(()=>expect(authorPdfForm).toHaveBeenCalled());
    expect(vi.mocked(authorPdfForm).mock.calls[0][1].fields.map(f=>[f.name,f.tabOrder])).toEqual([['text_2',0],['text_1',1]]);
  });
  it('blocks a preview whose geometry differs from the parsed PDF',async()=>{
    vi.mocked(discoverPdfDesign).mockResolvedValue({ok:true,pages:[{x:20,y:0,width:600,height:800},source.pages[1]!]});
    await open();fireEvent.click(screen.getByRole('button',{name:'Add'}));
    expect((await screen.findByRole('alert')).textContent).toContain('geometry differs');
    expect(saveButton().disabled).toBe(true);
  });
  it('preserves design when closing or saving is cancelled',async()=>{
    const close=await open();const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByRole('button',{name:'Add'}));
    vi.mocked(downloadBlob).mockResolvedValue(false);fireEvent.click(saveButton());
    expect(await screen.findByText(/Save cancelled/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Close designer'}));expect(confirm).toHaveBeenCalled();expect(close).not.toHaveBeenCalled();
    expect((screen.getByLabelText('Field name') as HTMLInputElement).value).toBe('text_1');
  });
  it('aborts generation and prevents saving late worker results',async()=>{
    let complete!: (v:typeof result)=>void;
    vi.mocked(authorPdfForm).mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
    const close=await open();vi.spyOn(window,'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button',{name:'Add'}));fireEvent.click(saveButton());
    const signal=vi.mocked(authorPdfForm).mock.calls[0][2];
    fireEvent.click(screen.getByRole('button',{name:'Close designer'}));
    expect(close).toHaveBeenCalled();expect(signal.aborted).toBe(true);
    await act(async()=>complete(result));expect(downloadBlob).not.toHaveBeenCalled();
  });
});
