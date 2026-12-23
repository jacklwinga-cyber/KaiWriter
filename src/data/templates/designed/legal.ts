/** Legal templates: NDA, legal letter, compliance policy, employment agreement, privacy policy, terms, SLA, vendor agreement. */
import {
  ACCENT, bold, bullets, callout, dataTable, footerNote, gap, h2, justified, keyDetails, masthead, muted, p, parties, run,
  signatures, small, titleBlock, twoWays, type BlockNode, type Cell,
} from '../kit';
import { CLIENT, DATES, SENDER, SUPPLIER } from '../sampleProfiles';

const NOT_ADVICE = 'This template is a starting point, not legal advice. Check it suits your circumstances, or take advice from a solicitor, before you rely on it.';
const A: string = ACCENT.graphite;

type Clause = [string, string[]];
/** Numbered clauses: "1. Heading" then "1.1  text". */
function clauses(list: Clause[], accent = A, start = 1): BlockNode[] {
  return list.flatMap(([title, items], i) => [
    h2(`${i + start}. ${title}`, accent),
    ...items.map((text, j) => justified([bold(`${i + start}.${j + 1}  `), run(text)])),
  ]);
}

interface Agreement { title: string; ref: string; date: string; a: [string, string[]]; b: [string, string[]]; recital: string; body: Clause[]; signA: [string, string]; signB: [string, string]; schedule?: [string, Cell[][], number[]] }
const agreementLayout = (accent: string) => (v: Agreement): BlockNode[] => [
  ...titleBlock({ accent, eyebrow: 'Agreement', title: v.title, meta: [['Reference', v.ref], ['Date', v.date]] }),
  parties(accent, { title: v.a[0], lines: v.a[1] }, { title: v.b[0], lines: v.b[1] }),
  callout(accent, 'Background', v.recital),
  ...clauses(v.body, accent),
  ...(v.schedule ? [h2(v.schedule[0], accent), dataTable(v.schedule[1], accent, { widths: v.schedule[2] })] : []),
  gap(), small(NOT_ADVICE),
  signatures(accent, { role: `Signed for ${v.a[0].toLowerCase()}`, name: v.signA[0], title: v.signA[1] }, { role: `Signed for ${v.b[0].toLowerCase()}`, name: v.signB[0], title: v.signB[1] }),
];
const PH_A = (label: string): [string, string[]] => [label, ['[Your Company Name]', '[Registered address]', 'Company no. [number]']];
const PH_B = (label: string): [string, string[]] => [label, ['[Client Company]', '[Registered address]', 'Company no. [number]']];
const NG = (label: string): [string, string[]] => [label, [SENDER.name, 'Unit 7, Brookfield Trade Park, Leeds LS12 4QA', 'Company no. 13579246']];
const HV = (label: string): [string, string[]] => [label, [CLIENT.company, '21 Quay Street, Manchester M3 4AE', 'Company no. 09876512']];

// ── NDA ────────────────────────────────────────────────────────────────────
const ndaBody = (purpose: string, years: string): Clause[] => [
  ['Confidential information', [`“Confidential Information” means any information, in any form, that one party (the Discloser) gives the other (the Recipient) in connection with ${purpose}, and that is marked confidential or would reasonably be seen as confidential.`, 'It does not include information that is or becomes public through no fault of the Recipient, that the Recipient already lawfully had, or that the Recipient develops independently.']],
  ['Obligations', ['The Recipient will keep the Confidential Information secret, use it only for the purpose above, and protect it with at least the care it uses for its own confidential information.', 'The Recipient may share it only with employees and advisers who need to know it for that purpose and who are bound by equivalent duties of confidence.']],
  ['Required disclosure', ['The Recipient may disclose Confidential Information if required by law, a court or a regulator, but will (where allowed) tell the Discloser first and disclose only what is required.']],
  ['Return and duration', ['On request, the Recipient will return or securely destroy the Confidential Information.', `These obligations last for ${years} from the date of this Agreement.`]],
  ['General', ['Nothing in this Agreement transfers ownership of any information or intellectual property. It is governed by the law of England and Wales, and the courts of England and Wales have exclusive jurisdiction.']],
];
export const nda = twoWays(agreementLayout(A), {
  title: 'Mutual Non-Disclosure Agreement', ref: '[NDA-001]', date: '[Effective Date]', a: PH_A('Party A'), b: PH_B('Party B'),
  recital: 'The parties wish to share confidential information to discuss [the purpose, e.g. a possible joint project] and agree to protect it on the terms below.',
  body: ndaBody('[the purpose]', '[three] years'), signA: ['[Your Name]', '[Job Title]'], signB: ['[Client Name]', '[Job Title]'],
}, {
  title: 'Mutual Non-Disclosure Agreement', ref: 'NDA-2026-0014', date: DATES.issue, a: NG('Party A'), b: HV('Party B'),
  recital: 'The parties wish to share building drawings, tenant information and pricing to discuss a planned-maintenance contract for Harrow & Vale’s Leeds and Manchester portfolio, and agree to protect that information on the terms below.',
  body: ndaBody('the proposed planned-maintenance contract', 'three years'), signA: [SENDER.director, SENDER.directorTitle], signB: ['Marcus Vale', 'Operations Director'],
});

// ── Legal letter ───────────────────────────────────────────────────────────
interface LegalLetter { sender: string; lines: string[]; date: string; ref: string; to: string[]; status: string; salutation: string; subject: string; body: string[]; demands: string[]; deadline: string; signer: [string, string]; reg: string }
const legalLetterLayout = (v: LegalLetter): BlockNode[] => [
  ...masthead({ accent: ACCENT.burgundy, name: v.sender, lines: v.lines, kind: 'Letter', meta: [['Date', v.date], ['Our ref', v.ref]] }),
  p([run(v.status.toUpperCase(), { bold: true, color: ACCENT.burgundy, spacing: 1 })]),
  ...v.to.map((line, i) => p(i ? line : [bold(line)])),
  gap(), p(v.salutation), p([bold(v.subject)]),
  ...v.body.map(justified),
  callout(ACCENT.burgundy, 'What we ask you to do', ...v.demands.map((d, i) => `${i + 1}. ${d}`)),
  justified(v.deadline),
  gap(), p('Yours faithfully,'), gap(), p([bold(v.signer[0])]), p([muted(v.signer[1])]),
  ...footerNote(v.reg),
];
export const legalLetter = twoWays(legalLetterLayout, {
  sender: '[Your Company Name]', lines: ['[Address]', '[Phone] · [Email]'], date: '[Date]', ref: '[Reference]', to: ['[Recipient Name]', '[Company Name]', '[Address]'], status: 'Letter before action', salutation: 'Dear [Recipient Name],', subject: 'Re: [Subject, e.g. unpaid invoice INV-001 for £0.00]',
  body: ['[Set out the facts: what was agreed, what you did, and what the other party has not done.]', '[Set out what you have already done to resolve it, with dates.]'], demands: ['[What they must do, e.g. pay £0.00 in full]', '[By when]'],
  deadline: 'If we do not hear from you within 30 days of the date of this letter, we may start court proceedings without further notice, and ask the court to award interest and costs. Please read the enclosed information sheet and reply form.', signer: ['[Your Name]', '[Job Title]'], reg: '[Company registration details]',
}, {
  sender: SENDER.name, lines: SENDER.lines.slice(0, 3), date: '18 January 2027', ref: 'NG/LBA/0371', to: ['The Directors', 'Coleman Retail (Leeds) Ltd', '88 Briggate, Leeds LS1 6NP'], status: 'Letter before action', salutation: 'Dear Sirs,', subject: 'Re: Unpaid invoice INV-2026-0355 for £2,736.00',
  body: ['On 2 September 2026 you accepted our quotation QT-2026-0301 to replace the shop-floor lighting at 88 Briggate. We completed the work on 18 September and issued invoice INV-2026-0355 for £2,736.00 including VAT, payable within 30 days.', 'Payment was due on 18 October 2026. We sent reminders on 26 October, 16 November and 14 December 2026, and you have not paid or raised any complaint about the work.'],
  demands: ['Pay £2,736.00, plus statutory interest of £82.75 (8% above a 4% Bank of England base rate, 18 October 2026 to 18 January 2027) and fixed compensation of £70.00 under the Late Payment of Commercial Debts (Interest) Act 1998, a total of £2,888.75', 'Pay within 30 days of the date of this letter, to the bank account on the invoice'],
  deadline: 'If we do not receive payment or a reasoned response within 30 days of the date of this letter, we intend to start proceedings in the County Court without further notice. If you dispute the debt, please tell us why in writing.', signer: ['Helen Ashworth', 'Accounts Manager, for and on behalf of Northgate Interiors & Electrical Ltd'], reg: SENDER.registration,
});

// ── Compliance policy ──────────────────────────────────────────────────────
interface Policy { org: string; title: string; ref: string; owner: string; approved: string; review: string; version: string; purpose: string; scope: string; body: Clause[]; roles: Cell[][]; history: Cell[][] }
const policyLayout = (accent: string) => (v: Policy): BlockNode[] => [
  ...titleBlock({ accent, eyebrow: `${v.org} · Policy`, title: v.title, meta: [['Policy number', v.ref], ['Owner', v.owner], ['Approved', v.approved], ['Next review', v.review], ['Version', v.version]] }),
  h2('Purpose', accent), justified(v.purpose),
  h2('Scope', accent), justified(v.scope),
  ...clauses(v.body, accent),
  h2('Responsibilities', accent), dataTable([['Who', 'Responsible for'], ...v.roles], accent, { widths: [180, 420] }),
  h2('Version history', accent), dataTable([['Version', 'Date', 'Change', 'Approved by'], ...v.history], accent, { widths: [70, 100, 290, 140], size: 14 }),
];
export const compliancePolicy = twoWays(policyLayout(ACCENT.teal), {
  org: '[Your Company Name]', title: '[Policy name, e.g. Anti-Bribery Policy]', ref: '[POL-001]', owner: '[Name, Job Title]', approved: '[Date]', review: '[Date, usually one year on]', version: '1.0',
  purpose: '[Why the policy exists and what it protects.]', scope: '[Who it applies to: employees, contractors, agents, and where.]',
  body: [['Policy statement', ['[What the organisation commits to.]']], ['Rules', ['[What people must do.]', '[What people must not do.]']], ['Reporting concerns', ['[How to raise a concern, and protection from retaliation.]']], ['Breaches', ['[What happens if the policy is broken.]']]],
  roles: [['[Board or directors]', '[Approving the policy]'], ['[Managers]', '[Making sure their teams follow it]'], ['[All staff]', '[Following it and reporting concerns]']],
  history: [['1.0', '[Date]', 'First version', '[Name]']],
}, {
  org: SENDER.name, title: 'Anti-Bribery and Gifts Policy', ref: 'NG-POL-007', owner: 'Helen Ashworth, Finance and Accounts', approved: '01/12/2026', review: '01/12/2027', version: '2.1',
  purpose: 'Northgate does not offer, pay, request or accept bribes, in any form. This policy explains how we comply with the Bribery Act 2010 and how employees should handle gifts and hospitality.', scope: 'This policy applies to all employees, apprentices, subcontractors and anyone acting on Northgate’s behalf, on every site and in every dealing with clients, suppliers and public officials.',
  body: [['Policy statement', ['We win work on price, quality and service. A bribe is anything of value offered or accepted to influence a business decision improperly, and it is a criminal offence for the person and for the company.']], ['Gifts and hospitality', ['You may accept or give modest gifts or hospitality worth up to £50 that are occasional, open and not linked to a decision, such as a client lunch or a branded diary.', 'Anything worth more than £50, or any cash or voucher of any value, must be declined, or approved in advance by a director and recorded in the gifts register.', 'Never offer anything to a public official without a director’s written approval.']], ['Reporting concerns', ['If you are offered a bribe or suspect one, tell a director or Helen Ashworth straight away, or use the confidential line on 0113 496 0188. No one will suffer any detriment for raising a concern in good faith.']], ['Breaches', ['A breach of this policy is gross misconduct and may lead to dismissal, and to the end of any subcontract. We will report suspected offences to the police.']]],
  roles: [['Directors', 'Approving this policy, approving gifts over £50, reviewing the register every quarter'], ['Project managers', 'Briefing site teams and subcontractors at induction'], ['All staff', 'Following this policy and reporting any concern']],
  history: [['1.0', '04/03/2019', 'First version', 'Daniel Mercer'], ['2.0', '15/11/2024', 'Added £50 limit and confidential line', 'Daniel Mercer'], ['2.1', '01/12/2026', 'Annual review; register now online', 'Daniel Mercer']],
});

// ── Employment agreement ───────────────────────────────────────────────────
interface Employment { employer: [string, string[]]; employee: [string, string[]]; date: string; ref: string; terms: [string, string][]; body: Clause[]; signA: [string, string]; signB: [string, string] }
const employmentLayout = (v: Employment): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.navy, eyebrow: 'Written statement of employment particulars', title: 'Contract of Employment', meta: [['Reference', v.ref], ['Date', v.date]] }),
  parties(ACCENT.navy, { title: v.employer[0], lines: v.employer[1] }, { title: v.employee[0], lines: v.employee[1] }),
  h2('Key terms', ACCENT.navy), keyDetails(v.terms, ACCENT.navy, [200, 400]),
  ...clauses(v.body, ACCENT.navy),
  gap(), small('This contract, with the staff handbook, is the written statement required by section 1 of the Employment Rights Act 1996. ' + NOT_ADVICE),
  signatures(ACCENT.navy, { role: 'Signed for the employer', name: v.signA[0], title: v.signA[1] }, { role: 'Signed by the employee', name: v.signB[0], title: v.signB[1] }),
];
const EMP_BODY: Clause[] = [
  ['Duties', ['You will carry out the duties of your role and any other reasonable duties we ask of you, and follow our policies and lawful instructions.']],
  ['Pay and pension', ['Your salary is paid monthly in arrears by bank transfer on the last working day of each month.', 'We will enrol you in our workplace pension scheme in line with auto-enrolment law. We contribute 5% of qualifying earnings.']],
  ['Hours and holiday', ['Your holiday year runs from 1 January to 31 December. Holiday must be agreed in advance with your manager.']],
  ['Sickness', ['Tell your manager before your usual start time on the first day of absence. You are entitled to Statutory Sick Pay if you qualify.']],
  ['Ending employment', ['After the probation period, either party must give the notice shown in the key terms, or the statutory minimum if longer.', 'Our disciplinary and grievance procedures are in the staff handbook. They do not form part of this contract.']],
  ['Confidentiality and data', ['You must not disclose our confidential information or our clients’ during or after your employment. We process your personal data as set out in our employee privacy notice.']],
];
export const employmentAgreement = twoWays(employmentLayout, {
  employer: ['Employer', ['[Your Company Name]', '[Registered address]']], employee: ['Employee', ['[Employee name]', '[Address]']], date: '[Date]', ref: '[EMP-001]',
  terms: [['Job title', '[Job title]'], ['Start date', '[Start Date]'], ['Place of work', '[Address, or “various sites”]'], ['Salary', '[£00,000] a year'], ['Hours', '[37.5] hours a week, [Monday to Friday], [08:00–16:30]'], ['Holiday', '[28] days a year including bank holidays'], ['Probation', '[3] months'], ['Notice', '[1 month] from either party after probation']],
  body: EMP_BODY, signA: ['[Your Name]', '[Job Title]'], signB: ['[Employee name]', '[Job title]'],
}, {
  employer: ['Employer', [SENDER.name, 'Unit 7, Brookfield Trade Park, Leeds LS12 4QA']], employee: ['Employee', ['Jordan Hayes', '41 Stanningley Road, Leeds LS13 3BA']], date: DATES.issue, ref: 'NG-EMP-2027-002',
  terms: [['Job title', 'Approved Electrician'], ['Start date', DATES.start], ['Place of work', 'Clients’ sites across West Yorkshire, based at Brookfield Trade Park'], ['Salary', '£38,500 a year, plus a company van and fuel card'], ['Hours', '40 hours a week, Monday to Friday, 07:30–16:00, with paid overtime at time and a half'], ['Holiday', '28 days a year including bank holidays, rising to 30 after 3 years'], ['Probation', '3 months'], ['Notice', '1 month from either party after probation; 1 week during probation']],
  body: EMP_BODY, signA: [SENDER.director, SENDER.directorTitle], signB: ['Jordan Hayes', 'Approved Electrician'],
});

// ── Privacy policy ─────────────────────────────────────────────────────────
interface Privacy { org: string; updated: string; contact: string[]; intro: string; data: Cell[][]; share: string[]; keep: Cell[][]; rights: string[]; complain: string }
const privacyLayout = (v: Privacy): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.teal, eyebrow: v.org, title: 'Privacy notice', meta: [['Last updated', v.updated]] }),
  justified(v.intro),
  h2('1. Who we are', ACCENT.teal), ...v.contact.map((c) => p(c)),
  h2('2. What we collect and why', ACCENT.teal),
  dataTable([['Information', 'Why we use it', 'Lawful basis'], ...v.data], ACCENT.teal, { widths: [180, 270, 150], size: 14 }),
  h2('3. Who we share it with', ACCENT.teal), bullets(...v.share),
  p('We do not sell your information. If we transfer it outside the UK, we use safeguards approved under UK data protection law.'),
  h2('4. How long we keep it', ACCENT.teal), dataTable([['Information', 'Kept for'], ...v.keep], ACCENT.teal, { widths: [360, 240], size: 14 }),
  h2('5. Your rights', ACCENT.teal), bullets(...v.rights),
  h2('6. Complaints', ACCENT.teal), justified(v.complain),
];
const RIGHTS = ['See the information we hold about you (a subject access request)', 'Ask us to correct it, or delete it where we no longer need it', 'Object to, or ask us to restrict, how we use it', 'Ask for a copy in a portable format', 'Withdraw consent at any time, where we rely on consent'];
export const privacyPolicy = twoWays(privacyLayout, {
  org: '[Your Company Name]', updated: '[Date]', contact: ['[Your Company Name], [Address]', 'Data protection contact: [Name], [Email]', 'ICO registration number: [number]'],
  intro: 'This notice explains what personal information we collect, how we use it, and your rights under the UK GDPR and the Data Protection Act 2018.',
  data: [['[Contact details]', '[To reply to enquiries and provide services]', '[Contract]'], ['[Payment details]', '[To take payment]', '[Contract]'], ['[Marketing preferences]', '[To send newsletters]', '[Consent]']],
  share: ['[Service providers, e.g. IT, email and payment processors]', '[Professional advisers]', '[Authorities, where the law requires]'], keep: [['[Customer records]', '[6 years after our last contract]'], ['[Enquiries that do not lead to work]', '[12 months]']],
  rights: RIGHTS, complain: 'Please contact us first so we can try to put things right. You can also complain to the Information Commissioner’s Office (ico.org.uk, 0303 123 1113).',
}, {
  org: SENDER.name, updated: '01/12/2026', contact: [`${SENDER.name}, Unit 7, Brookfield Trade Park, Leeds LS12 4QA`, 'Data protection contact: Helen Ashworth, privacy@northgate-ie.co.uk', 'ICO registration number: ZB123456'],
  intro: 'This notice explains what personal information Northgate collects when you contact us, become a customer, or have work carried out at your property, how we use it, and your rights under the UK GDPR and the Data Protection Act 2018.',
  data: [['Name, phone, email and address', 'To reply to enquiries, quote, carry out and certify work', 'Contract'], ['Property access notes and tenant contacts', 'To arrange access for testing and repairs', 'Legitimate interests'], ['Bank and payment details', 'To take payment and issue refunds', 'Contract'], ['Certificates and test results', 'To meet our legal and NICEIC obligations', 'Legal obligation'], ['Newsletter preferences', 'To send The Northgate Wire', 'Consent']],
  share: ['Our IT, email, accounting and job-management providers, under contract', 'NICEIC and local authority building control, for certification and Part P notification', 'Our insurers and professional advisers', 'The police or other authorities, where the law requires'],
  keep: [['Customer and job records, certificates', '6 years after the work (certificates: life of the installation)'], ['Enquiries that do not lead to work', '12 months'], ['Newsletter subscribers', 'Until you unsubscribe']],
  rights: RIGHTS, complain: 'Please contact Helen Ashworth first so we can try to put things right. You can also complain to the Information Commissioner’s Office (ico.org.uk, 0303 123 1113).',
});

// ── Terms of service ───────────────────────────────────────────────────────
interface Terms { org: string; updated: string; intro: string; body: Clause[]; contact: string }
const termsLayout = (v: Terms): BlockNode[] => [
  ...titleBlock({ accent: A, eyebrow: v.org, title: 'Terms and conditions of service', meta: [['Last updated', v.updated]] }),
  callout(A, 'In short', v.intro),
  ...clauses(v.body),
  gap(), small(v.contact), small(NOT_ADVICE),
];
export const termsOfService = twoWays(termsLayout, {
  org: '[Your Company Name]', updated: '[Date]', intro: '[Two sentences: what these terms cover and the most important points for customers.]',
  body: [['About these terms', ['[Who you are, and that these terms apply to every order.]']], ['Quotes and orders', ['[How long quotes last and when a contract is formed.]']], ['Prices and payment', ['[Deposits, invoicing and payment terms.]']], ['Your rights to cancel', ['[For consumers: the 14-day cancellation period.]']], ['Our liability', ['[What you are and are not responsible for.]']], ['Complaints and law', ['[How to complain; governing law.]']]],
  contact: 'Questions about these terms: [Email] · [Phone]',
}, {
  org: SENDER.name, updated: '01/12/2026', intro: 'These terms apply to all work we carry out. If you are a consumer, you can cancel within 14 days of accepting our quote, and nothing here affects your statutory rights.',
  body: [['About these terms', [`These terms apply when ${SENDER.name} (“we”) quotes for or carries out work for you. They apply instead of any terms you send us.`]], ['Quotes and orders', ['Our quotes are valid for 30 days. A contract is formed when you accept a quote in writing or by email.', 'Quotes are based on what we can see at survey. If we find hidden problems, we will stop, explain and quote before doing extra work.']], ['Prices and payment', ['Prices include VAT for consumers and exclude VAT for business customers unless stated.', 'We may ask for a deposit of up to 25% for jobs over £2,000. Invoices are payable within 14 days (consumers) or 30 days (businesses).']], ['Your rights to cancel', ['If you are a consumer and accepted our quote away from our premises or online, you can cancel within 14 days. If you ask us to start within that period, you will pay for work already done.']], ['Our work and guarantee', ['We carry out work with reasonable care and skill, to BS 7671 where it applies, and guarantee our workmanship for 12 months. Manufacturers’ warranties apply to equipment.']], ['Our liability', ['We are responsible for loss that is a foreseeable result of our breach of these terms or our negligence. We do not limit liability for death or personal injury caused by our negligence, or for anything that cannot lawfully be limited.', 'For business customers, our total liability is limited to the price of the job, and we are not liable for loss of profit or indirect loss.']], ['Complaints and law', ['Please tell us about any problem straight away so we can put it right. If we cannot resolve a complaint, consumers may use the NICEIC complaints process. These terms are governed by the law of England and Wales.']]],
  contact: 'Questions about these terms: hello@northgate-ie.co.uk · 0113 496 0127',
});

// ── SLA ────────────────────────────────────────────────────────────────────
interface Sla { title: string; ref: string; date: string; a: [string, string[]]; b: [string, string[]]; service: string; hours: string; levels: Cell[][]; targets: Cell[][]; credits: Cell[][]; reporting: string[]; signA: [string, string]; signB: [string, string] }
const slaLayout = (v: Sla): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.teal, eyebrow: 'Service level agreement', title: v.title, meta: [['Reference', v.ref], ['Effective date', v.date], ['Service hours', v.hours]] }),
  parties(ACCENT.teal, { title: v.a[0], lines: v.a[1] }, { title: v.b[0], lines: v.b[1] }),
  h2('1. Service', ACCENT.teal), justified(v.service),
  h2('2. Priority levels', ACCENT.teal), dataTable([['Priority', 'Definition', 'Example'], ...v.levels], ACCENT.teal, { widths: [100, 270, 230], size: 14 }),
  h2('3. Targets', ACCENT.teal), dataTable([['Priority', 'Respond on site', 'Make safe', 'Fix or plan'], ...v.targets], ACCENT.teal, { widths: [120, 160, 160, 160] }),
  h2('4. Service credits', ACCENT.teal), dataTable([['Monthly performance', 'Credit'], ...v.credits], ACCENT.teal, { widths: [400, 200] }),
  small('Service credits are the client’s only financial remedy for missing a target, and are capped at 15% of the monthly fee. They do not apply where a delay is caused by lack of access or events outside the supplier’s control.'),
  h2('5. Reporting and review', ACCENT.teal), bullets(...v.reporting),
  gap(), small(NOT_ADVICE),
  signatures(ACCENT.teal, { role: 'For the supplier', name: v.signA[0], title: v.signA[1] }, { role: 'For the client', name: v.signB[0], title: v.signB[1] }),
];
export const slaAgreement = twoWays(slaLayout, {
  title: '[Service name] SLA', ref: '[SLA-001]', date: '[Effective Date]', hours: '[e.g. 24/7, or Mon–Fri 08:00–18:00]', a: PH_A('Supplier'), b: PH_B('Client'),
  service: '[What the supplier provides under this SLA, and the main agreement it belongs to.]',
  levels: [['P1', '[Critical: service down or safety risk]', '[Example]'], ['P2', '[Major: significant impact]', '[Example]'], ['P3', '[Minor: limited impact]', '[Example]']],
  targets: [['P1', '[0 hours]', '[0 hours]', '[0 hours]'], ['P2', '[0 hours]', '[0 hours]', '[0 days]'], ['P3', '[0 days]', '—', '[0 days]']],
  credits: [['[95% or more of targets met]', 'None'], ['[90–94.9%]', '[5% of monthly fee]'], ['[Below 90%]', '[10% of monthly fee]']], reporting: ['[Monthly report: what it includes]', '[Quarterly review meeting]'],
  signA: ['[Your Name]', '[Job Title]'], signB: ['[Client Name]', '[Job Title]'],
}, {
  title: 'Electrical maintenance and reactive response SLA', ref: 'SLA-2027-0003', date: DATES.effective, hours: '24 hours a day, 365 days a year (reactive); Mon–Fri 07:30–17:00 (planned)', a: NG('Supplier'), b: HV('Client'),
  service: 'This SLA forms part of Services Agreement AGR-2026-0031. It sets the response times for reactive electrical faults at Canal Wharf (Leeds) and Quay Street (Manchester), and how performance is measured and reported.',
  levels: [['P1 Critical', 'Danger to people, or loss of power or lighting to a whole floor', 'Exposed live conductors; floor-wide outage'], ['P2 Urgent', 'Loss of a service affecting a tenant’s work', 'Lighting out in a meeting room; tripping circuit'], ['P3 Routine', 'A fault with little effect on use of the building', 'Single failed fitting; loose cover plate']],
  targets: [['P1 Critical', '2 hours', '4 hours', '24 hours'], ['P2 Urgent', '4 hours', '8 hours', '3 working days'], ['P3 Routine', 'Next planned visit', '—', '10 working days']],
  credits: [['95% or more of targets met', 'None'], ['90–94.9% of targets met', '5% of monthly fee'], ['85–89.9% of targets met', '10% of monthly fee'], ['Below 85% of targets met', '15% of monthly fee']],
  reporting: ['Monthly report by the 5th working day: every call, its priority, times and outcome', 'Quarterly review with Harrow & Vale’s Facilities Manager', 'Any missed P1 target reviewed in writing within 5 working days'],
  signA: [SENDER.director, SENDER.directorTitle], signB: ['Marcus Vale', 'Operations Director'],
});

// ── Vendor agreement ───────────────────────────────────────────────────────
const vendorBody = (terms: string, delivery: string): Clause[] => [
  ['Supply', ['The Supplier will supply the goods in the schedule, at the prices shown, when the Buyer places a purchase order quoting this Agreement.', 'Each purchase order is a separate contract on these terms. Nothing obliges the Buyer to order a minimum quantity.']],
  ['Delivery', [delivery, 'Risk passes to the Buyer on delivery; ownership passes on payment. The Buyer may reject goods that are damaged, wrong or late, by notice within 5 working days.']],
  ['Quality', ['Goods must match their description, be of satisfactory quality, be fit for purpose and comply with UK law, including UKCA or CE marking where required.']],
  ['Prices and payment', [terms, 'Prices are fixed for 12 months, then may be reviewed once a year on 30 days’ written notice.']],
  ['Liability and insurance', ['The Supplier will maintain product liability insurance of at least £5 million and show evidence on request. Neither party limits liability for death or personal injury caused by negligence, or for fraud.']],
  ['Term and ending', ['This Agreement lasts 24 months and then continues until either party gives 3 months’ written notice. Either party may end it immediately for a material breach not remedied within 14 days.']],
  ['General', ['This Agreement is governed by the law of England and Wales, and the courts of England and Wales have exclusive jurisdiction.']],
];
export const vendorAgreement = twoWays(agreementLayout(ACCENT.bronze), {
  title: 'Supply Agreement', ref: '[VND-001]', date: '[Effective Date]', a: ['Buyer', ['[Your Company Name]', '[Address]', 'Company no. [number]']], b: ['Supplier', ['[Supplier name]', '[Address]', 'Company no. [number]']],
  recital: 'The Buyer wishes to buy, and the Supplier wishes to supply, [the goods] on the terms below.',
  body: vendorBody('The Buyer will pay each valid invoice within [30] days of the end of the month of delivery.', 'The Supplier will deliver to the address on each order within [3] working days, between [07:30] and [15:00].'),
  schedule: ['Schedule: goods and prices', [['Code', 'Description', 'Unit price (ex VAT)'], ['[Code]', '[Description]', '£0.00']], [120, 340, 140]],
  signA: ['[Your Name]', '[Job Title]'], signB: ['[Supplier contact]', '[Job Title]'],
}, {
  title: 'Supply Agreement', ref: 'VND-2027-0002', date: DATES.effective, a: NG('Buyer'), b: ['Supplier', [SUPPLIER.company, ...SUPPLIER.lines, 'Company no. 04412987']],
  recital: 'Northgate buys cable, containment, accessories and lighting for commercial projects. Pennine Electrical Wholesale agrees to supply them at fixed trade prices, with next-day delivery to Northgate’s sites across West Yorkshire.',
  body: vendorBody('The Buyer will pay each valid invoice within 30 days of the end of the month of delivery. Invoices must quote the Buyer’s purchase order number.', 'The Supplier will deliver to the site on each order by 10:00 the next working day for orders placed before 15:00, and call the site contact 30 minutes before arrival.'),
  schedule: ['Schedule: goods and prices', [['Code', 'Description', 'Unit price (ex VAT)'], ['PEW-62425', '6242Y twin and earth 2.5mm², 100 m drum', '£68.50'], ['PEW-C20', '20 mm PVC conduit, 3 m length', '£2.35'], ['PEW-DSS', 'Double switched socket, white, screwless', '£4.90'], ['PEW-LP36D', '600×600 LED panel, 36 W, DALI', '£31.75']], [120, 340, 140]],
  signA: [SENDER.director, SENDER.directorTitle], signB: [SUPPLIER.contact, 'Trade Sales Director'],
});
