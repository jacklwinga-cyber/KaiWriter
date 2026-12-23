/** Business templates: proposal, report, contract, letterhead, business plan, business letter. */
import {
  ACCENT, bold, bullets, callout, dataTable, footerNote, gap, gbp, h2, h3, justified, masthead, muted, p,
  parties, priced, run, signatures, small, steps, titleBlock, totals, twoWays, type BlockNode, type Cell,
} from '../kit';
import { CLIENT, DATES, SENDER } from '../sampleProfiles';

const PH_LINES = ['[Address line 1]', '[Town, Postcode]', '[Phone] · [Email]', '[Website]'];
const PH_REG = 'Registered in England and Wales No. [Company number] · VAT No. [VAT number]';

// ── Proposal ───────────────────────────────────────────────────────────────
interface Proposal {
  company: string; lines: string[]; ref: string; date: string; title: string; client: string[]; summary: string[];
  objectives: string[]; phases: [string, string, string[]][]; pricing: Cell[][]; total: [string, string][]; timeline: Cell[][];
  why: string[]; terms: string; signers: [string, string, string, string];
}
const proposalLayout = (v: Proposal): BlockNode[] => [
  ...masthead({ accent: ACCENT.navy, name: v.company, lines: v.lines, kind: 'Proposal', meta: [['Reference', v.ref], ['Date', v.date]] }),
  ...titleBlock({ accent: ACCENT.navy, eyebrow: 'Proposal for', title: v.title, subtitle: v.client.join(' · ') }),
  h2('Executive summary', ACCENT.navy), ...v.summary.map(justified),
  callout(ACCENT.navy, 'What you will get', ...v.objectives.map((o) => `• ${o}`)),
  h2('Scope of work', ACCENT.navy),
  ...v.phases.flatMap(([name, intro, items]) => [h3(name), p(intro), bullets(...items)]),
  h2('Investment', ACCENT.navy),
  dataTable([['Phase', 'What is delivered', 'Fee'], ...v.pricing], ACCENT.navy, { widths: [150, 330, 120], align: ['left', 'left', 'right'] }),
  totals(v.total, ACCENT.navy),
  small(v.terms),
  h2('Timeline', ACCENT.navy),
  dataTable([['Milestone', 'Target date', 'Owner'], ...v.timeline], ACCENT.navy, { widths: [300, 150, 150] }),
  h2(`Why ${v.company.split(' ')[0]}`, ACCENT.navy), bullets(...v.why),
  h2('Acceptance', ACCENT.navy),
  p('Signing below accepts this proposal and the terms above. We will confirm a start date within two working days.'),
  signatures(ACCENT.navy, { role: 'For the client', name: v.signers[0], title: v.signers[1] }, { role: `For ${v.company}`, name: v.signers[2], title: v.signers[3] }),
];
const propItems = priced([
  { description: 'Survey and design', qty: 1, unit: 'phase', rate: 1850 },
  { description: 'Installation', qty: 1, unit: 'phase', rate: 14200 },
  { description: 'Commissioning and handover', qty: 1, unit: 'phase', rate: 1350 },
]);
export const proposal = twoWays(proposalLayout, {
  company: '[Your Company Name]', lines: PH_LINES, ref: '[PRO-001]', date: '[Date]', title: '[Project Title]', client: ['[Client Company]', 'FAO [Client Name]'],
  summary: ['[Client Company] needs [the outcome the client wants, in their words]. Today [describe the problem and what it costs them in time, money or risk].', 'We propose [your solution in one sentence]. It will [main benefit] by [date], for a fixed fee of [Amount] plus VAT.'],
  objectives: ['[Outcome 1, measurable]', '[Outcome 2, measurable]', '[Outcome 3, measurable]'],
  phases: [['Phase 1: Discovery', 'We confirm requirements and agree success measures before any spend on delivery.', ['Site visit and stakeholder interviews', 'Written requirements and drawings for sign-off', 'Final programme and risk register']],
    ['Phase 2: Delivery', '[What you will build, install or provide.]', ['[Deliverable 1]', '[Deliverable 2]', '[Deliverable 3]']],
    ['Phase 3: Handover', 'We make sure your team can run what we deliver.', ['Testing and sign-off against the agreed measures', 'Training and documentation', '[30]-day aftercare period']]],
  pricing: [['Phase 1', 'Discovery and design', '£0.00'], ['Phase 2', 'Delivery', '£0.00'], ['Phase 3', 'Handover and aftercare', '£0.00']],
  total: [['Total (excluding VAT)', '£0.00'], ['VAT at 20%', '£0.00'], ['Total investment', '[Amount]']],
  terms: 'Payment: 30% on acceptance, 50% at the delivery milestone, 20% on handover. Prices are fixed for 30 days from the date of this proposal.',
  timeline: [['Proposal accepted', '[Start Date]', '[Client Name]'], ['Discovery complete', '[Date]', '[Your Name]'], ['Delivery complete', '[Date]', '[Your Name]'], ['Handover and sign-off', '[End Date]', 'Both']],
  why: ['[Relevant experience or a similar project you delivered]', '[Accreditation, insurance or guarantee]', '[What makes working with you easy]'],
  signers: ['[Client Name]', '[Client position]', '[Your Name]', '[Your position]'],
}, {
  company: SENDER.name, lines: SENDER.lines, ref: 'PRO-2026-0087', date: DATES.issue, title: 'LED lighting upgrade, Canal Wharf', client: [CLIENT.company, `FAO ${CLIENT.contact}, ${CLIENT.title}`],
  summary: ['Canal Wharf’s three office floors still run on 2009 fluorescent fittings. They use about 61,000 kWh a year, two in five emergency fittings failed their last annual test, and tenants have complained about flicker on floor 3.', `We propose replacing all 312 fittings with DALI-controlled LED panels and self-testing emergency lighting, floor by floor, out of hours, so no tenant loses a working day. Lighting energy should fall by about 58%, paying back the fixed fee of ${gbp(propItems.subtotal)} plus VAT in under four years.`],
  objectives: ['Lighting energy down from 61,000 to about 25,600 kWh a year', '100% of emergency fittings self-testing and logged, ready for your fire risk assessment', 'No daytime disruption: all work 18:00–06:00 and at weekends'],
  phases: [['Phase 1: Survey and design', 'Two weeks. We confirm every fitting, circuit and lux level before ordering anything.', ['Lighting survey and lux readings on all three floors', 'DALI control design with tenant-specific scenes', 'Programme agreed with your building manager']],
    ['Phase 2: Installation', 'Four weeks, one floor at a time, out of hours.', ['312 LED panels and 46 self-testing emergency fittings', 'DALI gateway and occupancy sensors in meeting rooms', 'Daily clean-down so each floor is ready for 07:00']],
    ['Phase 3: Commissioning and handover', 'One week.', ['Emergency lighting test certificate (BS 5266-1)', 'Electrical Installation Certificate (BS 7671)', 'Training for your facilities team; 12-month aftercare']]],
  pricing: propItems.rows.map((r, i) => [['Phase 1', 'Phase 2', 'Phase 3'][i], ['Survey, lux readings and DALI design', '312 panels, 46 emergency fittings, controls, labour', 'Certification, training, 12-month aftercare'][i], r[4]] as Cell[]),
  total: [['Total (excluding VAT)', gbp(propItems.subtotal)], ['VAT at 20%', gbp(propItems.vat)], ['Total investment', gbp(propItems.total)]],
  terms: 'Payment: 30% on acceptance, 50% when floor 2 is complete, 20% on handover. Prices are fixed for 30 days from the date of this proposal.',
  timeline: [['Proposal accepted', DATES.start, CLIENT.contact], ['Survey and design signed off', '22/01/2027', SENDER.director], ['Installation complete (all floors)', '12/02/2027', 'Site team'], ['Handover and sign-off', DATES.end, 'Both']],
  why: ['NICEIC Approved Contractor; £5m public liability and £2m professional indemnity cover', 'We completed a similar 280-fitting upgrade at Wellington Place in 2025, on time and 4% under budget', 'One named project manager (Sam Reid) from survey to handover'],
  signers: [CLIENT.contact, CLIENT.title, SENDER.director, SENDER.directorTitle],
});

// ── Project report ─────────────────────────────────────────────────────────
interface Report { org: string; title: string; period: string; author: string; status: string; summary: string; kpis: Cell[][]; done: string[]; issues: Cell[][]; next: string[]; budget: Cell[][] }
const reportLayout = (v: Report): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.teal, eyebrow: `${v.org} · Project report`, title: v.title, meta: [['Reporting period', v.period], ['Prepared by', v.author], ['Overall status', v.status]] }),
  h2('Summary', ACCENT.teal), justified(v.summary),
  h2('Key measures', ACCENT.teal),
  dataTable([['Measure', 'Target', 'Actual', 'Status'], ...v.kpis], ACCENT.teal, { widths: [240, 120, 120, 120], align: ['left', 'right', 'right', 'center'] }),
  h2('Completed this period', ACCENT.teal), bullets(...v.done),
  h2('Risks and issues', ACCENT.teal),
  dataTable([['Issue', 'Impact', 'Action and owner'], ...v.issues], ACCENT.teal, { widths: [200, 100, 300] }),
  h2('Budget', ACCENT.teal),
  dataTable([['Line', 'Budget', 'Spent to date', 'Forecast'], ...v.budget], ACCENT.teal, { widths: [210, 130, 130, 130], align: ['left', 'right', 'right', 'right'] }),
  h2('Next period', ACCENT.teal), steps(...v.next),
];
export const report = twoWays(reportLayout, {
  org: '[Your Company Name]', title: '[Project Name]', period: '[Start Date] to [End Date]', author: '[Your Name]', status: '[On track / At risk / Off track]',
  summary: '[Two or three sentences: where the project stands, the most important change since the last report, and any decision you need from the reader.]',
  kpis: [['[Measure 1]', '[Target]', '[Actual]', '[On track]'], ['[Measure 2]', '[Target]', '[Actual]', '[At risk]']],
  done: ['[Milestone or deliverable completed]', '[Milestone or deliverable completed]'],
  issues: [['[Issue]', '[High/Med/Low]', '[What will be done, by whom, by when]']],
  budget: [['[Budget line]', '£0.00', '£0.00', '£0.00']],
  next: ['[Next milestone]', '[Decision needed and from whom]'],
}, {
  org: SENDER.name, title: 'Canal Wharf LED upgrade', period: '11/01/2027 to 29/01/2027', author: 'Sam Reid, Project Manager', status: 'On track (amber on materials)',
  summary: 'Survey, design and floor 1 are complete, two days ahead of programme. Measured floor-1 lighting load fell from 9.8 kW to 4.1 kW (58%). One risk is open: a four-week lead time on 46 emergency fittings, which we are covering with stock from a second supplier. No decisions are needed from the client this period.',
  kpis: [['Fittings installed', '104', '104', 'On track'], ['Lighting load reduction, floor 1', '55%', '58%', 'Ahead'], ['Out-of-hours working breaches', '0', '0', 'On track'], ['Snags open at week end', '≤ 5', '3', 'On track']],
  done: ['Lux survey of all three floors; design signed off on 20/01/2027', 'Floor 1: 104 panels and 15 emergency fittings installed and tested', 'Tenant briefing note issued via building management'],
  issues: [['Emergency fittings lead time now 4 weeks', 'Medium', 'Split order: 20 units from Pennine EW (in stock). Owner: Sam Reid, by 03/02'], ['Floor 3 riser access restricted by tenant comms room', 'Low', 'Access agreed for 06/02 with tenant IT. Owner: Priya Desai']],
  budget: [['Labour', gbp(8600), gbp(2950), gbp(8450)], ['Materials', gbp(6900), gbp(2410), gbp(6980)], ['Certification and aftercare', gbp(1900), gbp(0), gbp(1900)], ['Total', gbp(17400), gbp(5360), gbp(17330)]],
  next: ['Floor 2 installation, 01/02 to 06/02 (nights)', 'Receive split emergency-fitting delivery by 03/02', 'Interim test certificate for floors 1 and 2'],
});

// ── Contract ───────────────────────────────────────────────────────────────
interface Contract { ref: string; date: string; a: string[]; b: string[]; services: string; start: string; fee: string; terms: [string, string[]][]; signA: [string, string]; signB: [string, string] }
const contractLayout = (v: Contract): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.graphite, eyebrow: 'Agreement', title: 'Services Agreement', meta: [['Agreement no.', v.ref], ['Date', v.date], ['Start date', v.start]] }),
  parties(ACCENT.graphite, { title: 'Supplier', lines: v.a }, { title: 'Customer', lines: v.b }),
  h2('1. Services', ACCENT.graphite), justified(v.services),
  h2('2. Fees and payment', ACCENT.graphite), justified(v.fee),
  ...v.terms.flatMap(([title, clauses], i) => [h2(`${i + 3}. ${title}`, ACCENT.graphite), ...clauses.map((c, j) => justified([bold(`${i + 3}.${j + 1}  `), run(c)]))]),
  gap(),
  small('This template is a starting point, not legal advice. Check it suits your circumstances, or take advice from a solicitor, before you sign.'),
  signatures(ACCENT.graphite, { role: 'Signed for the Supplier', name: v.signA[0], title: v.signA[1] }, { role: 'Signed for the Customer', name: v.signB[0], title: v.signB[1] }),
];
const CONTRACT_TERMS: [string, string[]][] = [
  ['Standards', ['The Supplier will perform the Services with reasonable skill and care, in line with good industry practice and all applicable laws.', 'Each party will tell the other promptly about anything likely to delay or affect the Services.']],
  ['Changes', ['Either party may ask for a change to the Services. No change is binding until both parties agree it in writing, including any effect on fees or timing.']],
  ['Liability', ['Neither party limits liability for death or personal injury caused by negligence, for fraud, or for anything that cannot lawfully be limited.', 'Otherwise, each party’s total liability under this Agreement is limited to the fees paid or payable in the 12 months before the claim, and neither party is liable for loss of profit or indirect loss.']],
  ['Confidentiality and data', ['Each party will keep the other’s confidential information secret and use it only for this Agreement.', 'Each party will comply with the UK GDPR and the Data Protection Act 2018 for any personal data handled under this Agreement.']],
  ['Ending the Agreement', ['Either party may end this Agreement on 30 days’ written notice.', 'Either party may end it immediately if the other commits a material breach and does not put it right within 14 days of written notice, or becomes insolvent.']],
  ['General', ['This Agreement is the whole agreement between the parties about its subject. It is governed by the law of England and Wales, and the courts of England and Wales have exclusive jurisdiction.']],
];
export const contract = twoWays(contractLayout, {
  ref: '[AGR-001]', date: '[Date]', start: '[Start Date]',
  a: ['[Your Company Name]', '[Registered address]', 'Company no. [number]'], b: ['[Client Company]', '[Registered address]', 'Company no. [number]'],
  services: 'The Supplier will provide the services described in Schedule 1 (the “Services”) from the start date until the Services are complete or this Agreement ends.',
  fee: 'The Customer will pay the fees in Schedule 1. The Supplier will invoice [monthly in arrears / on the milestones in Schedule 1], and the Customer will pay each valid invoice within 30 days. Fees exclude VAT, which is added at the prevailing rate.',
  terms: CONTRACT_TERMS, signA: ['[Your Name]', '[Your position]'], signB: ['[Client Name]', '[Client position]'],
}, {
  ref: 'AGR-2026-0031', date: DATES.issue, start: DATES.start,
  a: [SENDER.name, 'Unit 7, Brookfield Trade Park, Leeds LS12 4QA', 'Company no. 13579246'], b: [CLIENT.company, '21 Quay Street, Manchester M3 4AE', 'Company no. 09876512'],
  services: 'The Supplier will provide planned preventive maintenance of the electrical installations at Canal Wharf and Quay Street, as described in Schedule 1 (the “Services”), from the start date for an initial term of 24 months.',
  fee: 'The Customer will pay £1,450 per month plus VAT for the Services, and reactive call-outs at the rates in Schedule 1. The Supplier will invoice monthly in arrears, and the Customer will pay each valid invoice within 30 days. Fees exclude VAT, which is added at the prevailing rate.',
  terms: CONTRACT_TERMS, signA: [SENDER.director, SENDER.directorTitle], signB: ['Marcus Vale', 'Operations Director'],
});

// ── Letterhead ─────────────────────────────────────────────────────────────
interface Letter { company: string; lines: string[]; date: string; ref: string; to: string[]; salutation: string; subject: string; body: string[]; close: string; signer: [string, string]; reg: string }
const letterLayout = (accent: string, kind: string) => (v: Letter): BlockNode[] => [
  ...masthead({ accent, name: v.company, lines: v.lines, kind, meta: [['Date', v.date], ['Our ref', v.ref]] }),
  ...v.to.map((line, i) => p(i === 0 ? [bold(line)] : line)),
  gap(), p(v.salutation), p([bold(v.subject)]),
  ...v.body.map(justified),
  gap(), p(v.close), gap(), gap(), p([bold(v.signer[0])]), p([muted(v.signer[1])]),
  ...footerNote(v.reg),
];
export const letterhead = twoWays(letterLayout(ACCENT.navy, ''), {
  company: '[Your Company Name]', lines: PH_LINES, date: '[Date]', ref: '[Reference]', to: ['[Recipient Name]', '[Company Name]', '[Address]'],
  salutation: 'Dear [Recipient Name],', subject: '[Subject of the letter]',
  body: ['[Opening: why you are writing, in one or two sentences.]', '[Main point: the facts, request or offer, with any dates and amounts.]', '[Close: what happens next and how to reach you.]'],
  close: 'Yours sincerely,', signer: ['[Your Name]', '[Job Title]'], reg: PH_REG,
}, {
  company: SENDER.name, lines: SENDER.lines, date: DATES.longIssue, ref: 'NG/HV/1214', to: [CLIENT.contact, CLIENT.title, CLIENT.company, ...CLIENT.lines],
  salutation: 'Dear Priya,', subject: 'Christmas and New Year cover for Canal Wharf and Quay Street',
  body: ['I am writing to confirm our emergency cover over the holiday period, as agreed at our meeting on 10 December.', 'From 24 December to 2 January our out-of-hours line, 0113 496 0199, will be staffed 24 hours a day, with an engineer on call within 60 minutes of either building. Planned maintenance visits resume on 5 January, and the January emergency lighting test at Quay Street moves from 2 to 6 January.', 'Thank you for your business this year. If anything changes in your holiday arrangements, please let me know and we will adjust the rota.'],
  close: 'Yours sincerely,', signer: [SENDER.director, `${SENDER.directorTitle}, ${SENDER.name}`], reg: SENDER.registration,
});
export const businessLetter = twoWays(letterLayout(ACCENT.graphite, 'Letter'), {
  company: '[Your Company Name]', lines: PH_LINES, date: '[Date]', ref: '[Reference]', to: ['[Recipient Name]', '[Company Name]', '[Address]'],
  salutation: 'Dear [Recipient Name],', subject: 'Re: [Subject]',
  body: ['Thank you for [their letter, call or meeting] on [date]. I am writing to [purpose].', '[Details: what you are confirming, asking or offering, with dates and amounts.]', 'Please let me know by [date] whether this suits you. You can reach me on [Phone] or at [Email].'],
  close: 'Yours sincerely,', signer: ['[Your Name]', '[Job Title], [Your Company Name]'], reg: PH_REG,
}, {
  company: SENDER.name, lines: SENDER.lines, date: DATES.longIssue, ref: 'NG/QT/0392', to: ['Ms Rebecca Lund', 'Head of Estates', 'Kirkstall Valley Academy', 'Abbey Road, Leeds LS5 3HP'],
  salutation: 'Dear Ms Lund,', subject: 'Re: Summer 2027 classroom lighting upgrade',
  body: ['Thank you for showing us around the science block on 8 December. I am writing to confirm the approach we discussed before we send a formal quotation.', 'We would replace the fittings in all 14 classrooms during the summer holiday, starting on 26 July and finishing by 20 August, so the block is ready for staff training days. All our engineers hold enhanced DBS checks, and we would work to your site safeguarding rules throughout.', 'If this suits you, we will send a fixed-price quotation by 8 January. You can reach me on 0113 496 0127 or at daniel.mercer@northgate-ie.co.uk.'],
  close: 'Yours sincerely,', signer: [SENDER.director, `${SENDER.directorTitle}, ${SENDER.name}`], reg: SENDER.registration,
});

// ── Business plan ──────────────────────────────────────────────────────────
interface Plan { name: string; year: string; owner: string; summary: string; problem: string; offer: string[]; market: Cell[][]; competitors: Cell[][]; marketing: string[]; ops: string[]; team: Cell[][]; finance: Cell[][]; funding: string; risks: Cell[][]; milestones: Cell[][] }
const planLayout = (v: Plan): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.forest, eyebrow: 'Business plan', title: v.name, subtitle: v.year, meta: [['Prepared by', v.owner]] }),
  h2('1. Executive summary', ACCENT.forest), justified(v.summary),
  h2('2. The problem and our answer', ACCENT.forest), justified(v.problem), bullets(...v.offer),
  h2('3. Market', ACCENT.forest), dataTable([['Segment', 'Size', 'Why they buy'], ...v.market], ACCENT.forest, { widths: [180, 120, 300] }),
  h3('Competitors'), dataTable([['Competitor', 'Strength', 'Where we win'], ...v.competitors], ACCENT.forest, { widths: [160, 200, 240] }),
  h2('4. Marketing and sales', ACCENT.forest), bullets(...v.marketing),
  h2('5. Operations', ACCENT.forest), bullets(...v.ops),
  h2('6. Team', ACCENT.forest), dataTable([['Person', 'Role', 'Background'], ...v.team], ACCENT.forest, { widths: [150, 150, 300] }),
  h2('7. Financial forecast', ACCENT.forest),
  dataTable([['', 'Year 1', 'Year 2', 'Year 3'], ...v.finance], ACCENT.forest, { widths: [210, 130, 130, 130], align: ['left', 'right', 'right', 'right'] }),
  callout(ACCENT.forest, 'Funding', v.funding),
  h2('8. Risks', ACCENT.forest), dataTable([['Risk', 'Likelihood', 'How we manage it'], ...v.risks], ACCENT.forest, { widths: [200, 100, 300] }),
  h2('9. Milestones', ACCENT.forest), dataTable([['Milestone', 'When'], ...v.milestones], ACCENT.forest, { widths: [420, 180] }),
];
export const businessPlan = twoWays(planLayout, {
  name: '[Your Business Name]', year: '[Year]', owner: '[Your Name]',
  summary: '[One paragraph: what the business does, who for, why now, how it makes money, and what you are asking for.]',
  problem: '[The problem your customers have, and what it costs them.]', offer: ['[Product or service 1 and its price]', '[Product or service 2 and its price]'],
  market: [['[Segment]', '[Number or £ value]', '[Their main reason to buy]']], competitors: [['[Competitor]', '[What they do well]', '[Your advantage]']],
  marketing: ['[Channel 1, budget and expected leads]', '[Channel 2]'], ops: ['[Premises, equipment, suppliers]', '[Insurance, accreditation, compliance]'],
  team: [['[Your Name]', '[Role]', '[Relevant experience]']],
  finance: [['Revenue', '£0', '£0', '£0'], ['Gross profit', '£0', '£0', '£0'], ['Overheads', '£0', '£0', '£0'], ['Net profit before tax', '£0', '£0', '£0']],
  funding: '[How much you need, what it pays for, and when it will be repaid or returned.]',
  risks: [['[Risk]', '[Low/Med/High]', '[Mitigation]']], milestones: [['[Milestone]', '[Date]']],
}, {
  name: 'Northgate Interiors & Electrical', year: 'Plan for 2027–2029', owner: `${SENDER.director}, ${SENDER.directorTitle}`,
  summary: 'Northgate is a Leeds electrical and interiors contractor serving commercial landlords and schools across West Yorkshire. Revenue was £1.24m in 2026 with a 9% net margin. This plan grows revenue to £2.1m by 2029 by adding a planned-maintenance division that turns one-off fit-out clients into monthly contracts. We are seeking a £180,000 asset-finance facility for vans and test equipment.',
  problem: 'Mid-sized landlords juggle separate contractors for fit-out, compliance testing and repairs. Certificates lapse, tenants complain and costs are unpredictable.', offer: ['Fit-out electrics and interiors, fixed-price (average job £38,000)', 'Planned maintenance from £950 per building per month, including all statutory testing', 'Reactive call-out within 4 hours, 24/7, for maintenance clients'],
  market: [['Commercial landlords, West Yorkshire', '~420 multi-let buildings', 'One contractor, certificates always in date'], ['Academies and schools', '~310 sites', 'Holiday-period delivery, DBS-checked staff'], ['Retail and hospitality', '~1,100 premises', 'Out-of-hours work, minimal downtime']],
  competitors: [['National FM firms', 'Scale and price on big portfolios', 'Named local engineer; 4-hour response'], ['Sole traders', 'Low day rates', 'Certification, insurance and capacity']],
  marketing: ['Account management of 38 existing fit-out clients (target: 12 convert to maintenance)', 'Case studies and LinkedIn content for estates managers (£6,000 a year)', 'Tender framework applications: YPO and two local authority frameworks'], ops: ['Move to a 3,200 sq ft unit at Brookfield Trade Park (signed)', 'NICEIC Approved Contractor, SafeContractor and CHAS accredited', 'Job management on tablets; certificates issued digitally on the day'],
  team: [[SENDER.director, 'Managing Director', '18 years in commercial electrical contracting'], ['Helen Ashworth', 'Finance and Accounts', 'Chartered accountant (ACCA); formerly at a regional M&E firm'], ['Sam Reid', 'Project Manager', 'Leads fit-out delivery; SMSTS and 18th Edition qualified']],
  finance: [['Revenue', '£1,420,000', '£1,760,000', '£2,100,000'], ['Gross profit', '£440,000', '£563,000', '£693,000'], ['Overheads', '£305,000', '£370,000', '£430,000'], ['Net profit before tax', '£135,000', '£193,000', '£263,000']],
  funding: 'We are seeking a £180,000 asset-finance facility over five years for six vans and a set of calibrated test equipment, repaid from maintenance-contract income (about £3,400 a month).',
  risks: [['Slower conversion of fit-out clients to maintenance', 'Medium', 'Introductory first-quarter discount; pipeline reviewed monthly'], ['Shortage of qualified electricians', 'High', 'Two apprentices a year; retention bonus at 2 years'], ['Late payment by clients', 'Medium', 'Direct debit for maintenance; credit checks on new accounts']],
  milestones: [['Maintenance division launched with 5 buildings', 'March 2027'], ['20 buildings under contract', 'December 2027'], ['Second team based in Bradford', 'June 2028'], ['Revenue of £2.1m', 'December 2029']],
});

