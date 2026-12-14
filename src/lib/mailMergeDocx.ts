/** Word files for envelopes and address labels, built on this device. */
import { addressLines, ENVELOPES, LABEL_SHEETS, mmToTwips, type EnvelopeSize, type LabelSheet, type Recipient } from './mailMerge';

/** One envelope per page: the optional return address top-left, the delivery address where Word puts it. */
export async function envelopesDocx(recipients: Recipient[], columns: string[], size: EnvelopeSize, returnAddress = ''): Promise<Blob> {
  const { Document, Packer, Paragraph, PageOrientation } = await import('docx');
  const env = ENVELOPES[size];
  const margin = mmToTwips(10);
  const ret = returnAddress.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 6);
  const children: InstanceType<typeof Paragraph>[] = [];
  recipients.forEach((r, i) => {
    ret.forEach((line, j) => children.push(new Paragraph({ text: line, pageBreakBefore: i > 0 && j === 0, spacing: { after: 0 } })));
    const lines = addressLines(r, columns);
    const usedTop = 10 + ret.length * 5; // mm already taken by the return address (about 5 mm a line)
    lines.forEach((line, j) => children.push(new Paragraph({
      text: line,
      pageBreakBefore: i > 0 && !ret.length && j === 0,
      indent: { left: mmToTwips(env.addressLeft - 10) },
      spacing: { before: j === 0 ? mmToTwips(Math.max(0, env.addressTop - usedTop)) : 0, after: 0 },
    })));
  });
  const doc = new Document({ creator: 'KaiWriter', sections: [{ properties: { page: { // docx swaps the two for landscape pages, so give the portrait sizes.
    size: { width: mmToTwips(env.height), height: mmToTwips(env.width), orientation: PageOrientation.LANDSCAPE }, margin: { top: margin, bottom: margin, left: margin, right: margin } } }, children: children.length ? children : [new Paragraph('')] }] });
  return Packer.toBlob(doc);
}

/** Address labels laid out to the exact grid of a standard A4 label sheet. */
export async function labelsDocx(recipients: Recipient[], columns: string[], sheet: LabelSheet): Promise<Blob> {
  const { Document, Packer, Paragraph, Table, TableRow, TableCell, WidthType, HeightRule, BorderStyle, TableLayoutType, VerticalAlign } = await import('docx');
  const s = LABEL_SHEETS[sheet];
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const borders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  const addresses = recipients.map((r) => addressLines(r, columns));
  const perRow = s.across;
  const rows = Math.max(1, Math.ceil(addresses.length / perRow));
  // Label columns with narrow gap columns between them, as Word's label tables have.
  const widths: number[] = [];
  for (let c = 0; c < perRow; c++) { widths.push(mmToTwips(s.width)); if (c < perRow - 1) widths.push(mmToTwips(s.gap)); }
  const cell = (lines: string[] | undefined, width: number, label: boolean) => new TableCell({
    width: { size: width, type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    margins: label ? { left: mmToTwips(4), right: mmToTwips(2), top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, bottom: 0 },
    children: (lines?.length ? lines : ['']).map((t) => new Paragraph({ text: t, spacing: { after: 0, line: 240 } })),
  });
  const tableRows = Array.from({ length: rows }, (_, r) => new TableRow({
    height: { value: mmToTwips(s.height), rule: HeightRule.EXACT },
    cantSplit: true,
    children: widths.map((w, k) => (k % 2 === 0 ? cell(addresses[r * perRow + k / 2], w, true) : cell(undefined, w, false))),
  }));
  const table = new Table({ layout: TableLayoutType.FIXED, width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths, borders, rows: tableRows });
  const doc = new Document({ creator: 'KaiWriter', sections: [{ properties: { page: { size: { width: mmToTwips(210), height: mmToTwips(297) }, margin: { top: mmToTwips(s.top), bottom: 0, left: mmToTwips(s.side), right: 0, header: 0, footer: 0 } } }, children: [table, new Paragraph({ text: '', spacing: { after: 0, line: 20 } })] }] });
  return Packer.toBlob(doc);
}
