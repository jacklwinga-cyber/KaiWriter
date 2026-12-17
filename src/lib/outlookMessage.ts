import * as msgReaderModule from '@kenjiuno/msgreader';
// The package is CommonJS with an `exports.default`. Vitest hands that class over as the default
// import, but the production bundler wraps the whole module, so the class sits one level deeper.
type MsgReaderClass = typeof import('@kenjiuno/msgreader').default;
const moduleValue = msgReaderModule as unknown as {default?: MsgReaderClass | {default?: MsgReaderClass}};
const MsgReader: MsgReaderClass = (typeof moduleValue.default === 'function'
  ? moduleValue.default
  : moduleValue.default?.default ?? (msgReaderModule as unknown as MsgReaderClass));
import {decompressRTF} from '@kenjiuno/decompressrtf';
import {rtfToHtml} from './rtfDocument';
import {isEncapsulatedHtml,rtfEncapsulatedHtml} from './rtfEncapsulatedHtml';
import type {Email} from 'postal-mime';

/** Outlook .msg files are OLE compound files (D0 CF 11 E0); .eml files are plain MIME text. */
export function isOutlookMessage(data: ArrayBuffer): boolean {
  const b = new Uint8Array(data, 0, Math.min(4, data.byteLength));
  return b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
}

const mailbox = (name?: string, address?: string) => ({ name: name ?? '', address: address ?? '' });
/** Older Outlook messages store text in the sender's Windows code page. */
function codepageLabel(codepage?: number): string {
  // Internet code pages (for example 50220, ISO-2022-JP) map to the Windows code page Outlook
  // used to store the text (932, Shift JIS).
  const japanese = [932, 20932, 50220, 50221, 50222, 51932], simplified = [936, 20936, 52936, 54936], korean = [949, 50225, 51949];
  if (!codepage || codepage === 65001 || codepage === 1200 || codepage === 20127 || (codepage >= 28591 && codepage <= 28599)) return 'windows-1252';
  const label = japanese.includes(codepage) ? 'shift_jis' : simplified.includes(codepage) ? 'gbk' : korean.includes(codepage) ? 'euc-kr' : codepage === 950 ? 'big5' : `windows-${codepage}`;
  try { new TextDecoder(label); return label; } catch { return 'windows-1252'; }
}
function isoDate(value?: string): string | undefined {
  if (!value) return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

/**
 * Reads an Outlook .msg into the same shape the .eml reader produces, so the email reader, its
 * attachments and conversion all work the same way. Everything stays on this device.
 */
export function parseOutlookMessage(data: ArrayBuffer): Email {
  if (data.byteLength > 25 * 1024 * 1024) throw new Error('Choose an email smaller than 25 MB.');
  // A fresh ArrayBuffer from this realm: the reader checks `instanceof ArrayBuffer`.
  const bytes = new ArrayBuffer(data.byteLength);
  new Uint8Array(bytes).set(new Uint8Array(data));
  const reader = new MsgReader(bytes);
  const first = reader.getFileData();
  if (first.error) throw new Error('This Outlook message is damaged or is not an email.');
  // Read again with the message's own code page so non-Unicode text (for example Japanese) is right.
  reader.parserConfig = { ansiEncoding: codepageLabel(first.messageCodepage ?? first.internetCodepage) };
  const msg = new MsgReader(bytes);
  msg.parserConfig = reader.parserConfig;
  const fields = msg.getFileData();
  const recipients = fields.recipients ?? [];
  if (recipients.length > 2000) throw new Error('This email has too many recipients.');
  const list = (type: string) => recipients
    .filter(r => (r.recipType ?? 'to') === type)
    .map(r => mailbox(r.name, r.smtpAddress || r.email));
  const attachments = fields.attachments ?? [];
  if (attachments.length > 100) throw new Error('This email has too many attachments.');
  let html = fields.bodyHtml;
  if (!html && fields.html) html = new TextDecoder().decode(fields.html);
  // Many Outlook messages keep their formatted body only as compressed Rich Text.
  if (!html && fields.compressedRtf?.length) {
    try {
      const rtf = new TextDecoder('windows-1252').decode(new Uint8Array(decompressRTF(Array.from(fields.compressedRtf))));
      if (rtf.length < 10_000_000) html = (isEncapsulatedHtml(rtf) ? rtfEncapsulatedHtml(rtf, reader.parserConfig.ansiEncoding) : rtfToHtml(rtf).html) || undefined;
    } catch { /* The plain-text body is still shown. */ }
  }
  return {
    headers: [],
    subject: fields.subject ?? '',
    from: mailbox(fields.senderName, fields.senderSmtpAddress || fields.senderEmail),
    to: list('to'),
    cc: list('cc'),
    bcc: list('bcc'),
    date: isoDate(fields.messageDeliveryTime || fields.clientSubmitTime || fields.creationTime),
    html,
    text: fields.body,
    attachments: attachments.map(att => {
      if (att.innerMsgContent) {
        // An email attached to the email: give it a name the reader can open.
        const inner = msg.getAttachment(att);
        return { filename: `${(att.name || inner.fileName || 'attached email').replace(/\.msg$/i, '')}.msg`, mimeType: 'application/vnd.ms-outlook', disposition: 'attachment', content: inner.content };
      }
      const file = msg.getAttachment(att);
      return {
        filename: file.fileName || att.fileName || att.fileNameShort || null,
        mimeType: att.attachMimeTag || 'application/octet-stream',
        disposition: att.attachmentHidden ? 'inline' : 'attachment',
        contentId: att.pidContentId ? `<${att.pidContentId}>` : undefined,
        content: file.content,
      };
    }),
  } as unknown as Email;
}
