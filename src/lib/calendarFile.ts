import { parseIcs, type IcsImport } from './calendar';

const MAX_BYTES = 20_000_000;
const MAX_FILES = 100;

/**
 * Reads a calendar file chosen by the person: a single .ics file, or the .zip that
 * Google Calendar's "Export" downloads (one .ics file per calendar inside).
 */
export async function readCalendarFile(file: { name: string; size: number; arrayBuffer: () => Promise<ArrayBuffer>; text: () => Promise<string> }): Promise<IcsImport & { calendars: number }> {
  if (file.size > MAX_BYTES) throw new Error('That calendar file is too large to import.');
  const head = new Uint8Array(await file.arrayBuffer()).subarray(0, 4);
  const isZip = head[0] === 0x50 && head[1] === 0x4b && (head[2] === 3 || head[2] === 5);
  if (!isZip) return { ...parseIcs(await file.text()), calendars: 1 };
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const entries = Object.values(zip.files).filter((f) => !f.dir && /\.ics$/i.test(f.name) && !/(^|\/)__MACOSX\//.test(f.name)).slice(0, MAX_FILES);
  if (!entries.length) throw new Error('That .zip file has no calendar (.ics) files in it.');
  const out: IcsImport & { calendars: number } = { events: [], skipped: 0, skippedReasons: [], repeating: 0, zoneGuessed: 0, truncated: 0, calendars: 0 };
  let total = 0;
  for (const entry of entries) {
    const text = await entry.async('string');
    total += text.length;
    if (total > MAX_BYTES) throw new Error('The calendars in that .zip file are too large to import together.');
    let one: IcsImport;
    try { one = parseIcs(text); } catch { continue; }
    out.calendars++;
    out.events.push(...one.events);
    out.skipped += one.skipped; out.repeating += one.repeating; out.zoneGuessed += one.zoneGuessed; out.truncated += one.truncated;
    for (const r of one.skippedReasons) if (!out.skippedReasons.includes(r)) out.skippedReasons.push(r);
  }
  if (!out.calendars) throw new Error('None of the files in that .zip file could be read as a calendar.');
  return out;
}
