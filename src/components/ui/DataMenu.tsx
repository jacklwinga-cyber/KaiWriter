import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Database, Download, FileText, Upload } from 'lucide-react';
import styles from './DataMenu.module.css';
import { downloadBackup, restoreBackupFromFile } from '../../lib/backup';
import { importMarkdownAsDocument } from '../../lib/markdownImport';
import {
  ImportError,
  MAX_BACKUP_BYTES,
  MAX_DOCX_BYTES,
  MAX_MARKDOWN_BYTES,
  checkFile,
  friendlyError,
  looksBinary,
  processFiles,
  stripBom,
  summarizeBatch,
} from '../../lib/importGuards';

interface DataMenuProps {
  /** Called after any action that changed stored documents, so the caller can refresh its lists. */
  onChanged?: () => void | Promise<void>;
  /** Class for the trigger button, e.g. the sidebar button style. */
  className?: string;
}

type Message = { kind: 'ok' | 'error'; text: string };
type Outcome = { ok: boolean; text: string };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function DataMenu({ onChanged, className }: DataMenuProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [pos, setPos] = useState({ left: 0, bottom: 8 });

  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const markdownInputRef = useRef<HTMLInputElement>(null);
  const docxInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggle = () => {
    if (!open && buttonRef.current) {
      const r = buttonRef.current.getBoundingClientRect();
      setPos({ left: r.right + 8, bottom: Math.max(8, window.innerHeight - r.bottom) });
    }
    setOpen((o) => !o);
  };

  const run = async (task: () => Promise<Outcome>) => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await task();
      setMessage({ kind: result.ok ? 'ok' : 'error', text: result.text });
      try {
        await onChanged?.();
      } catch {
        // refresh failure should not hide the result of the action
      }
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Something went wrong.' });
    } finally {
      setBusy(false);
    }
  };

  const filesFrom = (e: ChangeEvent<HTMLInputElement>): File[] => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    return files;
  };

  const handleExport = () =>
    void run(async () => {
      await downloadBackup();
      return { ok: true, text: 'Backup downloaded.' };
    });

  const handleRestore = (e: ChangeEvent<HTMLInputElement>) => {
    const [file] = filesFrom(e);
    if (!file) return;
    void run(async () => {
      try {
        checkFile(file, { pattern: /\.json$/i, maxBytes: MAX_BACKUP_BYTES, kind: 'KaiWriter backup (.json)' });
        const r = await restoreBackupFromFile(file);
        const skipped = r.skipped ? `, skipped ${r.skipped} with newer local copies` : '';
        const failed = r.failed ? `, ${r.failed} could not be restored` : '';
        return { ok: r.failed === 0, text: `Restored ${plural(r.restored, 'document')}${skipped}${failed}.` };
      } catch (err) {
        throw new Error(friendlyError(err, file.name));
      }
    });
  };

  const handleMarkdown = (e: ChangeEvent<HTMLInputElement>) => {
    const files = filesFrom(e);
    if (files.length === 0) return;
    void run(async () => {
      const outcome = await processFiles(files, async (f) => {
        checkFile(f, { pattern: /\.(md|markdown|txt)$/i, maxBytes: MAX_MARKDOWN_BYTES, kind: 'Markdown or text' });
        const text = stripBom(await f.text());
        if (looksBinary(text)) throw new ImportError(`"${f.name}" does not look like a text file.`);
        if (!text.trim()) throw new ImportError(`"${f.name}" has no text in it.`);
        await importMarkdownAsDocument(text, f.name.replace(/\.(md|markdown|txt)$/i, ''));
      });
      return summarizeBatch('Markdown file', files.length, outcome);
    });
  };

  const handleDocx = (e: ChangeEvent<HTMLInputElement>) => {
    const files = filesFrom(e);
    if (files.length === 0) return;
    void run(async () => {
      let skippedImages = 0;
      const outcome = await processFiles(files, async (f) => {
        checkFile(f, { pattern: /\.docx$/i, maxBytes: MAX_DOCX_BYTES, kind: 'Word (.docx)' });
        const { importDocxFile } = await import('../../lib/docxImport');
        skippedImages += (await importDocxFile(f)).skippedImages;
      });
      const result = summarizeBatch('Word file', files.length, outcome);
      if (skippedImages > 0) {
        result.text += ` ${plural(skippedImages, 'image')} could not be imported.`;
      }
      return result;
    });
  };

  return (
    <div ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={className ?? styles.trigger}
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Backup and import"
      >
        <Database size={20} />
        Data
      </button>

      <input ref={backupInputRef} type="file" accept=".json,application/json" hidden onChange={handleRestore} />
      <input ref={markdownInputRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" multiple hidden onChange={handleMarkdown} />
      <input ref={docxInputRef} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple hidden onChange={handleDocx} />

      {open && (
        <div className={styles.popover} role="menu" style={{ left: pos.left, bottom: pos.bottom }}>
          <button type="button" role="menuitem" className={styles.item} disabled={busy} onClick={handleExport}>
            <Download size={16} /> Export backup
          </button>
          <button type="button" role="menuitem" className={styles.item} disabled={busy} onClick={() => backupInputRef.current?.click()}>
            <Upload size={16} /> Restore backup
          </button>
          <div className={styles.divider} />
          <button type="button" role="menuitem" className={styles.item} disabled={busy} onClick={() => markdownInputRef.current?.click()}>
            <FileText size={16} /> Import Markdown
          </button>
          <button type="button" role="menuitem" className={styles.item} disabled={busy} onClick={() => docxInputRef.current?.click()}>
            <FileText size={16} /> Import Word (.docx)
          </button>
          {(busy || message) && (
            <p
              role="status"
              className={`${styles.message} ${message?.kind === 'error' ? styles.error : ''}`}
            >
              {busy ? 'Working…' : message?.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
