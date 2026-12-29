/**
 * Owner device check (KaiProofread Phase 17.1).
 *
 * Runs KaiWriter's own features on the device that opens it, and records what that device is, so
 * a result from the owner's Mac or iPhone is real hardware evidence and not a simulation. Checks
 * that need a person (KaiKeys, Apple Mail, Word) are listed with steps and recorded as the person
 * reports them. Everything stays on this device; the report is a file the person saves.
 */
import { planFixes, applyPlan } from './fixAll';
import type { WritingIssue } from './writingAssist';

export type CheckResult = 'pass' | 'fail' | 'info';
export interface AutoCheck { id: string; name: string; result: CheckResult; detail: string; ms?: number }

export interface DeviceFacts {
  userAgent: string;
  platform: string;
  /** Opened as an installed app (Home Screen, Dock or the desktop app), not a browser tab. */
  installed: boolean;
  desktopApp: boolean;
  online: boolean;
  screen: string;
  touch: boolean;
  /** What the browser says it is; the person confirms the actual device in the report. */
  looksLike: string;
}

export function deviceFacts(w: Window = window): DeviceFacts {
  const n = w.navigator;
  const ua = n.userAgent;
  const standalone = w.matchMedia?.('(display-mode: standalone)').matches || (n as Navigator & { standalone?: boolean }).standalone === true;
  const desktopApp = '__TAURI_INTERNALS__' in w;
  const touch = (n.maxTouchPoints ?? 0) > 0;
  return {
    userAgent: ua, platform: n.platform ?? '', installed: !!standalone || desktopApp, desktopApp, online: n.onLine,
    screen: `${w.screen?.width ?? 0}×${w.screen?.height ?? 0} at ${w.devicePixelRatio ?? 1}×`, touch, looksLike: describeDevice(ua, touch),
  };
}

/** A plain name for what the browser reports. iPads report themselves as Macs; touch tells them apart. */
export function describeDevice(ua: string, touch: boolean): string {
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'a browser';
  const system = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch) ? 'iPad' : /Macintosh/.test(ua) ? 'Mac' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows PC' : /Linux/.test(ua) ? 'Linux computer' : 'an unknown device';
  return `${browser} on ${system}`;
}

export interface CheckTools {
  /** Proofread text on this device with KaiProofread, with extra accepted words. */
  check: (text: string, accepted: string[]) => Promise<WritingIssue[]>;
  /** Write, read back and delete a test record in this device's document storage. */
  storage: () => Promise<boolean>;
  /** Storage the browser promises not to clear, and how much space is free. */
  persistence: () => Promise<{ persisted: boolean | null; freeMb: number | null }>;
  /** Whether the app's files, which include its dictionaries, are kept for use without the internet. */
  offline: () => Promise<{ worker: boolean; appFiles: boolean }>;
  /** Decode and re-encode a photograph on this device. */
  photo: () => Promise<{ width: number; height: number; bytes: number }>;
  /** Make a backup file in memory and read it back, without saving or restoring anything. */
  backup: () => Promise<{ documents: number; bytes: number }>;
  /** Whether this device can hand files to its share menu (for Mail). */
  canShare: () => boolean;
  now?: () => number;
}

const LARGE_WORDS = 25_000;
const largeText = () => {
  const s = 'The contractor will rewire the kitchen and fit new lighting before the end of the month. ';
  return s.repeat(Math.ceil(LARGE_WORDS / s.split(' ').length));
};

async function timed<T>(now: () => number, run: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const t = now(); const value = await run(); return { value, ms: Math.round(now() - t) };
}

/** Runs every automatic check. A check that throws is a fail with its message, never skipped. */
export async function runDeviceChecks(tools: CheckTools, onProgress?: (done: number, total: number) => void, online = true): Promise<AutoCheck[]> {
  const now = tools.now ?? (() => performance.now());
  const checks: [string, string, () => Promise<Omit<AutoCheck, 'id' | 'name'>>][] = [
    ['storage', 'Documents can be saved on this device', async () => {
      const ok = await tools.storage();
      return { result: ok ? 'pass' : 'fail', detail: ok ? 'A test record was saved, read back and deleted.' : 'The test record did not read back the same.' };
    }],
    ['persistence', 'This device keeps KaiWriter’s storage', async () => {
      const p = await tools.persistence();
      const free = p.freeMb === null ? 'free space unknown' : `about ${p.freeMb.toLocaleString('en-GB')} MB free for KaiWriter`;
      if (p.persisted === null) return { result: 'info', detail: `This browser does not say whether it may clear storage; ${free}. Keep regular backups.` };
      return { result: p.persisted ? 'pass' : 'info', detail: p.persisted ? `The browser will not clear KaiWriter’s storage on its own; ${free}.` : `The browser may clear storage if the device runs low on space; ${free}. Keep regular backups.` };
    }],
    ['offline', 'Ready to work without the internet', async () => {
      const o = await tools.offline();
      if (o.worker && o.appFiles) return { result: 'pass', detail: online ? 'KaiWriter’s files, with its dictionaries, are stored on this device. To prove it, turn on Airplane Mode and run the check again: spelling must still pass.' : 'Running with no internet connection: KaiWriter opened from this device’s own copy.' };
      return { result: 'fail', detail: !o.worker ? 'KaiWriter is not yet stored for offline use. Open it once while online, wait a minute, then reload.' : 'KaiWriter’s files are not stored yet. Reload once while online, then run the check again.' };
    }],
    ['proofread', 'Spelling and grammar on this device', async () => {
      const { value: issues, ms } = await timed(now, () => tools.check('We could of left earlier. Please recieve the parcel.', []));
      const found = ['could of', 'recieve'].filter((w) => issues.some((i) => i.original.toLowerCase() === w));
      return { result: found.length === 2 ? 'pass' : 'fail', ms, detail: found.length === 2 ? `Found “could of” and “recieve” in ${ms} ms on this device; no internet service is used.` : `Expected 2 mistakes, found ${found.length}.` };
    }],
    ['fix-all', 'One-click correction', async () => {
      const text = 'We could of left earlier. Please send the the report.';
      const fixed = applyPlan(text, planFixes(text, await tools.check(text, []), 'all').fixes);
      const want = 'We could have left earlier. Please send the report.';
      return { result: fixed === want ? 'pass' : 'fail', detail: fixed === want ? 'Fix All corrected both sure mistakes and nothing else.' : `Fix All gave “${fixed}”.` };
    }],
    ['vocabulary', 'Personal vocabulary is respected', async () => {
      // A real trade word (a short timber brace between joists) that the general dictionary lacks.
      const word = 'dwang';
      const text = `Fit a ${word} between the joists.`;
      const without = (await tools.check(text, [])).some((i) => i.original === word);
      const withWord = (await tools.check(text, [word])).some((i) => i.original === word);
      const ok = without && !withWord;
      return { result: ok ? 'pass' : 'fail', detail: ok ? 'The trade word “dwang” is marked until it is in a personal dictionary, then accepted. Your own dictionary was not changed.' : `Marked without the dictionary: ${without}; marked with it: ${withWord}.` };
    }],
    ['large', `A long document (${LARGE_WORDS.toLocaleString('en-GB')} words)`, async () => {
      const { ms } = await timed(now, () => tools.check(largeText(), []));
      return { result: ms < 15_000 ? 'pass' : 'fail', ms, detail: `Checked about 50 pages in ${(ms / 1000).toFixed(1)} s.${ms >= 15_000 ? ' That is slow enough to notice while working.' : ''}` };
    }],
    ['photo', 'Photographs', async () => {
      const p = await tools.photo();
      const ok = p.width > 0 && p.bytes > 0;
      return { result: ok ? 'pass' : 'fail', detail: ok ? `A test photograph was opened and saved again as a JPEG (${p.width}×${p.height}).` : 'The test photograph could not be opened.' };
    }],
    ['backup', 'Backup file', async () => {
      const b = await tools.backup();
      return { result: 'pass', detail: `A backup of ${b.documents} document${b.documents === 1 ? '' : 's'} (${(b.bytes / 1024).toFixed(0)} KB) was made and read back in memory. Nothing was saved or restored.` };
    }],
    ['share', 'Hand files to Mail', async () => {
      const ok = tools.canShare();
      return { result: 'info', detail: ok ? 'This device can give files to its share menu, so Mail can attach them.' : 'This device cannot give files to a share menu; download them, then attach them in Mail.' };
    }],
  ];
  const out: AutoCheck[] = [];
  for (const [i, [id, name, run]] of checks.entries()) {
    try { out.push({ id, name, ...(await run()) }); }
    catch (e) { out.push({ id, name, result: 'fail', detail: e instanceof Error ? e.message : String(e) }); }
    onProgress?.(i + 1, checks.length);
  }
  return out;
}

/** Checks a person carries out; the app cannot see Mail, Word or the KaiKeys keyboard. */
export const MANUAL_CHECKS: { id: string; name: string; steps: string }[] = [
  { id: 'mac-safari', name: 'Mac: Safari', steps: 'On your Mac, open kaiwriter.kainoter.com in Safari. Write a paragraph, add a table and a photograph, close the tab, open it again: the document is all there.' },
  { id: 'mac-app', name: 'Mac: installed app', steps: 'Open the installed KaiWriter app (Dock or Applications). It opens without a warning about the developer, and your documents are there.' },
  { id: 'iphone', name: 'iPhone', steps: 'On your iPhone, open KaiWriter from the Home Screen. Write, take a photo with Insert ▸ Take Photo, and turn the phone sideways: nothing is cut off.' },
  { id: 'kaikeys', name: 'KaiKeys keyboard', steps: 'On your iPhone, switch to the KaiKeys keyboard in KaiWriter and in Mail. Type “could of” and a trade word: corrections appear and typing keeps up.' },
  { id: 'mail', name: 'Apple Mail', steps: 'In a document, choose Send and export, prepare a PDF and a Word file, Share them to Mail and send them to yourself. Both open from the email.' },
  { id: 'office', name: 'Microsoft Word', steps: 'Open the Word file from the email in Microsoft Word: the headings, table, photograph and figures look right. Make a change, save it and open it in KaiWriter again.' },
  { id: 'offline', name: 'Working offline', steps: 'Turn on Airplane Mode. Open KaiWriter, open a document, write, and check spelling. Turn Airplane Mode off: nothing was lost.' },
  { id: 'large', name: 'A large real document', steps: 'Open your longest real Word document. Scrolling, typing and spelling checks keep up.' },
  { id: 'photos', name: 'Photographs from the camera', steps: 'Insert several photos straight from the camera roll, including a HEIC photo. They appear the right way up and reach the PDF.' },
  { id: 'vocabulary', name: 'Your trade words', steps: 'Add one of your trade words to the dictionary with Add to dictionary. It is no longer underlined, in this document or a new one.' },
  { id: 'fix-all', name: 'One-click grammar correction', steps: 'In a real document, choose Review ▸ Fix All. Check what changed, then Undo once: everything goes back.' },
  { id: 'restore', name: 'Backup restoration', steps: 'Settings ▸ Export protected backup. On another device or browser, Restore backup with the same password: your documents, brand and presentations come back.' },
];

export type ManualResult = 'pass' | 'fail' | 'not-tried';
export interface DeviceReport {
  format: 'kaiwriter-device-check'; version: 1; when: string; app: string;
  device: DeviceFacts; confirmedDevice: string;
  automatic: AutoCheck[];
  manual: { id: string; name: string; result: ManualResult; note: string }[];
}

export function buildReport(facts: DeviceFacts, confirmedDevice: string, automatic: AutoCheck[], manual: Record<string, { result: ManualResult; note: string }>, app: string, when = new Date()): DeviceReport {
  return {
    format: 'kaiwriter-device-check', version: 1, when: when.toISOString(), app, device: facts, confirmedDevice: confirmedDevice.trim().slice(0, 120),
    automatic,
    manual: MANUAL_CHECKS.map((c) => ({ id: c.id, name: c.name, result: manual[c.id]?.result ?? 'not-tried', note: (manual[c.id]?.note ?? '').trim().slice(0, 500) })),
  };
}

const MARK: Record<CheckResult | ManualResult, string> = { pass: 'PASS', fail: 'FAIL', info: 'NOTE', 'not-tried': 'NOT TRIED' };
/** The report as plain text, for reading or attaching to an email. */
export function reportText(r: DeviceReport): string {
  const d = new Date(r.when);
  const date = d.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return [
    'KaiWriter device check', `Run on ${date}, KaiWriter ${r.app}`, '',
    `Device (confirmed by the person running it): ${r.confirmedDevice || 'not confirmed'}`,
    `Browser reports: ${r.device.looksLike}${r.device.installed ? ', installed app' : ', browser tab'}${r.device.desktopApp ? ' (desktop app)' : ''}`,
    `Screen: ${r.device.screen}${r.device.touch ? ', touch screen' : ''}. ${r.device.online ? 'Online' : 'Offline'} when run.`,
    `User agent: ${r.device.userAgent}`, '',
    'Checked automatically on this device:',
    ...r.automatic.map((c) => `  [${MARK[c.result]}] ${c.name}: ${c.detail}`), '',
    'Checked by hand:',
    ...r.manual.map((c) => `  [${MARK[c.result]}] ${c.name}${c.note ? `: ${c.note}` : ''}`), '',
    'This report was made on the device it describes. It contains no document text.',
  ].join('\n');
}
