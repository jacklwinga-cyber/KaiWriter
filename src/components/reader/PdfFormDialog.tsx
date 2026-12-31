import { useEffect, useRef, useState } from 'react';
import type { FormDiscoverResult, FormFieldChange, SafeFormFieldDescriptor } from '../../../packages/kaidocs-engine/src';
import { validateFillPlan, valuesEqual } from '../../../packages/kaidocs-engine/src/forms/validate';
import { FORM_MAX_TEXT_VALUE_LENGTH } from '../../../packages/kaidocs-engine/src/forms/limits';
import { discoverPdfForm, fillPdfForm } from '../../lib/kaiDocsFormsClient';
import { downloadBlob } from '../../lib/exportPlainText';
import { useReaderDialogFocus } from './useReaderDialogFocus';
import './pdfForms.css';

type Value = SafeFormFieldDescriptor['value'];
function Field({ field, value, onChange, disabled, index }: { field: SafeFormFieldDescriptor; value: Value; onChange: (value: Value) => void; disabled: boolean; index: number }) {
  const id = `kd-pdf-field-${index}`;
  const locked = disabled || field.readOnly;
  const common = { id, disabled: locked, 'aria-describedby': `${id}-detail` };
  const text = typeof value === 'string' ? value : '';
  const maxLength = Math.min(field.maxLength ?? FORM_MAX_TEXT_VALUE_LENGTH, FORM_MAX_TEXT_VALUE_LENGTH);
  return <div className="kw-pdf-form-field">
    <label htmlFor={id}>{field.name}{field.required ? ' (required)' : ''}{field.readOnly ? ' (read-only)' : ''}</label>
    <small id={`${id}-detail`}>Page {field.pageIndex + 1}{field.tooltip ? ` · ${field.tooltip}` : ''}</small>
    {field.type === 'text' && (field.multiline ? <textarea {...common} rows={3} maxLength={maxLength} value={text} onChange={event => onChange(event.target.value)} /> : <input {...common} type="text" maxLength={maxLength} value={text} onChange={event => onChange(event.target.value)} />)}
    {field.type === 'checkbox' && <input {...common} type="checkbox" checked={value === true} onChange={event => onChange(event.target.checked)} />}
    {(field.type === 'radio' || field.type === 'dropdown') && <select {...common} value={text} onChange={event => onChange(event.target.value || null)}><option value="">No selection</option>{field.options?.map(option => <option key={option} value={option}>{option}</option>)}</select>}
    {field.type === 'option_list' && (field.multiSelect ? <select {...common} multiple size={Math.max(2, Math.min(6, field.options?.length ?? 2))} value={Array.isArray(value) ? value : []} onChange={event => onChange(Array.from(event.target.selectedOptions, option => option.value))}>{field.options?.map(option => <option key={option} value={option}>{option}</option>)}</select> : <select {...common} value={Array.isArray(value) ? value[0] ?? '' : ''} onChange={event => onChange(event.target.value ? [event.target.value] : [])}><option value="">No selection</option>{field.options?.map(option => <option key={option} value={option}>{option}</option>)}</select>)}
  </div>;
}

/** Explicit local-only PDF form editor. Drafts never enter KaiWriter's document store or cloud. */
export function PdfFormDialog({ file, onClose }: { file: File; onClose: () => void }) {
  const [result, setResult] = useState<FormDiscoverResult | null>(null);
  const [draft, setDraft] = useState<Map<string, Value>>(new Map());
  const [savedDraft, setSavedDraft] = useState('[]');
  const [busy, setBusy] = useState('Inspecting PDF locally…');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const operation = useRef<AbortController | null>(null);
  const savingToDisk = useRef(false);
  const fields = result?.ok ? result.fields.filter((field): field is SafeFormFieldDescriptor => field.supported) : [];
  const changes: FormFieldChange[] = fields.filter(field => draft.has(field.name) && !valuesEqual(draft.get(field.name), field.value)).map(field => ({ name: field.name, type: field.type, value: draft.get(field.name)! }));
  const dirty = JSON.stringify(changes) !== savedDraft;
  const close = () => {
    if (savingToDisk.current) return;
    if (dirty && !window.confirm('Close without saving your current form changes?')) return;
    operation.current?.abort();
    onClose();
  };
  const root = useReaderDialogFocus(close);
  useEffect(() => {
    const controller = new AbortController();
    operation.current = controller;
    void discoverPdfForm(file, controller.signal).then(value => { if (!controller.signal.aborted) setResult(value); }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to inspect this PDF.');
    }).finally(() => { if (!controller.signal.aborted) { operation.current = null; setBusy(''); } });
    return () => { controller.abort(); operation.current?.abort(); };
  }, [file]);
  const canSave = Boolean(result?.ok && fields.length && !result.unsupportedCount && !result.blockFlatten && !busy);
  const save = async (flatten: boolean) => {
    if (!canSave || operation.current || savingToDisk.current) return;
    setError(''); setMessage('');
    const plan = { changes, flatten, requireComplete: flatten };
    const checked = validateFillPlan(fields, plan);
    if (!checked.ok) { setError(checked.message); return; }
    const controller = new AbortController();
    operation.current = controller;
    setBusy(flatten ? 'Creating flattened copy…' : 'Creating editable copy…');
    try {
      const output = await fillPdfForm(file, { ...plan, changes: checked.changes }, controller.signal);
      controller.signal.throwIfAborted();
      savingToDisk.current = true;
      setBusy('Saving PDF copy…');
      const name = `${file.name.replace(/\.pdf$/i, '')} (${flatten ? 'flattened' : 'filled'}).pdf`;
      const saved = await downloadBlob(new Blob([output.bytes as BlobPart], { type: 'application/pdf' }), name);
      if (!saved) { setMessage('Save cancelled. Your original and draft are unchanged.'); return; }
      setSavedDraft(JSON.stringify(changes));
      setMessage(`${name} was sent to your save/download location. Open the copy to check it. ${output.summary.required_complete ? '' : 'Some required fields remain empty. ' }The source PDF remains unchanged.`);
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to export this form.');
      else setMessage('Form processing cancelled. Nothing was saved.');
    } finally { savingToDisk.current = false; if (operation.current === controller) operation.current = null; setBusy(''); }
  };
  return <div ref={root} className="kw-pdf-forms" role="dialog" aria-modal="true" aria-label="KaiDocs PDF form editor">
    <header><div><strong>KaiDocs · Fill PDF form</strong><small>{file.name} · local only</small></div><button type="button" onClick={close} disabled={busy === 'Saving PDF copy…'}>Close form</button></header>
    <section className="kw-pdf-forms-body">
      <p>Fill supported interactive PDF fields. Save a new editable or flattened copy; no document is uploaded, signed, or certified.</p>
      {busy && <p role="status">{busy}</p>}
      {error && <p role="alert">{error} Your original is unchanged.</p>}
      {message && <p role="status">{message}</p>}
      {result && !result.ok && <p role="alert">{result.message} Viewing and saving the original remain available.</p>}
      {result?.ok && <><p>{fields.length} supported {fields.length === 1 ? 'field' : 'fields'} · {result.pageCount} {result.pageCount === 1 ? 'page' : 'pages'}</p>
        {(result.unsupportedCount > 0 || result.blockFlatten) && <p role="alert">This PDF contains unsupported fields. For safety, saving changes is disabled. {result.fields.filter(field => !field.supported).map(field => `${field.name} (${field.type})`).join(', ')}</p>}
        <fieldset disabled={!!busy || !!result.unsupportedCount || result.blockFlatten}><legend>Form fields</legend>{fields.map((field, index) => <Field key={field.name} field={field} index={index} disabled={!!busy} value={draft.has(field.name) ? draft.get(field.name)! : field.value} onChange={value => { setDraft(previous => new Map(previous).set(field.name, value)); setMessage(''); setError(''); }} />)}</fieldset>
      </>}
    </section>
    <footer><button type="button" disabled={!canSave || changes.length === 0} onClick={() => void save(false)}>Save editable copy</button><button type="button" disabled={!canSave} onClick={() => void save(true)}>Save flattened copy</button>{busy && busy !== 'Saving PDF copy…' && <button type="button" onClick={close}>Cancel</button>}</footer>
  </div>;
}
