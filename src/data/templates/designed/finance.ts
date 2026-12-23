/** Finance and billing templates: invoices, quotes, orders, receipts, statements, budgets. */
import {
  ACCENT, bold, bullets, callout, dataTable, footerNote, gap, gbp, h2, keyDetails, LINE_ALIGN, LINE_HEADER,
  LINE_WIDTHS, masthead, muted, p, parties, priced, signatures, small, totals, twoWays, blankLines,
  type BlockNode, type Cell, type LineItem,
} from '../kit';
import { CLIENT, DATES, PERSON, SENDER, SUPPLIER } from '../sampleProfiles';

interface Sender { name: string; lines: string[]; registration: string }
interface PricedDoc {
  sender: Sender;
  ref: string;
  meta: [string, string][];
  to: { title: string; lines: string[] }[];
  intro?: string;
  rows: Cell[][];
  totals: [string, string][];
  sections: BlockNode[];
}

const PH_SENDER: Sender = {
  name: '[Your Company Name]',
  lines: ['[Address line 1]', '[Town, Postcode]', '[Phone] · [Email]', '[Website]'],
  registration: 'Registered in England and Wales No. [Company number] · VAT No. [VAT number]',
};
const SAMPLE_SENDER: Sender = { name: SENDER.name, lines: SENDER.lines, registration: SENDER.registration };

function pricedLayout(kind: string, accent: string) {
  return (v: PricedDoc): BlockNode[] => [
    ...masthead({ accent, name: v.sender.name, lines: v.sender.lines, kind, meta: [[`${kind} no.`, v.ref], ...v.meta] }),
    parties(accent, ...v.to),
    ...(v.intro ? [p(v.intro)] : []),
    gap(),
    dataTable([LINE_HEADER, ...v.rows], accent, { widths: LINE_WIDTHS, align: LINE_ALIGN }),
    totals(v.totals, accent),
    gap(),
    ...v.sections,
    ...footerNote(v.sender.registration),
  ];
}

function sampleTotals(items: LineItem[]) {
  const t = priced(items);
  return { rows: t.rows, totals: [['Subtotal', gbp(t.subtotal)], ['VAT at 20%', gbp(t.vat)], ['Total due', gbp(t.total)]] as [string, string][], t };
}

const JOB_ITEMS: LineItem[] = [
  { description: 'First-fix electrical', detail: 'Containment, cabling and back boxes to 2nd-floor office suite (per drawing NG-214 rev C)', qty: 4, unit: 'days', rate: 520 },
  { description: 'Second-fix and terminations', detail: '42 double sockets, 18 data points, 36 LED panels with DALI control', qty: 3, unit: 'days', rate: 520 },
  { description: 'Consumer unit upgrade', detail: '18-way dual-RCD board with SPD, supplied and fitted', qty: 1, unit: 'item', rate: 685 },
  { description: 'Materials', detail: 'As per itemised schedule attached (cable, containment, accessories)', qty: 1, unit: 'lot', rate: 2146.4 },
  { description: 'Testing and certification', detail: 'EIC, schedule of test results and handover pack', qty: 1, unit: 'item', rate: 240 },
];

function paymentPanel(accent: string, bank: { name: string; bank: string; sortCode: string; account: string }, reference: string, terms: string) {
  return [
    h2('How to pay', accent),
    keyDetails([
      ['Account name', bank.name],
      ['Bank', bank.bank],
      ['Sort code', bank.sortCode],
      ['Account number', bank.account],
      ['Payment reference', reference],
    ], accent),
    small(terms),
  ];
}

// ── Invoice ────────────────────────────────────────────────────────────────
const invoiceLayout = pricedLayout('Invoice', ACCENT.navy);
const invoiceSample = sampleTotals(JOB_ITEMS);
export const invoice = twoWays(invoiceLayout, {
  sender: PH_SENDER, ref: '[INV-001]',
  meta: [['Issue date', '[Issue Date]'], ['Due date', '[Due Date]'], ['Your PO', '[PO number]']],
  to: [{ title: 'Bill to', lines: ['[Client Company]', 'FAO [Client Name]', '[Client address]', '[Client Email]'] }, { title: 'Work carried out at', lines: ['[Site name]', '[Site address]'] }],
  rows: blankLines(4), totals: [['Subtotal', '£0.00'], ['VAT at 20%', '£0.00'], ['Total due', '£0.00']],
  sections: [
    ...paymentPanel(ACCENT.navy, { name: '[Your Company Name]', bank: '[Bank]', sortCode: '[00-00-00]', account: '[00000000]' }, '[INV-001]', 'Payment is due within 30 days of the invoice date. Under the Late Payment of Commercial Debts (Interest) Act 1998 we may charge interest and recovery costs on overdue business invoices.'),
    gap(), p('Thank you for your business. Questions about this invoice? Contact [Email].'),
  ],
}, {
  sender: SAMPLE_SENDER, ref: 'INV-2026-0418',
  meta: [['Issue date', DATES.issue], ['Due date', DATES.due], ['Your PO', 'HV-PO-7731']],
  to: [{ title: 'Bill to', lines: [CLIENT.company, `FAO ${CLIENT.contact}, ${CLIENT.title}`, ...CLIENT.lines, CLIENT.email] }, { title: 'Work carried out at', lines: ['Canal Wharf, 2nd floor', CLIENT.site] }],
  rows: invoiceSample.rows, totals: invoiceSample.totals,
  sections: [
    ...paymentPanel(ACCENT.navy, SENDER.bank, 'INV-2026-0418', 'Payment is due within 30 days of the invoice date. Under the Late Payment of Commercial Debts (Interest) Act 1998 we may charge interest and recovery costs on overdue business invoices.'),
    gap(), p(`Thank you for choosing Northgate. Questions about this invoice? Call ${SENDER.phone} or email ${SENDER.email}.`),
  ],
});

// ── Quote and estimate ─────────────────────────────────────────────────────
function quoteTerms(validity: string, deposit: string): BlockNode[] {
  return [
    h2('What is included', ACCENT.teal),
    bullets('All labour, materials and plant listed above', 'Isolation, safe working and making good of our own work', 'Testing, certification and a digital handover pack', 'Removal of our waste from site'),
    h2('Not included', ACCENT.teal),
    bullets('Builder’s work, plastering and decoration', 'Out-of-hours working unless stated', 'Work to existing installations found to be unsafe (we will report and quote separately)'),
    callout(ACCENT.teal, 'Terms', `This quotation is valid for ${validity}. ${deposit} Any variation will be agreed in writing before work starts.`),
  ];
}
const quoteLayout = pricedLayout('Quotation', ACCENT.teal);
const quoteSample = sampleTotals(JOB_ITEMS.slice(0, 3).concat([{ description: 'Materials (estimated)', detail: 'Fixed at today’s trade prices for the validity of this quote', qty: 1, unit: 'lot', rate: 2146.4 }, JOB_ITEMS[4]]));
export const quote = twoWays(quoteLayout, {
  sender: PH_SENDER, ref: '[QT-001]',
  meta: [['Date', '[Date]'], ['Valid until', '[End Date]']],
  to: [{ title: 'Prepared for', lines: ['[Client Company]', 'FAO [Client Name]', '[Client address]'] }, { title: 'Project', lines: ['[Project Title]', '[Site address]'] }],
  intro: 'Thank you for the opportunity to quote. Our price is set out below; please read the inclusions and terms before accepting.',
  rows: blankLines(4), totals: [['Subtotal', '£0.00'], ['VAT at 20%', '£0.00'], ['Total', '£0.00']],
  sections: [...quoteTerms('30 days', 'A deposit of [percentage]% is payable on acceptance.'), gap(), signatures(ACCENT.teal, { role: 'Accepted for the client', name: '[Client Name]' }, { role: 'For [Your Company Name]', name: '[Your Name]' })],
}, {
  sender: SAMPLE_SENDER, ref: 'QT-2026-0392',
  meta: [['Date', '02/11/2026'], ['Valid until', '02/12/2026']],
  to: [{ title: 'Prepared for', lines: [CLIENT.company, `FAO ${CLIENT.contact}`, ...CLIENT.lines] }, { title: 'Project', lines: ['Office fit-out electrics, 2nd floor', CLIENT.site] }],
  intro: 'Thank you for inviting us to quote for the second-floor fit-out. The price below follows our survey on 28 October and drawing NG-214 rev C.',
  rows: quoteSample.rows, totals: [['Subtotal', gbp(quoteSample.t.subtotal)], ['VAT at 20%', gbp(quoteSample.t.vat)], ['Total', gbp(quoteSample.t.total)]],
  sections: [...quoteTerms('30 days', 'A deposit of 25% is payable on acceptance, with the balance on completion.'), gap(), signatures(ACCENT.teal, { role: 'Accepted for the client', name: CLIENT.contact, title: CLIENT.title }, { role: `For ${SENDER.short}`, name: SENDER.director, title: SENDER.directorTitle })],
});

const estimateLayout = pricedLayout('Estimate', ACCENT.teal);
const estimateSample = sampleTotals([
  { description: 'Kitchen rewire', detail: 'New ring and radial circuits, 11 sockets, cooker circuit', qty: 2, unit: 'days', rate: 480 },
  { description: 'Lighting', detail: '8 LED downlights and under-cabinet strip on separate switching', qty: 1, unit: 'day', rate: 480 },
  { description: 'Materials (estimated)', detail: 'Final cost depends on choices of fittings', qty: 1, unit: 'lot', rate: 620 },
  { description: 'Certification', detail: 'Electrical Installation Certificate and Part P notification', qty: 1, unit: 'item', rate: 95 },
]);
export const estimate = twoWays(estimateLayout, {
  sender: PH_SENDER, ref: '[EST-001]', meta: [['Date', '[Date]']],
  to: [{ title: 'Prepared for', lines: ['[Client Name]', '[Client address]'] }, { title: 'Job', lines: ['[Project Title]'] }],
  intro: 'This is an estimate, not a fixed price: it is our best judgement from what we have seen so far. We will tell you before going more than 10% above it.',
  rows: blankLines(3), totals: [['Subtotal', '£0.00'], ['VAT at 20%', '£0.00'], ['Estimated total', '£0.00']],
  sections: [h2('Assumptions', ACCENT.teal), bullets('[Access and working hours]', '[Condition of the existing installation]', '[Anything the client is supplying]')],
}, {
  sender: SAMPLE_SENDER, ref: 'EST-2026-0157', meta: [['Date', DATES.issue]],
  to: [{ title: 'Prepared for', lines: ['Mr & Mrs Fielding', '38 Rosemont Avenue', 'Harrogate HG2 8LP'] }, { title: 'Job', lines: ['Kitchen rewire and lighting'] }],
  intro: 'This is an estimate, not a fixed price: it is our best judgement from the survey on 9 December. We will tell you before going more than 10% above it.',
  rows: estimateSample.rows, totals: [['Subtotal', gbp(estimateSample.t.subtotal)], ['VAT at 20%', gbp(estimateSample.t.vat)], ['Estimated total', gbp(estimateSample.t.total)]],
  sections: [h2('Assumptions', ACCENT.teal), bullets('Work between 8:00 and 17:00, Monday to Friday, with clear access to the kitchen', 'Existing consumer unit has a free way and RCD protection (checked on survey)', 'Light fittings chosen from our standard range; designer fittings priced separately')],
});

// ── Purchase order ─────────────────────────────────────────────────────────
const poLayout = pricedLayout('Purchase order', ACCENT.graphite);
const poSample = sampleTotals([
  { description: '6242Y twin and earth 2.5mm², 100 m', qty: 6, unit: 'drums', rate: 68.5 },
  { description: '20 mm PVC conduit, 3 m lengths', qty: 40, unit: 'lengths', rate: 2.35 },
  { description: 'Double switched socket, white, screwless', qty: 45, unit: 'each', rate: 4.9 },
  { description: '600×600 LED panel, 36 W, DALI', qty: 36, unit: 'each', rate: 31.75 },
]);
export const purchaseOrder = twoWays(poLayout, {
  sender: PH_SENDER, ref: '[PO-001]', meta: [['Order date', '[Date]'], ['Deliver by', '[Due Date]']],
  to: [{ title: 'Supplier', lines: ['[Supplier name]', '[Supplier address]', '[Supplier email]'] }, { title: 'Deliver to', lines: ['[Delivery address]', 'Contact: [Your Name] · [Phone]'] }],
  rows: blankLines(4), totals: [['Subtotal', '£0.00'], ['VAT at 20%', '£0.00'], ['Order total', '£0.00']],
  sections: [h2('Conditions', ACCENT.graphite), bullets('Quote this order number on all delivery notes and invoices.', 'Deliveries between 7:30 and 15:00; call the site contact 30 minutes before arrival.', 'Goods must match the description and quantity ordered. Substitutes need written approval.', 'Invoices are paid within 30 days of receipt of goods and a valid invoice.'), gap(), signatures(ACCENT.graphite, { role: 'Authorised by', name: '[Your Name]', title: '[Job Title]' })],
}, {
  sender: SAMPLE_SENDER, ref: 'PO-2026-1186', meta: [['Order date', '30/11/2026'], ['Deliver by', '04/12/2026']],
  to: [{ title: 'Supplier', lines: [SUPPLIER.company, ...SUPPLIER.lines, SUPPLIER.email] }, { title: 'Deliver to', lines: ['Canal Wharf (rear loading bay)', CLIENT.site, 'Contact: Sam Reid · 07700 900582'] }],
  rows: poSample.rows, totals: [['Subtotal', gbp(poSample.t.subtotal)], ['VAT at 20%', gbp(poSample.t.vat)], ['Order total', gbp(poSample.t.total)]],
  sections: [h2('Conditions', ACCENT.graphite), bullets('Quote this order number on all delivery notes and invoices.', 'Deliveries between 7:30 and 15:00; call the site contact 30 minutes before arrival.', 'Goods must match the description and quantity ordered. Substitutes need written approval.', 'Invoices are paid within 30 days of receipt of goods and a valid invoice.'), gap(), signatures(ACCENT.graphite, { role: 'Authorised by', name: SENDER.director, title: SENDER.directorTitle })],
});

// ── Receipt ────────────────────────────────────────────────────────────────
interface ReceiptDoc { sender: Sender; ref: string; date: string; from: string[]; rows: Cell[][]; total: string; method: string; against: string }
const receiptLayout = (v: ReceiptDoc): BlockNode[] => [
  ...masthead({ accent: ACCENT.forest, name: v.sender.name, lines: v.sender.lines, kind: 'Receipt', meta: [['Receipt no.', v.ref], ['Date paid', v.date]] }),
  parties(ACCENT.forest, { title: 'Received from', lines: v.from }, { title: 'Payment', lines: [v.method, `Against ${v.against}`] }),
  gap(),
  dataTable([['Description', 'Amount'], ...v.rows], ACCENT.forest, { widths: [450, 150], align: ['left', 'right'] }),
  totals([['Amount received', v.total]], ACCENT.forest),
  gap(),
  callout(ACCENT.forest, 'Paid in full', 'Thank you. This receipt confirms we have received the payment above. Please keep it for your records.'),
  ...footerNote(v.sender.registration),
];
export const receipt = twoWays(receiptLayout, {
  sender: PH_SENDER, ref: '[RCT-001]', date: '[Date]', from: ['[Client Name]', '[Client address]'],
  rows: [['[What the payment was for]', '£0.00']], total: '£0.00', method: '[Bank transfer / card / cash]', against: 'invoice [INV-001]',
}, {
  sender: SAMPLE_SENDER, ref: 'RCT-2026-0233', date: '18/12/2026', from: [CLIENT.company, ...CLIENT.lines],
  rows: [['Invoice INV-2026-0418: office fit-out electrics, 2nd floor', gbp(invoiceSample.t.total)]], total: gbp(invoiceSample.t.total), method: 'Bank transfer (Faster Payments)', against: 'invoice INV-2026-0418',
});

// ── Credit note ────────────────────────────────────────────────────────────
const creditLayout = pricedLayout('Credit note', ACCENT.burgundy);
const creditSample = sampleTotals([{ description: 'Returned LED panels', detail: '4 × 600×600 panels not fitted (client changed layout)', qty: 4, unit: 'each', rate: 31.75 }, { description: 'Day-rate adjustment', detail: 'Second fix completed in 2.5 days, invoiced as 3', qty: 0.5, unit: 'day', rate: 520 }]);
export const creditNote = twoWays(creditLayout, {
  sender: PH_SENDER, ref: '[CN-001]', meta: [['Date', '[Date]'], ['Against invoice', '[INV-001]']],
  to: [{ title: 'Credit to', lines: ['[Client Company]', 'FAO [Client Name]', '[Client address]'] }, { title: 'Reason', lines: ['[Reason for the credit]'] }],
  rows: blankLines(2), totals: [['Subtotal', '£0.00'], ['VAT at 20%', '£0.00'], ['Total credit', '£0.00']],
  sections: [p('This credit will be deducted from your next invoice, or refunded to your account within 14 days if you prefer. Please tell us which you would like.')],
}, {
  sender: SAMPLE_SENDER, ref: 'CN-2026-0041', meta: [['Date', '16/12/2026'], ['Against invoice', 'INV-2026-0418']],
  to: [{ title: 'Credit to', lines: [CLIENT.company, `FAO ${CLIENT.contact}`, ...CLIENT.lines] }, { title: 'Reason', lines: ['Unused materials returned and a', 'shorter second fix than invoiced'] }],
  rows: creditSample.rows, totals: [['Subtotal', gbp(creditSample.t.subtotal)], ['VAT at 20%', gbp(creditSample.t.vat)], ['Total credit', gbp(creditSample.t.total)]],
  sections: [p('This credit will be deducted from your next invoice, or refunded to your account within 14 days if you prefer. Please tell us which you would like.')],
});

// ── Statement of account ───────────────────────────────────────────────────
interface Statement { sender: Sender; to: string[]; date: string; account: string; rows: Cell[][]; summary: [string, string][]; overdue: string }
const statementLayout = (v: Statement): BlockNode[] => [
  ...masthead({ accent: ACCENT.navy, name: v.sender.name, lines: v.sender.lines, kind: 'Statement', meta: [['Statement date', v.date], ['Account', v.account]] }),
  parties(ACCENT.navy, { title: 'Account holder', lines: v.to }, { title: 'Questions?', lines: ['Accounts team', ...(v.sender.lines[2] ?? '').split(' · ')] }),
  gap(),
  dataTable([['Date', 'Reference', 'Details', 'Charges', 'Payments', 'Balance'], ...v.rows], ACCENT.navy, { widths: [92, 112, 136, 85, 85, 90], align: ['left', 'left', 'left', 'right', 'right', 'right'], size: 13 }),
  totals(v.summary, ACCENT.navy),
  gap(),
  callout(ACCENT.navy, 'Ageing', v.overdue),
  ...footerNote(v.sender.registration),
];
function statementRows(entries: [string, string, string, number, number][]): { rows: Cell[][]; balance: number } {
  let balance = 0;
  const rows = entries.map(([date, ref, details, charge, payment]) => {
    balance = Math.round((balance + charge - payment) * 100) / 100;
    return [date, ref, details, charge ? gbp(charge) : '', payment ? gbp(payment) : '', gbp(balance)] as Cell[];
  });
  return { rows, balance };
}
const stmt = statementRows([
  ['01/10/2026', 'b/f', 'Balance brought forward', 1240, 0],
  ['06/10/2026', 'INV-2026-0371', 'Emergency lighting repairs, Quay Street', 864, 0],
  ['20/10/2026', 'Payment', 'Thank you', 0, 1240],
  ['18/11/2026', 'INV-2026-0402', 'Periodic inspection, 3 floors', 1428, 0],
  ['14/12/2026', 'INV-2026-0418', 'Office fit-out electrics, 2nd floor', invoiceSample.t.total, 0],
  ['16/12/2026', 'CN-2026-0041', 'Credit: returned materials', 0, creditSample.t.total],
]);
export const statementOfAccount = twoWays(statementLayout, {
  sender: PH_SENDER, to: ['[Client Company]', '[Client address]'], date: '[Date]', account: '[Account number]',
  rows: [['[Date]', '[Reference]', '[Details]', '£0.00', '', '£0.00'], ['[Date]', '[Reference]', '[Details]', '', '£0.00', '£0.00']],
  summary: [['Total charges', '£0.00'], ['Total payments', '£0.00'], ['Balance due', '£0.00']],
  overdue: 'Current: £0.00 · 30 days: £0.00 · 60 days: £0.00 · 90+ days: £0.00',
}, {
  sender: SAMPLE_SENDER, to: [CLIENT.company, ...CLIENT.lines], date: '17/12/2026', account: 'HV-1029',
  rows: stmt.rows,
  summary: [['Total charges', gbp(1240 + 864 + 1428 + invoiceSample.t.total)], ['Total payments and credits', gbp(1240 + creditSample.t.total)], ['Balance due', gbp(stmt.balance)]],
  overdue: `Current: ${gbp(Math.round((invoiceSample.t.total - creditSample.t.total) * 100) / 100)} · 30 days: ${gbp(1428)} · 60 days: ${gbp(864)} · 90+ days: £0.00. The 60-day amount (INV-2026-0371) is now overdue; please arrange payment or call us if there is a query.`,
});

// ── Expense report ─────────────────────────────────────────────────────────
interface Expenses { name: string; team: string; period: string; rows: Cell[][]; summary: [string, string][]; approver: string }
const expenseLayout = (v: Expenses): BlockNode[] => [
  ...masthead({ accent: ACCENT.graphite, name: 'Expense claim', lines: [v.name, v.team], kind: 'Expenses', meta: [['Period', v.period]] }),
  dataTable([['Date', 'Category', 'Description', 'Rcpt', 'Net', 'VAT', 'Gross'], ...v.rows], ACCENT.graphite, { widths: [92, 92, 136, 50, 76, 70, 84], align: ['left', 'left', 'left', 'center', 'right', 'right', 'right'], size: 13 }),
  totals(v.summary, ACCENT.graphite),
  gap(),
  p('I confirm these expenses were incurred wholly and necessarily for business, that receipts are attached, and that none has been claimed before.'),
  signatures(ACCENT.graphite, { role: 'Claimant', name: v.name }, { role: 'Approved by', name: v.approver }),
];
const exp: [string, string, string, string, number, number][] = [
  ['02/12/2026', 'Mileage', 'Leeds to Harrogate survey, 46 miles at 45p', 'n/a', 20.7, 0],
  ['04/12/2026', 'Parking', 'Victoria Gate car park, client meeting', 'Yes', 9.17, 1.83],
  ['09/12/2026', 'Tools', 'Replacement SDS drill bits', 'Yes', 32.5, 6.5],
  ['11/12/2026', 'Subsistence', 'Lunch, all-day site visit (Manchester)', 'Yes', 10.42, 2.08],
  ['12/12/2026', 'Training', '18th Edition update course (online)', 'Yes', 120, 24],
];
const expRows = exp.map(([d, c, desc, r, net, vat]) => [d, c, desc, r, gbp(net), vat ? gbp(vat) : '£0.00', gbp(net + vat)] as Cell[]);
const expNet = exp.reduce((a, e) => a + e[4], 0), expVat = exp.reduce((a, e) => a + e[5], 0);
export const expenseReport = twoWays(expenseLayout, {
  name: '[Your Name]', team: '[Department]', period: '[Start Date] to [End Date]',
  rows: [['[Date]', '[Category]', '[Description]', '[Yes/No]', '£0.00', '£0.00', '£0.00']],
  summary: [['Net', '£0.00'], ['VAT', '£0.00'], ['Total to reimburse', '£0.00']], approver: '[Manager name]',
}, {
  name: 'Sam Reid', team: 'Site team, Leeds', period: '01/12/2026 to 15/12/2026', rows: expRows,
  summary: [['Net', gbp(expNet)], ['VAT', gbp(expVat)], ['Total to reimburse', gbp(expNet + expVat)]], approver: SENDER.director,
});

// ── Payment reminder ───────────────────────────────────────────────────────
interface Reminder { sender: Sender; date: string; to: string[]; salutation: string; ref: string; rows: Cell[][]; total: string; body: string[]; signer: [string, string] }
const reminderLayout = (v: Reminder): BlockNode[] => [
  ...masthead({ accent: ACCENT.burgundy, name: v.sender.name, lines: v.sender.lines, kind: 'Payment reminder', meta: [['Date', v.date], ['Our ref', v.ref]] }),
  ...v.to.map((line, i) => p(i === 0 ? [bold(line)] : line)),
  gap(),
  p(v.salutation),
  ...v.body.slice(0, 1).map((b) => p(b)),
  dataTable([['Invoice', 'Issued', 'Due', 'Amount outstanding'], ...v.rows], ACCENT.burgundy, { widths: [150, 130, 130, 190], align: ['left', 'left', 'left', 'right'] }),
  totals([['Total now due', v.total]], ACCENT.burgundy),
  ...v.body.slice(1).map((b) => p(b)),
  gap(), p('Yours sincerely,'), gap(), p([bold(v.signer[0])]), p([muted(v.signer[1])]),
  ...footerNote(v.sender.registration),
];
export const paymentReminder = twoWays(reminderLayout, {
  sender: PH_SENDER, date: '[Date]', ref: '[INV-001]', to: ['[Client Name]', '[Client Company]', '[Client address]'], salutation: 'Dear [Client Name],',
  rows: [['[INV-001]', '[Issue Date]', '[Due Date]', '£0.00']], total: '£0.00',
  body: ['Our records show that the invoice below is now overdue. If you have already paid, thank you, and please ignore this letter.', 'Please arrange payment within 7 days using the bank details on the invoice. If there is a problem with the invoice or you would like to agree a payment plan, call us and we will help.'],
  signer: ['[Your Name]', '[Job Title], [Your Company Name]'],
}, {
  sender: SAMPLE_SENDER, date: DATES.issue, ref: 'INV-2026-0371', to: [CLIENT.contact, CLIENT.company, ...CLIENT.lines], salutation: `Dear ${CLIENT.contact.split(' ')[0]},`,
  rows: [['INV-2026-0371', '06/10/2026', '05/11/2026', gbp(864)]], total: gbp(864),
  body: ['Our records show that the invoice below, for emergency lighting repairs at Quay Street, is now 39 days overdue. If you have already paid, thank you, and please ignore this letter.', 'Please arrange payment within 7 days using the bank details on the invoice. If there is a problem with the invoice or you would like to agree a payment plan, call me on 0113 496 0127 and we will help.'],
  signer: ['Helen Ashworth', 'Accounts Manager, Northgate Interiors & Electrical Ltd'],
});

// ── Budget planner ─────────────────────────────────────────────────────────
interface Budget { title: string; period: string; income: [string, number | string, number | string][]; spend: [string, number | string, number | string][]; note: string }
const money = (n: number | string) => (typeof n === 'number' ? gbp(n) : n);
const budgetLayout = (v: Budget): BlockNode[] => {
  const sum = (rows: Budget['income'], i: 1 | 2) => rows.reduce((a, r) => a + (typeof r[i] === 'number' ? (r[i] as number) : 0), 0);
  const numeric = typeof v.income[0][1] === 'number';
  const table = (rows: Budget['income'], label: string) => dataTable([[label, 'Planned', 'Actual', 'Difference'], ...rows.map(([k, plan, actual]) => [k, money(plan), money(actual), typeof plan === 'number' && typeof actual === 'number' ? gbp(actual - plan) : '£0.00'] as Cell[]),
    ...(numeric ? [[{ content: [bold('Total')] }, { content: [bold(gbp(sum(rows, 1)))] }, { content: [bold(gbp(sum(rows, 2)))] }, { content: [bold(gbp(sum(rows, 2) - sum(rows, 1)))] }] as Cell[]] : [])],
  ACCENT.forest, { widths: [240, 120, 120, 120], align: ['left', 'right', 'right', 'right'], total: numeric });
  const left = numeric ? sum(v.income, 2) - sum(v.spend, 2) : 0;
  return [
    ...masthead({ accent: ACCENT.forest, name: v.title, lines: [v.period], kind: 'Budget' }),
    h2('Income', ACCENT.forest), table(v.income, 'Income'),
    h2('Spending', ACCENT.forest), table(v.spend, 'Spending'),
    gap(),
    callout(ACCENT.forest, 'Left over this month', numeric ? `${gbp(left)} after all spending. ${v.note}` : v.note),
  ];
};
export const budgetPlanner = twoWays(budgetLayout, {
  title: '[Household or business name]', period: '[Month and year]',
  income: [['[Salary / sales]', '£0.00', '£0.00'], ['[Other income]', '£0.00', '£0.00']],
  spend: [['Rent or mortgage', '£0.00', '£0.00'], ['Council Tax', '£0.00', '£0.00'], ['Energy and water', '£0.00', '£0.00'], ['Food', '£0.00', '£0.00'], ['Transport', '£0.00', '£0.00'], ['Savings', '£0.00', '£0.00']],
  note: 'Move anything left over into savings, or note where spending ran over and why.',
}, {
  title: `${PERSON.name}: household budget`, period: 'January 2027',
  income: [['Salary (after tax)', 2640, 2640], ['Freelance design work', 300, 410]],
  spend: [['Rent', 950, 950], ['Council Tax (Band B)', 142, 142], ['Energy and water', 168, 181], ['Food and household', 360, 342], ['Transport (bus pass)', 79, 79], ['Phone and broadband', 52, 52], ['Savings (ISA)', 400, 400], ['Going out and gifts', 150, 196]],
  note: 'Energy ran over in the cold snap; going out was over after a birthday. Next month: move £60 from going out to energy.',
});

