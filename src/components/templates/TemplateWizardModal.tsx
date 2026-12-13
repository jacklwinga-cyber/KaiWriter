import { useMemo, useState } from 'react';
import { useReaderDialogFocus } from '../reader/useReaderDialogFocus';
import { X, Sparkles, ArrowRight } from 'lucide-react';
import type { DocumentTemplate } from '../../data/templates';
import {
  applyMergeFields,
  extractWizardFields,
  getDefaultFieldValues,
  type WizardField,
} from '../../lib/mergeFields';
import { wizardProfileValues, loadBusinessLibrary } from '../../lib/businessLibrary';
import styles from './TemplateWizardModal.module.css';

interface TemplateWizardModalProps {
  isOpen: boolean;
  template: DocumentTemplate | null;
  displayName?: string;
  onClose: () => void;
  onSkip: () => void;
  onComplete: (content: string, documentName: string, clientId?:string) => void | Promise<void>;
}

export function TemplateWizardModal({
  isOpen,
  template,
  displayName,
  onClose,
  onSkip,
  onComplete,
}: TemplateWizardModalProps) {
  const fields = useMemo(
    () => (template ? extractWizardFields(template.content, template.id) : []),
    [template],
  );

  const [clientId,setClientId]=useState<string>();
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [values, setValues] = useState<Record<string, string>>(()=>isOpen&&template?getDefaultFieldValues(fields,{...wizardProfileValues(),yourName:wizardProfileValues().yourName||displayName||''}):{});

  const [previous,setPrevious]=useState({isOpen,template,displayName});
  if(previous.isOpen!==isOpen||previous.template!==template||previous.displayName!==displayName){
    setPrevious({isOpen,template,displayName});
    if(isOpen&&template){setClientId(undefined);setValues(getDefaultFieldValues(fields,{...wizardProfileValues(),yourName:wizardProfileValues().yourName||displayName||''}));}
  }


  const dialogRef = useReaderDialogFocus(onClose, isOpen && !!template);
  if (!isOpen || !template) return null;

  const updateField = (id: string, value: string) => {
    setValues((prev) => ({ ...prev, [id]: value }));
  };

  const handleCreate = async () => {
    if(busy)return;setBusy(true);setError('');
    try{
    const merged = applyMergeFields(template.content, fields, values);
    const client=loadBusinessLibrary().clients.find(c=>c.id===clientId);
    await onComplete(merged, client?`${template.defaultDocumentName} — ${client.name}`:template.defaultDocumentName,clientId);
    }catch(e){setError(e instanceof Error?e.message:'Could not create this document. Your answers are still here.');}finally{setBusy(false);}
  };

  const filledCount = fields.filter((f) => values[f.id]?.trim()).length;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div ref={dialogRef} className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="wizard-title" onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Template wizard</p>
            <h2 id="wizard-title" className={styles.title}>{template.name}</h2>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </header>

        <div className={styles.body}>
          <p className={styles.intro}>
            Answer a few quick questions and we&apos;ll fill in the placeholders for you.
            Leave any field blank to keep the placeholder in the document.
          </p>

          {loadBusinessLibrary().clients.length>0&&<label className="kw-field">Use saved client<select defaultValue="" onChange={e=>{setClientId(e.target.value);const client=loadBusinessLibrary().clients.find(c=>c.id===e.target.value);if(client)setValues(v=>({...v,clientName:client.name,clientEmail:client.email}));}}><option value="">Choose a client…</option>{loadBusinessLibrary().clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
          <div className={styles.fields}>
            {fields.map((field) => (
              <WizardFieldInput
                key={field.id}
                field={field}
                value={values[field.id] ?? ''}
                onChange={(value) => updateField(field.id, value)}
              />
            ))}
          </div>

          {fields.length === 0 && (
            <p className={styles.emptyHint}>No merge fields detected — you can edit placeholders in the editor.</p>
          )}
        </div>

        {error&&<p role="alert" style={{padding:16,color:'var(--accent-error)'}}>{error}</p>}
        <footer className={styles.footer}>
          <button type="button" className={styles.skipBtn} disabled={busy} onClick={onSkip}>
            Skip — use placeholders
          </button>
          <button type="button" className={styles.createBtn} disabled={busy} onClick={()=>void handleCreate()}>
            <Sparkles size={16} />
            Create document
            {filledCount > 0 && <span className={styles.filledBadge}>{filledCount} filled</span>}
            <ArrowRight size={16} />
          </button>
        </footer>
      </div>
    </div>
  );
}

function WizardFieldInput({
  field,
  value,
  onChange,
}: {
  field: WizardField;
  value: string;
  onChange: (value: string) => void;
}) {
  const inputType = field.type === 'date' ? 'date' : field.type === 'currency' ? 'text' : 'text';

  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>{field.label}</span>
      <input
        type={inputType}
        className={styles.fieldInput}
        value={field.type === 'date'
          ? toInputDate(value)
          : value}
        placeholder={field.type === 'currency' ? '$0.00' : `Enter ${field.label.toLowerCase()}`}
        onChange={(e) => {
          const next = field.type === 'date' && e.target.type === 'date'
            ? fromInputDate(e.target.value)
            : e.target.value;
          onChange(next);
        }}
      />
      {field.tokens.length > 0 && (
        <span className={styles.fieldHint}>Replaces {field.tokens.slice(0, 2).join(', ')}{field.tokens.length > 2 ? '…' : ''}</span>
      )}
    </label>
  );
}

function toInputDate(display: string): string {
  const parsed = Date.parse(display);
  if (Number.isNaN(parsed)) return '';
  if(/^\d{4}-\d{2}-\d{2}$/.test(display))return display;
  const date=new Date(parsed);return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}

function fromInputDate(iso: string): string {
  if (!iso) return '';
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}
