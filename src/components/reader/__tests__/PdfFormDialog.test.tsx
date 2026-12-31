import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PdfFormDialog } from '../PdfFormDialog';
import type { SafeFormFieldDescriptor } from '../../../../packages/kaidocs-engine/src';
import { discoverPdfForm, fillPdfForm } from '../../../lib/kaiDocsFormsClient';
import { downloadBlob } from '../../../lib/exportPlainText';
vi.mock('../../../lib/kaiDocsFormsClient', () => ({ discoverPdfForm: vi.fn(), fillPdfForm: vi.fn() }));
vi.mock('../../../lib/exportPlainText', () => ({ downloadBlob: vi.fn() }));
const source = new File(['%PDF-1.7'], 'inspection.pdf', { type: 'application/pdf' });
const field: SafeFormFieldDescriptor = { id: 'company', name: 'Company', type: 'text', pageIndex: 0, widgets: [{ pageIndex: 0, x: 0, y: 0, width: .5, height: .1 }], value: null, required: true, readOnly: false, supported: true };
const discovered = { ok: true as const, fields: [field], pageCount: 1, supportedCount: 1, unsupportedCount: 0, blockFlatten: false };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(discoverPdfForm).mockResolvedValue(discovered);
  vi.mocked(fillPdfForm).mockResolvedValue({ bytes: new Uint8Array([37, 80, 68, 70]), pageCount: 1, summary: { changed_field_count: 1, supported_field_count: 1, required_complete: true, flattened: false } });
  vi.mocked(downloadBlob).mockResolvedValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe('KaiDocs PDF form dialog', () => {
  it('validates required fields, exports a distinct copy, and never sends edits before a save', async () => {
    render(<PdfFormDialog file={source} onClose={vi.fn()} />);
    const input = await screen.findByLabelText('Company (required)');
    fireEvent.click(screen.getByRole('button', { name: 'Save flattened copy' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Required supported fields');
    expect(fillPdfForm).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'Prowire Ltd' } });
    expect(fillPdfForm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save editable copy' }));
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'inspection (filled).pdf'));
    expect(fillPdfForm).toHaveBeenCalledWith(source, { changes: [{ name: 'Company', type: 'text', value: 'Prowire Ltd' }], flatten: false, requireComplete: false }, expect.any(AbortSignal));
    expect(await screen.findByText(/sent to your save\/download location/)).toBeTruthy();
  });
  it('disables both export modes for unsupported fields', async () => {
    vi.mocked(discoverPdfForm).mockResolvedValue({ ...discovered, unsupportedCount: 1, blockFlatten: true, fields: [field, { id: 'signature', name: 'Signature', type: 'signature', pageIndex: 0, widgets: [], reason: 'Unsupported signature', supported: false }] });
    render(<PdfFormDialog file={source} onClose={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toContain('saving changes is disabled');
    expect((screen.getByRole('button', { name: 'Save editable copy' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Save flattened copy' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('retains unsaved edits when closing is declined', async () => {
    const close = vi.fn();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<PdfFormDialog file={source} onClose={close} />);
    const input = await screen.findByLabelText('Company (required)');
    fireEvent.change(input, { target: { value: 'Draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Close form' }));
    expect(confirm).toHaveBeenCalled(); expect(close).not.toHaveBeenCalled(); expect((input as HTMLInputElement).value).toBe('Draft');
    confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Close form' })); expect(close).toHaveBeenCalledTimes(1);
  });
  it('aborts local processing on close and never exports a late result', async () => {
    let complete!: (value: Awaited<ReturnType<typeof fillPdfForm>>) => void;
    vi.mocked(fillPdfForm).mockImplementation(() => new Promise(resolve => { complete = resolve; }));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const close = vi.fn();
    render(<PdfFormDialog file={source} onClose={close} />);
    fireEvent.change(await screen.findByLabelText('Company (required)'), { target: { value: 'Draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save editable copy' }));
    const signal = vi.mocked(fillPdfForm).mock.calls[0][2];
    fireEvent.click(screen.getByRole('button', { name: 'Close form' }));
    expect(signal.aborted).toBe(true); expect(close).toHaveBeenCalled();
    await act(async () => complete({ bytes: new Uint8Array([1]), pageCount: 1, summary: { changed_field_count: 1, supported_field_count: 1, required_complete: true, flattened: false } }));
    expect(downloadBlob).not.toHaveBeenCalled();
  });
});
