/**
 * The Mailings tab, laid out as in Word. Mail merge runs only on this device:
 * the recipient list stays in memory, nothing is uploaded and no email is sent.
 */
import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot, $getSelection, $isRangeSelection, $createParagraphNode, $createTextNode, createEditor } from 'lexical';
import { $generateHtmlFromNodes } from '@lexical/html';
import { ChevronLeft, ChevronRight, Contact, Eye, FileStack, Highlighter, Mail, MessageSquareText, Tags, TextCursorInput, Users, UserRoundPen } from 'lucide-react';
import { Dropdown } from '../ribbon/RibbonDropdown';
import { EDITOR_NODES } from '../nodes/editorNodes';
import { parseRecipients, mergeRecipient, unresolvedMergeFields } from '../../../lib/documentTools';
import { addressBlockFields, greetingLine, mergeIntoOneDocument, ENVELOPES, LABEL_SHEETS, type EnvelopeSize, type LabelSheet, type Recipient } from '../../../lib/mailMerge';
import { includedRecipients, recipientColumns, updateMailMerge, useMailMerge } from '../../../lib/mailMergeStore';
import { downloadBlob, exportFilename, lexicalToPlainText } from '../../../lib/exportPlainText';
import type { DocumentBranding } from '../../../lib/branding';
import type { PageLayout } from '../../../lib/pageLayout';
import { useReaderDialogFocus } from '../../reader/useReaderDialogFocus';
import { showEditorNotice } from '../editorNotice';
import styles from '../../layout/MainLayout.module.css';
import '../ribbon/layoutRibbon.css';
import '../ribbon/documentTools.css';

const MAX_LETTERS = 100;
const SAMPLE = 'First name,Last name,Address,City,Postcode\nAlex,Morgan,12 Example Street,London,SW1A 1AA';
const menuItem: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 };
const hint: React.CSSProperties = { display: 'block', fontSize: 11, color: 'var(--text-secondary)' };
const field: React.CSSProperties = { padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 };
const column: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 };

type DialogKind = '' | 'type' | 'edit' | 'preview' | 'envelopes' | 'labels';

function Small({ icon, label, title, onClick, disabled, pressed }: { icon: React.ReactNode; label: string; title: string; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  return (
    <button type="button" title={title} aria-pressed={pressed} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 6px', border: 'none', borderRadius: 4, background: pressed ? 'var(--accent-light)' : 'transparent', boxShadow: pressed ? 'inset 0 0 0 1px var(--accent-primary)' : undefined, color: 'inherit', fontFamily: 'inherit', fontSize: 12, cursor: disabled ? 'default' : 'pointer', whiteSpace: 'nowrap', opacity: disabled ? 0.45 : 1 }}>
      {icon}<span style={{ fontSize: 12 }}>{label}</span>
    </button>
  );
}

function Large({ icon, label, title, onClick, disabled, pressed }: { icon: React.ReactNode; label: string; title: string; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  return (
    <button type="button" className={styles.largeToolBtn} title={title} aria-pressed={pressed} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      style={{ border: 'none', color: 'inherit', background: pressed ? 'var(--accent-light)' : 'transparent', boxShadow: pressed ? 'inset 0 0 0 1px var(--accent-primary)' : undefined, opacity: disabled ? 0.45 : 1 }}>
      {icon}<span>{label}</span>
    </button>
  );
}

/** The merged letter as HTML, for the sandboxed preview. Falls back to plain text if a part cannot be shown. */
function previewHtml(json: string): string {
  const escape = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  try {
    const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { throw e; } });
    editor.setEditorState(editor.parseEditorState(json));
    return editor.getEditorState().read(() => $generateHtmlFromNodes(editor, null));
  } catch {
    return `<pre style="white-space:pre-wrap;font:inherit">${escape(lexicalToPlainText(JSON.parse(json)))}</pre>`;
  }
}

export function MailingsRibbon({ layout, branding, documentName = 'Merged letter' }: { layout: PageLayout; branding?: DocumentBranding; documentName?: string }) {
  const [editor] = useLexicalComposerContext();
  const mm = useMailMerge();
  const included = includedRecipients(mm);
  const columns = recipientColumns(mm);
  const has = included.length > 0;
  const current = included[Math.min(mm.current, Math.max(0, included.length - 1))] as Recipient | undefined;
  const [dialog, setDialog] = useState<DialogKind>('');
  const [csv, setCsv] = useState(SAMPLE);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [first, setFirst] = useState(1);
  const [last, setLast] = useState(1);
  const [working, setWorking] = useState(false);
  const [envelope, setEnvelope] = useState<EnvelopeSize>('DL');
  const [returnAddress, setReturnAddress] = useState('');
  const [sheet, setSheet] = useState<LabelSheet>('L7160');
  const fileInput = useRef<HTMLInputElement>(null);
  const close = () => { setDialog(''); setError(''); if (mm.previewing) updateMailMerge({ previewing: false }); };
  const dialogRef = useReaderDialogFocus(close, Boolean(dialog));

  const template = () => JSON.stringify(editor.getEditorState().toJSON());
  const load = (text: string) => {
    try {
      const rows = parseRecipients(text);
      updateMailMerge({ recipients: rows, excluded: [], current: 0 });
      setFirst(1); setLast(Math.min(rows.length, MAX_LETTERS)); setDialog(''); setError('');
      showEditorNotice(`${rows.length} recipient${rows.length === 1 ? '' : 's'} loaded on this device. Nothing was uploaded.`);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  const insertLines = (lines: string[]) => editor.update(() => {
    if (!editor.isEditable()) return;
    const s = $getSelection();
    if ($isRangeSelection(s)) {
      lines.forEach((line, i) => { if (i) s.insertParagraph(); s.insertText(line); });
    } else {
      for (const line of lines) $getRoot().append($createParagraphNode().append($createTextNode(line)));
    }
  }, { discrete: true });

  const checkFields = (json: string) => {
    const missing = unresolvedMergeFields(json);
    if (missing.length) throw new Error(`These fields have no matching column in your list: ${missing.join(', ')}.`);
  };
  const range = () => {
    if (!has) throw new Error('Select recipients first.');
    const from = Math.max(1, Math.min(first, included.length));
    const to = Math.max(from, Math.min(last, included.length));
    if (to - from + 1 > MAX_LETTERS) throw new Error(`Merge up to ${MAX_LETTERS} letters at a time.`);
    return included.slice(from - 1, to);
  };
  const run = async (task: () => Promise<string | null>) => {
    setWorking(true);
    try { const msg = await task(); if (msg) showEditorNotice(msg); } catch (e) { showEditorNotice(e instanceof Error ? e.message : 'The merge did not finish.'); } finally { setWorking(false); }
  };
  const mergeOne = () => run(async () => {
    const people = range();
    const json = mergeIntoOneDocument(template(), people);
    checkFields(json);
    const { lexicalToDocxBlob } = await import('../../../lib/exportDocx');
    const saved = await downloadBlob(await lexicalToDocxBlob(JSON.parse(json), documentName, branding, layout), exportFilename(`${documentName} - merged`, 'docx'));
    return saved ? `${people.length} letters saved in one Word document, one per page. Your template is unchanged.` : null;
  });
  const mergeSeparate = () => run(async () => {
    const people = range();
    const original = template();
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    const { lexicalToDocxBlob } = await import('../../../lib/exportDocx');
    for (const [i, r] of people.entries()) {
      const json = mergeRecipient(original, r);
      checkFields(json);
      zip.file(`Letter-${first + i}.docx`, await (await lexicalToDocxBlob(JSON.parse(json), documentName, branding, layout)).arrayBuffer());
    }
    const saved = await downloadBlob(await zip.generateAsync({ type: 'blob' }), 'KaiWriter-merged-letters.zip');
    return saved ? `${people.length} separate Word letters saved in a .zip file. Your template is unchanged.` : null;
  });
  const saveEnvelopes = () => run(async () => {
    if (!has) throw new Error('Select recipients first.');
    const { envelopesDocx } = await import('../../../lib/mailMergeDocx');
    const saved = await downloadBlob(await envelopesDocx(included, columns, envelope, returnAddress), exportFilename(`Envelopes ${envelope}`, 'docx'));
    setDialog('');
    return saved ? `${included.length} ${envelope} envelopes saved. Print one test envelope first to check alignment.` : null;
  });
  const saveLabels = () => run(async () => {
    if (!has) throw new Error('Select recipients first.');
    const { labelsDocx } = await import('../../../lib/mailMergeDocx');
    const saved = await downloadBlob(await labelsDocx(included, columns, sheet), exportFilename(`Labels ${sheet}`, 'docx'));
    setDialog('');
    return saved ? `${included.length} labels saved. Print a test page on plain paper and hold it against a label sheet first.` : null;
  });

  const preview = useMemo(() => {
    if (dialog !== 'preview' || !current) return '';
    const json = mergeRecipient(template(), current);
    return `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:32px 40px;font:15px/1.5 ${layout.designFont ? `'${layout.designFont}',` : ''}Arial,sans-serif;color:#172b42;background:${layout.pageColor ?? '#fff'}}p{margin:0 0 .6em}img{max-width:100%}</style>${previewHtml(json)}`;
    // The template is read when the preview opens or the recipient changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog, current, layout.designFont, layout.pageColor]);
  const unmatched = useMemo(() => (dialog === 'preview' && current ? unresolvedMergeFields(mergeRecipient(template(), current)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dialog, current]);

  const go = (step: number) => updateMailMerge({ current: Math.max(0, Math.min(included.length - 1, mm.current + step)) });
  const shown = mm.recipients.map((r, i) => ({ r, i })).filter(({ r }) => !filter || Object.values(r).some((v) => v.toLowerCase().includes(filter.toLowerCase())));

  return (
    <fieldset disabled={working} className={`${styles.ribbonToolbar} kw-layout-ribbon`} style={{ border: 0, margin: 0 }}>
      <div className="kw-layout-section">
        <div className="kw-layout-caption"><Mail size={17} /> Create</div>
        <div className="kw-layout-controls" style={{ alignItems: 'center', gap: 2 }}>
          <Large icon={<Mail size={24} />} label="Envelopes" title="Print addresses on envelopes" onClick={() => setDialog('envelopes')} />
          <Large icon={<Tags size={24} />} label="Labels" title="Print addresses on a sheet of labels" onClick={() => setDialog('labels')} />
        </div>
      </div>

      <div className="kw-layout-section">
        <div className="kw-layout-caption"><Users size={17} /> Start Mail Merge</div>
        <div className="kw-layout-controls" style={{ alignItems: 'center', gap: 2 }}>
          <Dropdown label="Select Recipients" icon={<Users size={24} />} active={has} title="Choose who the letters are for">
            {(closeMenu) => (
              <div role="menu" aria-label="Select Recipients">
                <button type="button" role="menuitem" style={menuItem} onClick={() => { closeMenu(); setError(''); setDialog('type'); }}>
                  <span><strong>Type a New List…</strong><span style={hint}>Type or paste names and addresses</span></span>
                </button>
                <button type="button" role="menuitem" style={menuItem} onClick={() => { closeMenu(); fileInput.current?.click(); }}>
                  <span><strong>Use an Existing List…</strong><span style={hint}>Open a .csv file (Excel: Save As ▸ CSV)</span></span>
                </button>
              </div>
            )}
          </Dropdown>
          <Large icon={<UserRoundPen size={24} />} label="Edit Recipient List" title="Choose which recipients to include" disabled={!mm.recipients.length} onClick={() => { setFilter(''); setDialog('edit'); }} />
          <input ref={fileInput} type="file" accept=".csv,text/csv" aria-label="Recipient list file" style={{ display: 'none' }} onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            if (f.size > 2_000_000) { showEditorNotice('That list is over 2 MB. Use a shorter list.'); return; }
            void f.text().then((t) => { setCsv(t); load(t); if (!parseOk(t)) setDialog('type'); }).catch(() => showEditorNotice('That file could not be read.'));
          }} />
        </div>
      </div>

      <div className="kw-layout-section">
        <div className="kw-layout-caption"><TextCursorInput size={17} /> Write &amp; Insert Fields</div>
        <div className="kw-layout-controls" style={{ alignItems: 'center', gap: 2 }}>
          <div style={column}>
            <Small icon={<Highlighter size={14} aria-hidden />} label="Highlight Merge Fields" title="Shade every {{field}} in the document" pressed={mm.highlight} onClick={() => updateMailMerge({ highlight: !mm.highlight })} />
            <Small icon={<Contact size={14} aria-hidden />} label="Address Block" title="Insert the name and address fields" disabled={!has} onClick={() => insertLines(addressBlockFields(columns))} />
            <Dropdown small label="Greeting Line" icon={<MessageSquareText size={14} aria-hidden />} title="Insert a greeting such as Dear {{First name}},">
              {(closeMenu) => (
                <div role="menu" aria-label="Greeting Line">
                  {['Dear', 'Hello', 'Hi'].map((o) => (
                    <button key={o} type="button" role="menuitem" style={menuItem} onClick={() => { insertLines([greetingLine(columns, o)]); closeMenu(); }}>{greetingLine(columns, o)}</button>
                  ))}
                </div>
              )}
            </Dropdown>
          </div>
          <Dropdown label="Insert Merge Field" icon={<TextCursorInput size={24} />} title="Insert a column from your list, such as {{City}}">
            {(closeMenu) => (
              <div role="menu" aria-label="Insert Merge Field" style={{ maxHeight: 300, overflowY: 'auto' }}>
                {columns.length ? columns.map((c) => (
                  <button key={c} type="button" role="menuitem" style={menuItem} onClick={() => { insertLines([`{{${c}}}`]); closeMenu(); }}>{c}</button>
                )) : <p style={{ margin: 4, fontSize: 13 }}>Select recipients first. Their column headings appear here.</p>}
              </div>
            )}
          </Dropdown>
        </div>
      </div>

      <div className="kw-layout-section">
        <div className="kw-layout-caption"><Eye size={17} /> Preview Results</div>
        <div className="kw-layout-controls" style={{ alignItems: 'center', gap: 2 }}>
          <Large icon={<Eye size={24} />} label="Preview Results" title="See a letter with a recipient's details filled in" disabled={!has} pressed={dialog === 'preview'} onClick={() => { updateMailMerge({ previewing: true }); setDialog('preview'); }} />
          <div style={{ ...column, alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button type="button" aria-label="Previous recipient" disabled={!has || mm.current <= 0} onClick={() => go(-1)} style={{ ...field, padding: 3, cursor: 'pointer' }}><ChevronLeft size={14} /></button>
              <span aria-live="polite" style={{ fontSize: 12, minWidth: 48, textAlign: 'center' }}>{has ? `${Math.min(mm.current + 1, included.length)} of ${included.length}` : '0 of 0'}</span>
              <button type="button" aria-label="Next recipient" disabled={!has || mm.current >= included.length - 1} onClick={() => go(1)} style={{ ...field, padding: 3, cursor: 'pointer' }}><ChevronRight size={14} /></button>
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{current ? Object.values(current).filter(Boolean).slice(0, 2).join(' ') : 'No recipients yet'}</span>
          </div>
        </div>
      </div>

      <div className="kw-layout-section" style={{ borderRight: 'none' }}>
        <div className="kw-layout-caption"><FileStack size={17} /> Finish</div>
        <div className="kw-layout-controls" style={{ alignItems: 'center', gap: 2 }}>
          <Dropdown label="Finish & Merge" icon={<FileStack size={24} />} title="Make the finished letters">
            {(closeMenu) => (
              <>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                  Letters
                  <input type="number" aria-label="From recipient" min={1} max={Math.max(1, included.length)} value={first} onChange={(e) => setFirst(Number(e.target.value))} style={{ ...field, width: 64 }} />
                  to
                  <input type="number" aria-label="To recipient" min={1} max={Math.max(1, included.length)} value={last} onChange={(e) => setLast(Number(e.target.value))} style={{ ...field, width: 64 }} />
                </div>
                <div role="menu" aria-label="Finish & Merge">
                  <button type="button" role="menuitem" style={menuItem} disabled={!has} onClick={() => { closeMenu(); void mergeOne(); }}>
                    <span><strong>One Word document</strong><span style={hint}>Every letter in one file, one per page (like Word’s Edit Individual Documents)</span></span>
                  </button>
                  <button type="button" role="menuitem" style={menuItem} disabled={!has} onClick={() => { closeMenu(); void mergeSeparate(); }}>
                    <span><strong>Separate Word files (.zip)</strong><span style={hint}>One .docx per recipient</span></span>
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: 11, color: 'var(--text-secondary)', maxWidth: 260 }}>Up to {MAX_LETTERS} letters at a time. Everything is made on this device and no email is sent.</p>
              </>
            )}
          </Dropdown>
        </div>
      </div>

      {dialog && createPortal(
        <div ref={dialogRef} className="kw-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <section className="kw-dialog kw-tools-dialog" role="dialog" aria-modal="true" aria-labelledby="mailings-dialog-title" style={{ width: dialog === 'preview' || dialog === 'edit' ? 'min(760px, 94vw)' : 'min(520px, 94vw)' }}>
            <header>
              <h2 id="mailings-dialog-title">{({ type: 'Type a New List', edit: 'Edit Recipient List', preview: 'Preview Results', envelopes: 'Envelopes', labels: 'Labels' } as Record<string, string>)[dialog]}</h2>
              <button type="button" onClick={close} aria-label="Close">×</button>
            </header>

            {dialog === 'type' && (
              <>
                <p>Put column headings on the first line, then one person per line, separated by commas. Up to 1,000 people. The list stays on this device and is cleared when you reload.</p>
                <label>Recipients<textarea rows={9} value={csv} onChange={(e) => { setCsv(e.target.value); setError(''); }} spellCheck={false} /></label>
                {error && <p role="alert" style={{ color: 'var(--accent-error, #dc2626)' }}>{error}</p>}
                <button type="button" onClick={() => load(csv)}>Use this list</button>
              </>
            )}

            {dialog === 'edit' && (
              <>
                <label>Find a recipient<input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Name, city or any other detail" /></label>
                <div style={{ display: 'flex', gap: 8, margin: '4px 0 8px' }}>
                  <button type="button" onClick={() => updateMailMerge({ excluded: [], current: 0 })}>Include all</button>
                  <button type="button" onClick={() => updateMailMerge({ excluded: mm.recipients.map((_, i) => i), current: 0 })}>Include none</button>
                  <span style={{ alignSelf: 'center', fontSize: 13 }}>{included.length} of {mm.recipients.length} included</span>
                </div>
                <div style={{ maxHeight: '50vh', overflow: 'auto', border: '1px solid var(--border-color)', borderRadius: 6 }}>
                  <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13 }}>
                    <thead><tr><th style={{ padding: 6, textAlign: "left" }}>Include</th>{columns.map((c) => <th key={c} style={{ textAlign: 'left', padding: 6, whiteSpace: 'nowrap' }}>{c}</th>)}</tr></thead>
                    <tbody>
                      {shown.slice(0, 500).map(({ r, i }) => (
                        <tr key={i} style={{ borderTop: '1px solid var(--border-color)' }}>
                          <td style={{ padding: 6 }}>
                            <input type="checkbox" aria-label={`Include ${Object.values(r).filter(Boolean).slice(0, 2).join(' ')}`} checked={!mm.excluded.includes(i)}
                              onChange={(e) => updateMailMerge({ excluded: e.target.checked ? mm.excluded.filter((x) => x !== i) : [...mm.excluded, i], current: 0 })} style={{ padding: 0 }} />
                          </td>
                          {columns.map((c) => <td key={c} style={{ padding: 6, whiteSpace: 'pre-wrap' }}>{r[c]}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button type="button" style={{ marginTop: 10 }} onClick={close}>Done</button>
              </>
            )}

            {dialog === 'preview' && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <button type="button" aria-label="Previous recipient" disabled={mm.current <= 0} onClick={() => go(-1)}><ChevronLeft size={14} /></button>
                  <span aria-live="polite">Recipient {Math.min(mm.current + 1, included.length)} of {included.length}</span>
                  <button type="button" aria-label="Next recipient" disabled={mm.current >= included.length - 1} onClick={() => go(1)}><ChevronRight size={14} /></button>
                </div>
                {unmatched.length > 0 && <p role="alert" style={{ color: 'var(--accent-error, #dc2626)' }}>No matching column for: {unmatched.join(', ')}. Check the spelling against your list’s headings.</p>}
                <iframe title="Merged letter preview" sandbox="" srcDoc={preview} style={{ width: '100%', height: '60vh', border: '1px solid var(--border-color)', borderRadius: 6, background: '#fff' }} />
                <p style={{ fontSize: 12 }}>Read-only preview. Your template is unchanged.</p>
              </>
            )}

            {dialog === 'envelopes' && (
              <>
                <p>One envelope per page, addressed to {has ? `your ${included.length} included recipient${included.length === 1 ? '' : 's'}` : 'your recipients (select recipients first)'}. Only name and address columns are printed.</p>
                <label>Envelope size<select value={envelope} onChange={(e) => setEnvelope(e.target.value as EnvelopeSize)}>{(Object.keys(ENVELOPES) as EnvelopeSize[]).map((k) => <option key={k} value={k}>{ENVELOPES[k].label}</option>)}</select></label>
                <label>Return address (optional)<textarea rows={4} value={returnAddress} onChange={(e) => setReturnAddress(e.target.value)} placeholder={'Your name\nYour street\nTown, postcode'} /></label>
                <button type="button" disabled={!has} onClick={() => void saveEnvelopes()}>Save envelopes as Word</button>
              </>
            )}

            {dialog === 'labels' && (
              <>
                <p>Addresses laid out on a standard A4 label sheet. Only name and address columns are printed.</p>
                <label>Label sheet<select value={sheet} onChange={(e) => setSheet(e.target.value as LabelSheet)}>{(Object.keys(LABEL_SHEETS) as LabelSheet[]).map((k) => <option key={k} value={k}>{LABEL_SHEETS[k].label}</option>)}</select></label>
                <p style={{ fontSize: 12 }}>{has ? `${included.length} labels on ${Math.ceil(included.length / (LABEL_SHEETS[sheet].across * LABEL_SHEETS[sheet].down))} sheet(s).` : 'Select recipients first.'} Print at 100% (“Actual size”), not “Fit to page”.</p>
                <button type="button" disabled={!has} onClick={() => void saveLabels()}>Save labels as Word</button>
              </>
            )}
          </section>
        </div>,
        document.body,
      )}
    </fieldset>
  );
}

function parseOk(text: string): boolean {
  try { parseRecipients(text); return true; } catch { return false; }
}
