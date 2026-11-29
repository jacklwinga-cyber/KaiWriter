/** Error whose message is safe to show to the user as-is. */
export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}

export const MAX_MARKDOWN_BYTES = 5 * 1024 * 1024;
export const MAX_DOCX_BYTES = 25 * 1024 * 1024;
export const MAX_BACKUP_BYTES = 200 * 1024 * 1024;

function formatBytes(n: number): string {
  return n >= 1024 * 1024 ? `${Math.round(n / 1024 / 1024)} MB` : `${Math.round(n / 1024)} KB`;
}

export interface FileRule {
  pattern: RegExp;
  maxBytes: number;
  kind: string;
}

/** Throws ImportError if the file has the wrong extension, is empty or is too large. */
export function checkFile(file: File, rule: FileRule): void {
  if (!rule.pattern.test(file.name)) {
    throw new ImportError(`"${file.name}" is not a ${rule.kind} file.`);
  }
  if (file.size === 0) throw new ImportError(`"${file.name}" is empty.`);
  if (file.size > rule.maxBytes) {
    throw new ImportError(`"${file.name}" is too large (limit ${formatBytes(rule.maxBytes)}).`);
  }
}

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Heuristic: true when decoded text is mostly NUL bytes or replacement characters. */
export function looksBinary(text: string): boolean {
  const sample = text.slice(0, 4096);
  if (sample.length === 0) return false;
  if (sample.includes('\u0000')) return true;
  let bad = 0;
  for (const ch of sample) if (ch === '\uFFFD') bad++;
  return bad / sample.length > 0.02;
}

/** Turn any thrown value into a short message a person can act on. */
export function friendlyError(err: unknown, fileName: string): string {
  if (err instanceof ImportError) return err.message;
  const raw = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';
  if (name === 'QuotaExceededError' || /quota/i.test(raw)) {
    return 'Browser storage is full. Export a backup, free some space and try again.';
  }
  if (/dynamically imported module|cannot find module|failed to resolve import/i.test(raw)) {
    return 'Word import is not installed yet. Run "npm install mammoth" and restart the app.';
  }
  if (/central directory|not a valid zip|corrupt|zip file|end of data/i.test(raw)) {
    return `"${fileName}" could not be opened. It may be corrupt, password-protected, or an old .doc file renamed to .docx.`;
  }
  return `Could not read "${fileName}": ${raw}`;
}

export interface BatchOutcome {
  succeeded: number;
  failures: string[];
}

/** Run handler on each file in order; a failure on one file never stops the rest. */
export async function processFiles(
  files: File[],
  handler: (file: File) => Promise<void>,
): Promise<BatchOutcome> {
  const failures: string[] = [];
  let succeeded = 0;
  for (const file of files) {
    try {
      await handler(file);
      succeeded++;
    } catch (err) {
      failures.push(friendlyError(err, file.name));
    }
  }
  return { succeeded, failures };
}

export function summarizeBatch(
  noun: string,
  total: number,
  outcome: BatchOutcome,
): { ok: boolean; text: string } {
  const plural = (n: number) => `${n} ${noun}${n === 1 ? '' : 's'}`;
  if (outcome.failures.length === 0) {
    return { ok: true, text: `Imported ${plural(outcome.succeeded)}.` };
  }
  const shown = outcome.failures.slice(0, 3).join(' ');
  const more = outcome.failures.length > 3 ? ` …and ${outcome.failures.length - 3} more.` : '';
  const head = outcome.succeeded > 0 ? `Imported ${outcome.succeeded} of ${total}. ` : '';
  return { ok: false, text: `${head}${shown}${more}` };
}
