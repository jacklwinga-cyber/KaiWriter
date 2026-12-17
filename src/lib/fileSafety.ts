/**
 * File safety checks run before KaiWriter opens, reads or converts a file.
 *
 * Everything happens on this device. The checks look at what a file really is and how it is
 * built, not at its name alone:
 * - dangerous: programs, shortcuts and scripts disguised as documents (invoice.pdf.exe,
 *   right-to-left name tricks, a ".docx" that is really a Windows program);
 * - corrupt or defective: empty, cut-off or wrongly labelled files, and archives that are
 *   missing the parts their format needs;
 * - risky content: macros, embedded programs, PDF scripts and launch actions, remote
 *   templates, password protection and "zip bombs" that expand to huge sizes.
 *
 * This is not antivirus: it does not know individual viruses. It stops the file types and
 * structures that attacks rely on, and KaiWriter never runs macros, scripts or programs.
 */

export type SafetyLevel = 'safe' | 'caution' | 'blocked';
export type SafetyKind = 'dangerous' | 'corrupt' | 'active' | 'protected' | 'mismatch';
export interface SafetyFinding { level: Exclude<SafetyLevel, 'safe'>; kind: SafetyKind; message: string }
export interface SafetyReport { name: string; size: number; level: SafetyLevel; detected: string; findings: SafetyFinding[] }

/** Files that are programs or run code when opened by the operating system. */
const PROGRAM_EXTENSIONS = new Set(['exe', 'scr', 'com', 'pif', 'cpl', 'msi', 'msp', 'mst', 'dll', 'sys', 'drv', 'ocx', 'lnk', 'url', 'scf', 'hta', 'vbs', 'vbe', 'jse', 'wsf', 'wsh', 'wsc', 'reg', 'inf', 'jar', 'apk', 'xapk', 'aab', 'app', 'appx', 'appxbundle', 'msix', 'msixbundle', 'dmg', 'pkg', 'mpkg', 'deb', 'rpm', 'iso', 'img', 'vhd', 'vhdx', 'gadget', 'application', 'chm', 'library-ms', 'settingcontent-ms', 'command', 'workflow', 'action', 'run', 'elf', 'xll', 'appref-ms', 'mde', 'ade', 'adp', 'ins', 'isp', 'cer', 'crt', 'der', 'msc', 'diagcab', 'ps1xml', 'psc1', 'psd1', 'psm1', 'pyz', 'pyw']);
/** Scripts KaiWriter can show as text. Safe to read; dangerous if someone runs them. */
const SCRIPT_EXTENSIONS = new Set(['js', 'mjs', 'bat', 'cmd', 'ps1', 'sh', 'py', 'rb', 'pl', 'php', 'vb', 'lua']);
const DOCUMENT_LOOKALIKES = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'odt', 'jpg', 'jpeg', 'png', 'gif', 'zip', 'eml', 'msg', 'html', 'htm', 'csv', 'mp3', 'mp4', 'mov', 'wav']);

const ZIP_TYPES: Record<string, { label: string; required?: string[] }> = {
  docx: { label: 'Word document', required: ['word/document.xml'] }, dotx: { label: 'Word template', required: ['word/document.xml'] },
  docm: { label: 'Word macro document', required: ['word/document.xml'] }, dotm: { label: 'Word macro template', required: ['word/document.xml'] },
  xlsx: { label: 'Excel workbook', required: ['xl/workbook.xml'] }, xlsm: { label: 'Excel macro workbook', required: ['xl/workbook.xml'] }, xlsb: { label: 'Excel binary workbook', required: ['xl/workbook.bin'] },
  pptx: { label: 'PowerPoint presentation', required: ['ppt/presentation.xml'] }, pptm: { label: 'PowerPoint macro presentation', required: ['ppt/presentation.xml'] },
  ppsx: { label: 'PowerPoint show', required: ['ppt/presentation.xml'] }, potx: { label: 'PowerPoint template', required: ['ppt/presentation.xml'] },
  odt: { label: 'OpenDocument text', required: ['content.xml'] }, ods: { label: 'OpenDocument spreadsheet', required: ['content.xml'] }, odp: { label: 'OpenDocument presentation', required: ['content.xml'] },
  epub: { label: 'EPUB ebook', required: ['META-INF/container.xml'] }, cbz: { label: 'Comic book archive' },
};
const OLE_TYPES: Record<string, string> = { doc: 'Word 97–2003 document', xls: 'Excel 97–2003 workbook', ppt: 'PowerPoint 97–2003 presentation', msg: 'Outlook message' };
const IMAGE_TYPES = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'tif', 'tiff']);
const TEXT_TYPES = new Set(['txt', 'md', 'markdown', 'html', 'htm', 'csv', 'tsv', 'json', 'xml', 'yaml', 'yml', 'log', 'ini', 'cfg', 'conf', 'toml', 'env', 'tex', 'srt', 'vtt', 'svg', 'eml', 'kaiwriter', 'fb2', 'css', 'scss', 'sql', 'properties', 'gradle', 'ts', 'tsx', 'jsx', 'java', 'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs', 'swift', 'kt', 'r', ...SCRIPT_EXTENSIONS]);

/** Archives: refuse anything that would expand past these sizes or squeeze more than 200:1 overall. */
const ZIP_MAX_EXPANDED = 300 * 1024 * 1024;
const ZIP_MAX_ENTRIES = 20000;
const ZIP_MAX_RATIO = 200;

const ascii = (b: Uint8Array, from: number, length: number) => { let s = ''; for (let i = from; i < Math.min(b.length, from + length); i++) s += String.fromCharCode(b[i]); return s; };
const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);
const latin1 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return s; };
const utf16 = (text: string) => Array.from(text).map((c) => c + '\0').join('');

export function extensionOf(name: string): string { const m = /\.([^./\\]+)$/.exec(name.trim()); return m ? m[1].toLowerCase() : ''; }

/** What the bytes really are, from their signature. */
export function detectFileType(b: Uint8Array): string {
  if (startsWith(b, [0x4d, 0x5a])) return 'windows-program';
  if (startsWith(b, [0x7f, 0x45, 0x4c, 0x46])) return 'linux-program';
  if ([[0xfe, 0xed, 0xfa, 0xce], [0xfe, 0xed, 0xfa, 0xcf], [0xce, 0xfa, 0xed, 0xfe], [0xcf, 0xfa, 0xed, 0xfe]].some((s) => startsWith(b, s))) return 'mac-program';
  if (startsWith(b, [0xca, 0xfe, 0xba, 0xbe])) return 'program';
  if (startsWith(b, [0x4c, 0x00, 0x00, 0x00, 0x01, 0x14, 0x02, 0x00])) return 'windows-shortcut';
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04]) || startsWith(b, [0x50, 0x4b, 0x05, 0x06])) return 'zip';
  if (startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return 'ole';
  if (ascii(b, 0, 1024).includes('%PDF-')) return 'pdf';
  if (ascii(b, 0, 5) === '{\\rtf') return 'rtf';
  if ((b[0] === 0xdb || b[0] === 0x9b) && b[1] === 0xa5) return 'old-word';
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47])) return 'png';
  if (startsWith(b, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (ascii(b, 0, 4) === 'GIF8') return 'gif';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  if (ascii(b, 0, 2) === 'BM') return 'bmp';
  if (startsWith(b, [0x49, 0x49, 0x2a, 0x00]) || startsWith(b, [0x4d, 0x4d, 0x00, 0x2a])) return 'tiff';
  if (ascii(b, 4, 4) === 'ftyp' && /avi[fs]|mif1|heic/.test(ascii(b, 8, 4))) return 'avif';
  if (ascii(b, 60, 8) === 'BOOKMOBI') return 'mobi';
  if (startsWith(b, [0x1f, 0x8b])) return 'gzip';
  if (ascii(b, 0, 6) === '7z\xbc\xaf\x27\x1c') return '7z';
  if (ascii(b, 0, 4) === 'Rar!') return 'rar';
  if (ascii(b, 0, 2) === '#!') return 'script';
  return looksBinary(b) ? 'binary' : 'text';
}

function looksBinary(b: Uint8Array): boolean {
  const sample = b.subarray(0, 8192);
  // UTF-16 text has many NULs, but starts with a byte-order mark.
  if (startsWith(sample, [0xff, 0xfe]) || startsWith(sample, [0xfe, 0xff])) return false;
  let control = 0;
  for (const c of sample) { if (c === 0) return true; if (c < 9 || (c > 13 && c < 32)) control++; }
  return sample.length > 0 && control / sample.length > 0.1;
}

const PROGRAM_TYPES = new Set(['windows-program', 'linux-program', 'mac-program', 'program', 'windows-shortcut']);
const TYPE_LABELS: Record<string, string> = {
  'windows-program': 'Windows program', 'linux-program': 'Linux program', 'mac-program': 'Mac program', program: 'program', 'windows-shortcut': 'Windows shortcut', 'old-word': 'Word for DOS or Word 2 document',
  zip: 'ZIP-based file', ole: 'Microsoft Office 97–2003 file', pdf: 'PDF', rtf: 'Rich Text', png: 'PNG picture', jpeg: 'JPEG picture', gif: 'GIF picture', webp: 'WebP picture',
  bmp: 'BMP picture', tiff: 'TIFF picture', avif: 'AVIF picture', mobi: 'Kindle ebook', gzip: 'compressed archive', '7z': '7-Zip archive', rar: 'RAR archive', script: 'script', binary: 'unknown binary data', text: 'text',
};

/** Name-only checks, for e-mail attachments before anyone opens them. */
export function inspectName(name: string): SafetyFinding[] {
  const findings: SafetyFinding[] = [];
  if (/[\u202a-\u202e\u2066-\u2069\u200e\u200f]/.test(name)) findings.push({ level: 'blocked', kind: 'dangerous', message: 'The file name hides its real type with right-to-left characters, a common trick to disguise programs.' });
  const parts = name.trim().toLowerCase().split('.').map((p) => p.trim());
  const ext = parts.length > 1 ? parts[parts.length - 1] : '';
  if (PROGRAM_EXTENSIONS.has(ext)) {
    const inner = parts.length > 2 ? parts[parts.length - 2] : '';
    findings.push({ level: 'blocked', kind: 'dangerous', message: DOCUMENT_LOOKALIKES.has(inner)
      ? `This is a program (.${ext}) disguised as a .${inner} file. Don't open it outside KaiWriter either.`
      : `.${ext} files are programs or system files. KaiWriter never opens or runs them.` });
  } else if (SCRIPT_EXTENSIONS.has(ext)) {
    findings.push({ level: 'caution', kind: 'active', message: `This is a script (.${ext}). KaiWriter shows it as plain text and never runs it; don't run it unless you trust the sender.` });
  }
  if (/\s{5,}\.[a-z0-9]+$/i.test(name)) findings.push({ level: 'caution', kind: 'dangerous', message: 'The file name pads spaces before its extension, a trick used to hide the real file type.' });
  return findings;
}

function findEndOfCentralDirectory(b: Uint8Array): number {
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) return i;
  return -1;
}

interface ZipEntry { name: string; compressed: number; size: number; encrypted: boolean }
function readZipDirectory(b: Uint8Array): ZipEntry[] | null {
  const end = findEndOfCentralDirectory(b);
  if (end < 0) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (at === 0xffffffff || count === 0xffff) return []; // ZIP64: too big for a document; the size limits elsewhere apply.
  const entries: ZipEntry[] = [];
  const decoder = new TextDecoder();
  for (let i = 0; i < count && i < ZIP_MAX_ENTRIES + 1; i++) {
    if (at + 46 > b.length || view.getUint32(at, true) !== 0x02014b50) return null;
    const flags = view.getUint16(at + 8, true);
    const nameLength = view.getUint16(at + 28, true), extra = view.getUint16(at + 30, true), comment = view.getUint16(at + 32, true);
    entries.push({ name: decoder.decode(b.subarray(at + 46, at + 46 + nameLength)), compressed: view.getUint32(at + 20, true), size: view.getUint32(at + 24, true), encrypted: (flags & 1) === 1 });
    at += 46 + nameLength + extra + comment;
  }
  return entries;
}

async function inspectZip(b: Uint8Array, ext: string, findings: SafetyFinding[]): Promise<void> {
  const entries = readZipDirectory(b);
  if (!entries) { findings.push({ level: 'blocked', kind: 'corrupt', message: 'The file is damaged or incomplete (its archive index is missing). It may not have finished downloading.' }); return; }
  if (entries.length > ZIP_MAX_ENTRIES) { findings.push({ level: 'blocked', kind: 'dangerous', message: 'The file holds an unusually large number of parts, a sign of an archive built to overload apps.' }); return; }
  const expanded = entries.reduce((sum, e) => sum + e.size, 0);
  const packed = Math.max(1, entries.reduce((sum, e) => sum + e.compressed, 0));
  if (expanded > ZIP_MAX_EXPANDED || (expanded > 20 * 1024 * 1024 && expanded / packed > ZIP_MAX_RATIO)) {
    findings.push({ level: 'blocked', kind: 'dangerous', message: `The file would expand to ${Math.round(expanded / 1048576)} MB from ${Math.max(1, Math.round(packed / 1048576))} MB, a "zip bomb" built to overload apps.` });
    return;
  }
  const names = entries.map((e) => e.name);
  if (names.some((n) => n.startsWith('/') || n.split(/[\\/]/).includes('..'))) findings.push({ level: 'caution', kind: 'dangerous', message: 'Some parts have paths that point outside the file. KaiWriter ignores them.' });
  if (entries.some((e) => e.encrypted) || names.includes('EncryptedPackage')) findings.push({ level: 'blocked', kind: 'protected', message: 'The file is password protected. Remove the password in the app that made it, then open it again.' });
  const type = ZIP_TYPES[ext];
  const missing = type?.required?.filter((r) => !names.includes(r)) ?? [];
  if (missing.length) findings.push({ level: 'blocked', kind: 'corrupt', message: `The file is damaged: it is missing ${missing.join(', ')}, which every ${type!.label} needs.` });
  if (names.some((n) => /(^|\/)vbaProject\.bin$/i.test(n)) || ['docm', 'dotm', 'xlsm', 'pptm'].includes(ext)) findings.push({ level: 'caution', kind: 'active', message: 'The file contains macros (programs inside the document). KaiWriter never runs them and doesn\'t keep them.' });
  const program = names.find((n) => PROGRAM_EXTENSIONS.has(extensionOf(n)) || SCRIPT_EXTENSIONS.has(extensionOf(n)));
  if (program) findings.push({ level: 'caution', kind: 'dangerous', message: `The file carries a program or script inside it (${program.split('/').pop()}). KaiWriter never opens it.` });
  if (names.some((n) => /oleObject\d*\.bin$|\/embeddings\//i.test(n))) findings.push({ level: 'caution', kind: 'active', message: 'The file has embedded objects from other apps. KaiWriter doesn\'t open them.' });
  if (names.some((n) => /activeX/i.test(n))) findings.push({ level: 'caution', kind: 'active', message: 'The file has ActiveX controls. KaiWriter never runs them.' });
  // Relationships that fetch something from the internet when Word opens the file (remote templates, linked frames).
  const rels = entries.filter((e) => /\.rels$/i.test(e.name) && e.size < 2 * 1024 * 1024).map((e) => e.name);
  if (rels.length) {
    try {
      const { default: JSZip } = await import('jszip');
      const zip = await JSZip.loadAsync(b);
      for (const name of rels.slice(0, 200)) {
        const xml = await zip.file(name)?.async('string');
        if (xml && /<Relationship\b[^>]*Type="[^"]*\/(attachedTemplate|frame|oleObject|subDocument)"[^>]*TargetMode="External"|<Relationship\b[^>]*TargetMode="External"[^>]*Type="[^"]*\/(attachedTemplate|frame|oleObject|subDocument)"/i.test(xml)) {
          findings.push({ level: 'caution', kind: 'dangerous', message: 'The file tries to load a template or object from the internet when it opens, a known attack method. KaiWriter never loads it.' });
          break;
        }
      }
    } catch { findings.push({ level: 'blocked', kind: 'corrupt', message: 'The file is damaged: parts of it can\'t be read.' }); }
  }
}

function inspectOle(b: Uint8Array, ext: string, findings: SafetyFinding[]): void {
  if (b.length < 1536) { findings.push({ level: 'blocked', kind: 'corrupt', message: 'The file is too short to be a complete Office file. It may be damaged or incomplete.' }); return; }
  // An Outlook message holds the e-mail's own text, which may mention these words; its attachments are checked one by one.
  if (ext === 'msg') return;
  const text = latin1(b);
  if (text.includes(utf16('EncryptedPackage')) || text.includes(utf16('EncryptionInfo'))) findings.push({ level: 'blocked', kind: 'protected', message: 'The file is password protected. Remove the password in the app that made it, then open it again.' });
  if (text.includes(utf16('_VBA_PROJECT')) || text.includes(utf16('Macros'))) findings.push({ level: 'caution', kind: 'active', message: 'The file contains macros (programs inside the document). KaiWriter never runs them and doesn\'t keep them.' });
  if (text.includes(utf16('\u0001Ole10Native'))) findings.push({ level: 'caution', kind: 'active', message: 'The file has an embedded package, which can hide a program. KaiWriter doesn\'t open it.' });
}

function inspectPdf(b: Uint8Array, findings: SafetyFinding[]): void {
  const tail = ascii(b, Math.max(0, b.length - 2048), 2048);
  if (!tail.includes('%%EOF')) findings.push({ level: 'caution', kind: 'corrupt', message: 'The PDF looks cut off (its end marker is missing). Some pages may be missing or fail to show.' });
  // Look only at the PDF's structure: compressed page and picture data can contain any bytes. (Dictionaries
  // packed inside compressed object streams are not seen; KaiWriter never runs PDF actions either way.)
  const text = latin1(b).replace(/stream\r?\n[\s\S]*?endstream/g, 'stream endstream');
  const name = (n: string) => new RegExp(`/${n}(?=[\\s/<>\\[\\](){}%])`).test(text);
  if (name('Launch')) findings.push({ level: 'caution', kind: 'dangerous', message: 'The PDF tries to launch programs or files. KaiWriter blocks this; don\'t allow it in other PDF apps.' });
  if (name('JavaScript') || name('JS')) findings.push({ level: 'caution', kind: 'active', message: 'The PDF contains JavaScript. KaiWriter never runs it.' });
  if (name('EmbeddedFiles') || name('EmbeddedFile')) findings.push({ level: 'caution', kind: 'active', message: 'The PDF has files attached inside it. KaiWriter doesn\'t open them.' });
  if (name('RichMedia') || name('XFA')) findings.push({ level: 'caution', kind: 'active', message: 'The PDF has interactive media or forms that KaiWriter shows as static pages.' });
  if (name('Encrypt')) findings.push({ level: 'caution', kind: 'protected', message: 'The PDF is encrypted. It may ask for a password or limit copying.' });
}

function inspectRtf(b: Uint8Array, findings: SafetyFinding[]): void {
  const text = latin1(b);
  if (/\\objdata\b/.test(text)) findings.push({ level: 'caution', kind: /\\objupdate\b/.test(text) ? 'dangerous' : 'active', message: 'The file has embedded objects, a method often used in attacks. KaiWriter doesn\'t open them.' });
  let depth = 0;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (c === '\\') { i++; continue; } if (c === '{') depth++; else if (c === '}') depth--; }
  if (depth > 0) findings.push({ level: 'caution', kind: 'corrupt', message: 'The file looks cut off (some sections are never closed). The end of the document may be missing.' });
}

function inspectImage(b: Uint8Array, type: string, findings: SafetyFinding[]): void {
  const tail = b.subarray(Math.max(0, b.length - 64));
  if (type === 'png' && !ascii(tail, 0, tail.length).includes('IEND')) findings.push({ level: 'caution', kind: 'corrupt', message: 'The picture looks cut off; part of it may be missing.' });
  if (type === 'jpeg' && !Array.from(tail).some((v, i) => v === 0xff && tail[i + 1] === 0xd9)) findings.push({ level: 'caution', kind: 'corrupt', message: 'The picture looks cut off; part of it may be missing.' });
}

function inspectText(b: Uint8Array, ext: string, findings: SafetyFinding[]): void {
  const text = new TextDecoder().decode(b.subarray(0, 2 * 1024 * 1024));
  if (['html', 'htm', 'svg', 'xml', 'md', 'markdown'].includes(ext) && /<script\b|<[a-z][^>]*\son[a-z]+\s*=|javascript:/i.test(text)) findings.push({ level: 'caution', kind: 'active', message: 'The file contains scripts or active content. KaiWriter removes them and never runs them.' });
  if (/<!ENTITY\b/i.test(text)) findings.push({ level: 'caution', kind: 'dangerous', message: 'The file declares XML entities, which can be used to overload apps. KaiWriter doesn\'t expand them.' });
  if (ext === 'eml' && !/^[\w-]+:/m.test(text.slice(0, 4096))) findings.push({ level: 'caution', kind: 'corrupt', message: 'The e-mail has no headers; it may be damaged or not an e-mail file.' });
}

function expectedFamily(ext: string): string | null {
  if (ZIP_TYPES[ext]) return 'zip';
  if (OLE_TYPES[ext]) return 'ole';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'rtf') return 'rtf';
  if (IMAGE_TYPES.has(ext)) return 'image';
  if (TEXT_TYPES.has(ext)) return 'text';
  return null;
}
const IMAGE_SIGNATURES = new Set(['png', 'jpeg', 'gif', 'webp', 'bmp', 'tiff', 'avif']);

/** Checks a file's bytes. */
export async function inspectBytes(name: string, bytes: ArrayBuffer | Uint8Array): Promise<SafetyReport> {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const ext = extensionOf(name);
  const findings = inspectName(name);
  if (b.length === 0) {
    findings.push({ level: 'blocked', kind: 'corrupt', message: 'The file is empty (0 bytes). It may not have finished downloading or saving.' });
    return finish(name, b.length, 'empty file', findings);
  }
  const type = detectFileType(b);
  const family = expectedFamily(ext);
  if (PROGRAM_TYPES.has(type)) {
    if (!PROGRAM_EXTENSIONS.has(ext)) findings.push({ level: 'blocked', kind: 'dangerous', message: `This is really a ${TYPE_LABELS[type]}${ext ? `, not a .${ext} file` : ''}. KaiWriter never opens or runs programs.` });
    return finish(name, b.length, type, findings);
  }
  if (type === 'script' && family !== 'text') findings.push({ level: 'caution', kind: 'mismatch', message: `This is really a script, not a .${ext} file. KaiWriter shows it only as text.` });
  // Wrongly labelled files: the name says one thing, the bytes another.
  if (family === 'zip' && type === 'ole') {
    if (!findings.some((f) => f.kind === 'protected')) inspectOle(b, ext, findings);
    if (!findings.some((f) => f.kind === 'protected')) findings.push({ level: 'caution', kind: 'mismatch', message: `This is an older Office 97–2003 file named .${ext}. Rename it to .${ext.startsWith('x') ? 'xls' : ext.startsWith('p') ? 'ppt' : 'doc'} if it doesn't open.` });
  } else if (family === 'ole' && type === 'zip') {
    findings.push({ level: 'caution', kind: 'mismatch', message: `This is a newer Office file named .${ext}. Rename it to .${ext}x if it doesn't open.` });
  } else if (family === 'image' && !IMAGE_SIGNATURES.has(type)) {
    findings.push({ level: 'blocked', kind: type === 'binary' || type === 'text' ? 'corrupt' : 'mismatch', message: type === 'binary' || type === 'text' ? 'The picture is damaged or not really a picture.' : `This is really a ${TYPE_LABELS[type] ?? type}, not a picture.` });
  } else if (family && family !== 'text' && family !== 'image' && type !== family && !(family === 'ole' && type === 'old-word')) {
    findings.push({ level: 'blocked', kind: type === 'binary' || type === 'text' ? 'corrupt' : 'mismatch', message: type === 'binary' || type === 'text'
      ? `The file is damaged or isn't really a .${ext} file (its contents don't match the format).`
      : `This is really a ${TYPE_LABELS[type] ?? type}, not a .${ext} file.` });
  } else if (family === 'text' && type !== 'text' && type !== 'script') {
    findings.push({ level: 'caution', kind: type === 'binary' ? 'corrupt' : 'mismatch', message: type === 'binary' ? 'The file contains binary data, so it may be damaged or not a text file. Some characters may look wrong.' : `This is really a ${TYPE_LABELS[type] ?? type}, not a text file.` });
  }
  if (type === 'zip') await inspectZip(b, ext, findings);
  else if (type === 'ole' && family !== 'zip') inspectOle(b, ext, findings);
  else if (type === 'pdf') inspectPdf(b, findings);
  else if (type === 'rtf') inspectRtf(b, findings);
  else if (IMAGE_SIGNATURES.has(type)) inspectImage(b, type, findings);
  else if (type === 'text' && family === 'text') inspectText(b, ext, findings);
  return finish(name, b.length, type, findings);
}

/** Checks a file chosen by the person, a dropped file or an e-mail attachment. */
export async function inspectFile(file: Pick<File, 'name' | 'size' | 'arrayBuffer'>, maxBytes = 100 * 1024 * 1024): Promise<SafetyReport> {
  if (file.size > maxBytes) return finish(file.name, file.size, 'large file', [...inspectName(file.name), { level: 'blocked', kind: 'corrupt', message: `The file is larger than ${Math.round(maxBytes / 1048576)} MB, too big to check and open safely.` }]);
  try {
    return await inspectBytes(file.name, await file.arrayBuffer());
  } catch {
    return finish(file.name, file.size, 'unreadable', [{ level: 'blocked', kind: 'corrupt', message: 'The file can\'t be read. It may be damaged, still downloading or stored online only.' }]);
  }
}

function finish(name: string, size: number, type: string, findings: SafetyFinding[]): SafetyReport {
  const unique = findings.filter((f, i) => findings.findIndex((g) => g.message === f.message) === i);
  const level: SafetyLevel = unique.some((f) => f.level === 'blocked') ? 'blocked' : unique.length ? 'caution' : 'safe';
  const ext = extensionOf(name);
  const detected = type === 'zip' && ZIP_TYPES[ext] ? ZIP_TYPES[ext].label : type === 'ole' && OLE_TYPES[ext] ? OLE_TYPES[ext] : TYPE_LABELS[type] ?? type;
  return { name, size, level, detected, findings: unique };
}

/** One sentence for a status line or an import warning. */
export function safetySummary(report: SafetyReport): string {
  if (report.level === 'safe') return `${report.name}: no problems found.`;
  const first = report.findings.find((f) => f.level === report.level) ?? report.findings[0];
  return report.level === 'blocked' ? `KaiWriter didn't open ${report.name}. ${first.message}` : first.message;
}
