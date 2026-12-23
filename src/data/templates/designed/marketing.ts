/** Marketing templates: newsletter, flyer, press release, brochure, one-pager, case study, media kit, email, product sheet. */
import {
  ACCENT, bold, bullets, callout, dataTable, footerNote, gap, h2, h3, justified, keyDetails, masthead, muted, p, para,
  run, steps, table, titleBlock, twoWays, type BlockNode, type Cell,
} from '../kit';
import { SENDER } from '../sampleProfiles';


/** Big numbers side by side: [figure, label]. */
function stats(accent: string, items: [string, string][]): BlockNode {
  return table([items.map(([figure, label]) => ({
    content: [para([run(figure, { bold: true, color: accent, size: 28 })], 'center'), para([muted(label, 12)], 'center')],
  }))], { borderless: true, widths: items.map(() => Math.floor(600 / items.length)) });
}

/** Two columns of prose blocks side by side. */
function columns(left: BlockNode[], right: BlockNode[]): BlockNode {
  return table([[{ content: left }, { content: right }]], { borderless: true, widths: [300, 300] });
}

// ── Newsletter ─────────────────────────────────────────────────────────────
interface Newsletter { org: string; issue: string; date: string; lead: [string, string[]]; stories: [string, string][]; numbers: [string, string][]; dates: Cell[][]; tip: [string, string]; sign: string; contact: string }
const newsletterLayout = (v: Newsletter): BlockNode[] => [
  ...masthead({ accent: ACCENT.teal, name: v.org, lines: [v.issue], kind: 'Newsletter', meta: [['Issue date', v.date]] }),
  h2(v.lead[0], ACCENT.teal), ...v.lead[1].map(justified),
  stats(ACCENT.teal, v.numbers),
  columns(v.stories.slice(0, 1).flatMap(([t, b]) => [h3(t), p(b)]), v.stories.slice(1, 2).flatMap(([t, b]) => [h3(t), p(b)])),
  ...v.stories.slice(2).flatMap(([t, b]) => [h3(t), p(b)]),
  callout(ACCENT.teal, v.tip[0], v.tip[1]),
  h2('Dates for your diary', ACCENT.teal),
  dataTable([['Date', 'What', 'Where'], ...v.dates], ACCENT.teal, { widths: [120, 300, 180] }),
  gap(), p(v.sign), ...footerNote(v.contact),
];
export const newsletter = twoWays(newsletterLayout, {
  org: '[Your Company Name]', issue: '[Newsletter name] · Issue [number]', date: '[Date]',
  lead: ['[Lead story headline]', ['[Opening paragraph: the most important news, who it affects and why it matters.]', '[Second paragraph: detail, a quote, and what readers should do next.]']],
  numbers: [['[00]', '[Figure label]'], ['[00%]', '[Figure label]'], ['[£00k]', '[Figure label]']],
  stories: [['[Story 2 headline]', '[Three or four sentences.]'], ['[Story 3 headline]', '[Three or four sentences.]'], ['[Story 4 headline]', '[Three or four sentences.]']],
  tip: ['[Tip of the month]', '[One practical tip readers can use straight away.]'],
  dates: [['[Date]', '[Event]', '[Location]']], sign: '[Sign-off from your name or team]', contact: '[Your Company Name] · [Address] · [Email] · To unsubscribe, reply with “unsubscribe”.',
}, {
  org: SENDER.name, issue: 'The Northgate Wire · Issue 14, Winter 2026', date: '14/12/2026',
  lead: ['Canal Wharf goes LED, three weeks early', ['Our biggest lighting project of the year finished on 4 December, three weeks ahead of programme. All 312 fittings across three floors at Harrow & Vale’s Canal Wharf are now DALI-controlled LEDs, and the first month’s metering shows lighting energy down 58%.', '“Not one tenant lost a working day,” says Facilities Manager Priya Desai. “The team worked nights, cleaned up every morning, and the building simply looked better on Monday.”']],
  numbers: [['312', 'fittings replaced'], ['58%', 'less lighting energy'], ['0', 'working days lost']],
  stories: [['Welcome, Chloe and Josh', 'Two new apprentices joined the site team in September. Chloe is studying at Leeds College of Building and Josh at Kirklees College; both are paired with an approved electrician for their first year.'], ['18th Edition: Amendment 3', 'Amendment 3 to BS 7671 brings new rules on bidirectional devices and surge protection. Every Northgate electrician completed the update course by 30 November.'], ['Christmas cover', 'Our out-of-hours line, 0113 496 0199, is staffed 24 hours a day from 24 December to 2 January, with an engineer within 60 minutes of any maintenance-contract building.']],
  tip: ['Tip of the month: test your RCDs', 'Press the “T” button on each RCD in your consumer unit every three months. It should trip at once. If it doesn’t, call us: the RCD is what protects people from electric shock.'],
  dates: [['15/01/2027', 'Free landlord compliance breakfast briefing', 'Northgate, Brookfield Trade Park'], ['26/02/2027', 'Northgate at the Yorkshire Property Show', 'Stand 41, First Direct Arena']],
  sign: 'Thank you for a great 2026, from all 24 of us at Northgate.', contact: `${SENDER.name} · Unit 7, Brookfield Trade Park, Leeds LS12 4QA · hello@northgate-ie.co.uk · To unsubscribe, reply with “unsubscribe”.`,
});

// ── Flyer ──────────────────────────────────────────────────────────────────
interface Flyer { eyebrow: string; headline: string; sub: string; offers: [string, string][]; price: string; priceNote: string; proof: string; cta: string; contact: string[]; small: string }
const flyerLayout = (v: Flyer): BlockNode[] => [
  para([run(v.eyebrow.toUpperCase(), { bold: true, color: ACCENT.burgundy, size: 13, spacing: 3 })], 'center'),
  para([run(v.headline, { bold: true, color: ACCENT.burgundy, size: 44 })], 'center'),
  para([run(v.sub, { color: '#333F48', size: 18 })], 'center'),
  gap(),
  table([v.offers.map(([t, b]) => ({ content: [para([run(t, { bold: true, color: ACCENT.burgundy, size: 16 })], 'center'), para([muted(b, 13)], 'center')], background: '#F7EDEF' }))], { borderless: true, widths: v.offers.map(() => Math.floor(600 / v.offers.length)) }),
  gap(),
  para([run(v.price, { bold: true, color: ACCENT.burgundy, size: 36 })], 'center'),
  para([muted(v.priceNote, 13)], 'center'),
  para([run(`“${v.proof}”`, { italic: true, size: 15 })], 'center'),
  gap(),
  callout(ACCENT.burgundy, v.cta, ...v.contact),
  para([muted(v.small, 11)], 'center'),
];
export const flyer = twoWays(flyerLayout, {
  eyebrow: '[Your Company Name]', headline: '[Big promise in five words]', sub: '[One line: who it is for and the main benefit]',
  offers: [['[Benefit 1]', '[Short detail]'], ['[Benefit 2]', '[Short detail]'], ['[Benefit 3]', '[Short detail]']],
  price: '[From £00]', priceNote: '[What the price includes]', proof: '[A short customer quote] – [Customer name]',
  cta: '[Call to action, e.g. Book your free survey]', contact: ['[Phone] · [Email]', '[Website]'], small: '[Offer terms, closing date and any conditions.]',
}, {
  eyebrow: 'Northgate Interiors & Electrical', headline: 'Is your landlord certificate due?', sub: 'Electrical Installation Condition Reports for rented homes in Leeds, Bradford and Wakefield',
  offers: [['Next-week slots', 'Tested within 7 days of booking'], ['Report in 24 hours', 'Digital EICR, ready for your tenant'], ['Fixed prices', 'Remedial work quoted before we start']],
  price: 'From £165 + VAT', priceNote: 'One- or two-bed flat with up to 8 circuits. Larger homes priced on request.', proof: 'Booked on Monday, tested on Thursday, report in my inbox on Friday. – R. Khan, landlord, Headingley',
  cta: 'Book your EICR today', contact: ['0113 496 0127 · bookings@northgate-ie.co.uk', 'northgate-ie.co.uk/eicr'], small: 'NICEIC Approved Contractor. Prices valid for bookings made by 31/03/2027. Remedial work is charged separately and only with your approval.',
});

// ── Press release ──────────────────────────────────────────────────────────
interface Press { company: string; embargo: string; headline: string; sub: string; dateline: string; body: string[]; quote: [string, string]; facts: string[]; about: string; media: [string, string][] }
const pressLayout = (v: Press): BlockNode[] => [
  ...masthead({ accent: ACCENT.navy, name: v.company, lines: [], kind: 'Press release', meta: [['Release', v.embargo]] }),
  para([run(v.headline, { bold: true, color: ACCENT.navy, size: 26 })]),
  para([run(v.sub, { italic: true, color: '#5F6B76', size: 16 })]),
  gap(),
  justified([bold(`${v.dateline} – `), run(v.body[0])]),
  ...v.body.slice(1).map(justified),
  callout(ACCENT.navy, 'Quote', `“${v.quote[0]}”`, [muted(`– ${v.quote[1]}`, 13)]),
  h3('Key facts'), bullets(...v.facts),
  para([run('ENDS', { bold: true, spacing: 2 })], 'center'),
  h3('Notes to editors'), justified(v.about),
  keyDetails(v.media, ACCENT.navy),
];
export const pressRelease = twoWays(pressLayout, {
  company: '[Your Company Name]', embargo: 'For immediate release', headline: '[Headline: who did what, in under 12 words]', sub: '[Sub-headline: the most important detail or number]',
  dateline: '[TOWN], [Date]', body: ['[Opening paragraph: who, what, when, where and why, in two sentences.]', '[Second paragraph: the detail and why it matters to the reader.]', '[Third paragraph: background, next steps, and availability or dates.]'],
  quote: ['[A quote that adds opinion or feeling, not facts already given.]', '[Name], [Job Title], [Your Company Name]'], facts: ['[Fact or figure]', '[Fact or figure]', '[Fact or figure]'],
  about: 'About [Your Company Name]: [two or three sentences: what you do, where, since when, and one proof point].', media: [['Media contact', '[Name]'], ['Phone', '[Phone]'], ['Email', '[Email]'], ['Images', '[Link to high-resolution images]']],
}, {
  company: SENDER.name, embargo: 'Embargoed until 00:01, Tuesday 15 December 2026', headline: 'Leeds contractor cuts office lighting energy by 58% at Canal Wharf', sub: 'Northgate’s out-of-hours upgrade replaced 312 fittings without a single lost working day',
  dateline: 'LEEDS, 15 December 2026', body: ['Northgate Interiors & Electrical has completed a full LED lighting upgrade at Canal Wharf, a three-storey office building owned by Harrow & Vale Property Group, cutting measured lighting energy by 58% in the first month.', 'The project replaced 312 fluorescent fittings with DALI-controlled LED panels and installed 46 self-testing emergency lights. All work was done between 18:00 and 06:00 and at weekends, so the building’s seven tenants kept working normally throughout.', 'Harrow & Vale expects the upgrade to save about 35,000 kWh and £9,800 a year at current prices, with a payback of under four years. Northgate is now surveying two more buildings in the group’s portfolio.'],
  quote: ['Our tenants told us the lighting was the first thing they noticed on Monday morning. Lower bills and certificates that look after themselves are a bonus.', 'Priya Desai, Facilities Manager, Harrow & Vale Property Group'],
  facts: ['312 LED panels and 46 self-testing emergency fittings installed in four weeks', 'Lighting energy down from about 61,000 to 25,600 kWh a year', 'Completed 4 December 2026, three weeks ahead of programme'],
  about: 'About Northgate Interiors & Electrical: Northgate is a Leeds electrical and interiors contractor founded in 2011. Its 24 staff serve commercial landlords, schools and retailers across West Yorkshire. Northgate is an NICEIC Approved Contractor.',
  media: [['Media contact', 'Helen Ashworth'], ['Phone', '0113 496 0127'], ['Email', 'press@northgate-ie.co.uk'], ['Images', 'northgate-ie.co.uk/press']],
});

// ── Brochure ───────────────────────────────────────────────────────────────
interface Brochure { company: string; tagline: string; intro: string; services: [string, string, string[]][]; process: string[]; numbers: [string, string][]; quote: [string, string]; accreditations: string; contact: string[] }
const brochureLayout = (v: Brochure): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.forest, eyebrow: v.company, title: v.tagline }),
  justified(v.intro),
  stats(ACCENT.forest, v.numbers),
  h2('What we do', ACCENT.forest),
  columns(v.services.filter((_, i) => i % 2 === 0).flatMap(([t, b, items]) => [h3(t), p(b), bullets(...items)]), v.services.filter((_, i) => i % 2 === 1).flatMap(([t, b, items]) => [h3(t), p(b), bullets(...items)])),
  h2('How we work', ACCENT.forest), steps(...v.process),
  callout(ACCENT.forest, 'What clients say', `“${v.quote[0]}”`, [muted(`– ${v.quote[1]}`, 13)]),
  h2('Accredited and insured', ACCENT.forest), justified(v.accreditations),
  h2('Get in touch', ACCENT.forest), ...v.contact.map((line, i) => p(i ? line : [bold(line)])),
];
export const brochure = twoWays(brochureLayout, {
  company: '[Your Company Name]', tagline: '[Your promise to customers]', intro: '[Two or three sentences: who you help, what you do for them, and what makes you different.]',
  numbers: [['[00]', '[Years in business]'], ['[000]', '[Projects completed]'], ['[00%]', '[Repeat clients]']],
  services: [['[Service 1]', '[One sentence.]', ['[Detail]', '[Detail]']], ['[Service 2]', '[One sentence.]', ['[Detail]', '[Detail]']], ['[Service 3]', '[One sentence.]', ['[Detail]', '[Detail]']], ['[Service 4]', '[One sentence.]', ['[Detail]', '[Detail]']]],
  process: ['[Step 1: first contact or survey]', '[Step 2: proposal and price]', '[Step 3: delivery]', '[Step 4: handover and aftercare]'],
  quote: ['[Client testimonial]', '[Client Name], [Client Company]'], accreditations: '[Accreditations, memberships, insurance cover and guarantees.]', contact: ['[Your Company Name]', '[Phone] · [Email]', '[Website]'],
}, {
  company: SENDER.name, tagline: 'Electrics and interiors, done properly', intro: 'Since 2011 we have wired, lit and fitted out offices, schools and shops across West Yorkshire. One team handles everything from the first survey to the final certificate, so you deal with one company and one named project manager.',
  numbers: [['15', 'years in business'], ['1,900+', 'projects completed'], ['72%', 'of work from repeat clients']],
  services: [['Commercial fit-out', 'Complete electrical and interior fit-outs for offices and retail.', ['Containment, power, data and lighting', 'Partitions, ceilings and decoration']], ['Lighting upgrades', 'LED and controls that pay for themselves.', ['Energy modelling before you commit', 'DALI and occupancy control']], ['Compliance testing', 'Certificates that never lapse.', ['EICRs and PAT testing', 'Emergency lighting and fire alarm testing']], ['Planned maintenance', 'Monthly contracts with a 4-hour response.', ['One fixed monthly price per building', '24/7 out-of-hours line']]],
  process: ['Free survey within five working days', 'Fixed-price proposal with drawings and a programme', 'Delivery by our own employed team, out of hours if you need it', 'Testing, certificates and a digital handover pack, with 12 months’ aftercare'],
  quote: ['Northgate are the only contractor we don’t have to chase. Certificates arrive before we ask for them.', 'Priya Desai, Facilities Manager, Harrow & Vale Property Group'],
  accreditations: 'NICEIC Approved Contractor · SafeContractor · CHAS · Constructionline Gold. £5m public liability and £2m professional indemnity insurance. All work guaranteed for 12 months.', contact: [SENDER.name, '0113 496 0127 · hello@northgate-ie.co.uk', 'northgate-ie.co.uk · Unit 7, Brookfield Trade Park, Leeds LS12 4QA'],
});

// ── One-pager ──────────────────────────────────────────────────────────────
interface OnePager { company: string; title: string; problem: string; solution: string; benefits: [string, string][]; numbers: [string, string][]; pricing: Cell[][]; cta: string; contact: string }
const onePagerLayout = (v: OnePager): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.plum, eyebrow: v.company, title: v.title }),
  columns([h3('The problem'), justified(v.problem)], [h3('Our answer'), justified(v.solution)]),
  stats(ACCENT.plum, v.numbers),
  h2('Why it works', ACCENT.plum),
  dataTable([['Benefit', 'What it means for you'], ...v.benefits], ACCENT.plum, { widths: [180, 420] }),
  h2('Pricing', ACCENT.plum),
  dataTable([['Plan', 'Includes', 'Price'], ...v.pricing], ACCENT.plum, { widths: [140, 330, 130], align: ['left', 'left', 'right'] }),
  callout(ACCENT.plum, v.cta, v.contact),
];
export const onePager = twoWays(onePagerLayout, {
  company: '[Your Company Name]', title: '[Product or service name]', problem: '[The problem your customer has, in two sentences.]', solution: '[How you solve it, in two sentences.]',
  numbers: [['[00%]', '[Result]'], ['[00]', '[Result]'], ['[£00]', '[Result]']], benefits: [['[Benefit]', '[Explanation]'], ['[Benefit]', '[Explanation]'], ['[Benefit]', '[Explanation]']],
  pricing: [['[Plan 1]', '[What is included]', '[£00 / month]'], ['[Plan 2]', '[What is included]', '[£00 / month]']], cta: '[Call to action]', contact: '[Name] · [Phone] · [Email]',
}, {
  company: SENDER.name, title: 'Planned maintenance for commercial buildings', problem: 'Certificates lapse, small faults become emergencies, and every repair is a new quote from a new contractor. Facilities managers spend hours chasing.', solution: 'One fixed monthly price per building covers all statutory testing, planned visits and a 4-hour emergency response, with every certificate in one online folder.',
  numbers: [['4 hrs', 'emergency response, 24/7'], ['100%', 'certificates in date'], ['£950', 'per building per month, from']],
  benefits: [['Nothing to chase', 'We schedule every test and send the certificate before it is due.'], ['Predictable cost', 'Fixed monthly fee; repairs under £250 included.'], ['One point of contact', 'A named engineer who knows your buildings.'], ['Audit-ready', 'Online folder with every report, ready for insurers and fire risk assessors.']],
  pricing: [['Essential', 'Statutory testing, quarterly visits, 4-hour response', '£950 / month'], ['Complete', 'Essential, plus monthly visits and repairs under £250', '£1,450 / month']], cta: 'Book a free building review', contact: 'Daniel Mercer · 0113 496 0127 · daniel.mercer@northgate-ie.co.uk',
});

// ── Case study ─────────────────────────────────────────────────────────────
interface Case { company: string; client: string; title: string; facts: [string, string][]; challenge: string; solution: string[]; results: [string, string][]; quote: [string, string]; next: string }
const caseLayout = (v: Case): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.teal, eyebrow: `Case study · ${v.client}`, title: v.title, meta: v.facts }),
  h2('The challenge', ACCENT.teal), justified(v.challenge),
  h2('What we did', ACCENT.teal), steps(...v.solution),
  h2('The results', ACCENT.teal), stats(ACCENT.teal, v.results),
  callout(ACCENT.teal, 'In their words', `“${v.quote[0]}”`, [muted(`– ${v.quote[1]}`, 13)]),
  h2('What happens next', ACCENT.teal), justified(v.next),
  ...footerNote(`${v.company} · Case study published with the client’s permission.`),
];
export const caseStudy = twoWays(caseLayout, {
  company: '[Your Company Name]', client: '[Client Company]', title: '[Headline result, e.g. how the client achieved X]', facts: [['Client', '[Client Company]'], ['Sector', '[Sector]'], ['Location', '[Location]'], ['Completed', '[Date]']],
  challenge: '[What the client faced, what it was costing them, and why they needed to act.]', solution: ['[What you did first]', '[What you did next]', '[How you handed over]'],
  results: [['[00%]', '[Result]'], ['[00]', '[Result]'], ['[£00k]', '[Result]']], quote: ['[Client quote]', '[Client Name], [Job Title]'], next: '[What the client is doing next, and with your help.]',
}, {
  company: SENDER.name, client: 'Harrow & Vale Property Group', title: 'Cutting lighting energy by 58% without disturbing a single tenant', facts: [['Client', 'Harrow & Vale Property Group'], ['Building', 'Canal Wharf, Leeds: three floors, seven tenants'], ['Scope', '312 LED panels, 46 emergency fittings, DALI controls'], ['Completed', '04/12/2026, three weeks early']],
  challenge: 'Canal Wharf’s 2009 fluorescent lighting was using about 61,000 kWh a year, two in five emergency fittings had failed their annual test, and tenants on floor 3 were complaining about flicker. With seven businesses in the building, Harrow & Vale could not afford any daytime disruption.',
  solution: ['Surveyed all three floors, took lux readings and modelled energy use before any money was committed', 'Designed a DALI system with scenes for each tenant and occupancy sensors in meeting rooms', 'Installed floor by floor between 18:00 and 06:00, cleaning down every morning', 'Commissioned, certified and trained the facilities team, with 12 months’ aftercare'],
  results: [['58%', 'less lighting energy'], ['£9,800', 'saved a year'], ['0', 'working days lost']], quote: ['Our tenants told us the lighting was the first thing they noticed on Monday morning. We have already asked Northgate to survey two more buildings.', 'Priya Desai, Facilities Manager'],
  next: 'Harrow & Vale has moved Canal Wharf and Quay Street onto a Northgate planned-maintenance contract, and surveys of two further buildings start in January 2027.',
});

// ── Media kit ──────────────────────────────────────────────────────────────
interface Media { company: string; about: string; facts: [string, string][]; people: Cell[][]; boiler: string; assets: Cell[][]; coverage: string[]; contact: [string, string][] }
const mediaLayout = (v: Media): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.navy, eyebrow: 'Media kit', title: v.company }),
  h2('About us', ACCENT.navy), justified(v.about),
  h2('Fast facts', ACCENT.navy), keyDetails(v.facts, ACCENT.navy),
  h2('Spokespeople', ACCENT.navy), dataTable([['Name', 'Role', 'Can talk about'], ...v.people], ACCENT.navy, { widths: [150, 150, 300] }),
  h2('Boilerplate (copy as written)', ACCENT.navy), callout(ACCENT.navy, 'About ' + v.company, v.boiler),
  h2('Brand assets', ACCENT.navy), dataTable([['Asset', 'Format', 'Where'], ...v.assets], ACCENT.navy, { widths: [220, 140, 240] }),
  h2('Recent coverage', ACCENT.navy), bullets(...v.coverage),
  h2('Press contact', ACCENT.navy), keyDetails(v.contact, ACCENT.navy),
];
export const mediaKit = twoWays(mediaLayout, {
  company: '[Your Company Name]', about: '[What your company does, for whom, and its story in one paragraph.]', facts: [['Founded', '[Year]'], ['Headquarters', '[Town]'], ['Employees', '[Number]'], ['Customers', '[Number or type]']],
  people: [['[Name]', '[Job Title]', '[Topics]']], boiler: '[Two or three sentences journalists can paste as written.]', assets: [['Logo (full colour)', 'SVG, PNG', '[Link]'], ['Founder photo', 'JPG, 300 dpi', '[Link]']],
  coverage: ['[Publication], [Date]: “[Headline]”'], contact: [['Name', '[Name]'], ['Phone', '[Phone]'], ['Email', '[Email]']],
}, {
  company: SENDER.name, about: 'Daniel Mercer started Northgate in 2011 with one van and a contract to rewire a Headingley shared house. Fifteen years later, 24 people wire, light and fit out offices, schools and shops across West Yorkshire, and nearly three-quarters of the work comes from clients who have used us before.',
  facts: [['Founded', '2011, Leeds'], ['Headquarters', 'Brookfield Trade Park, Leeds LS12'], ['Employees', '24, including 4 apprentices'], ['Turnover (2026)', '£1.24 million'], ['Accreditations', 'NICEIC, SafeContractor, CHAS, Constructionline Gold']],
  people: [[SENDER.director, SENDER.directorTitle, 'Small-business growth, apprenticeships, energy efficiency in commercial buildings'], ['Sam Reid', 'Project Manager', 'Out-of-hours delivery, LED and DALI lighting, site safety']],
  boiler: 'Northgate Interiors & Electrical is a Leeds electrical and interiors contractor founded in 2011. Its 24 staff serve commercial landlords, schools and retailers across West Yorkshire. Northgate is an NICEIC Approved Contractor.',
  assets: [['Logo (full colour and white)', 'SVG, PNG', 'northgate-ie.co.uk/press'], ['Team and project photos', 'JPG, 300 dpi', 'northgate-ie.co.uk/press'], ['Canal Wharf before and after', 'JPG, 300 dpi', 'On request']],
  coverage: ['Yorkshire Business Insider, November 2026: “The contractors keeping Leeds offices lit at night”', 'Electrical Contracting News, September 2026: “Apprenticeships: why small firms should take the plunge”'],
  contact: [['Name', 'Helen Ashworth'], ['Phone', '0113 496 0127'], ['Email', 'press@northgate-ie.co.uk']],
});

// ── Email campaign ─────────────────────────────────────────────────────────
interface Email { subject: string; preview: string; greeting: string; headline: string; body: string[]; points: string[]; cta: string; ps: string; signer: [string, string]; footer: string }
const emailLayout = (v: Email): BlockNode[] => [
  keyDetails([['Subject line', v.subject], ['Preview text', v.preview]], ACCENT.burgundy),
  gap(),
  para([run(v.headline, { bold: true, color: ACCENT.burgundy, size: 26 })]),
  p(v.greeting), ...v.body.map(justified), bullets(...v.points),
  callout(ACCENT.burgundy, v.cta, 'Reply to this email or use the button link.'),
  p('Best wishes,'), p([bold(v.signer[0])]), p([muted(v.signer[1])]),
  p([run('P.S. ', { bold: true }), run(v.ps)]),
  ...footerNote(v.footer),
];
export const emailCampaign = twoWays(emailLayout, {
  subject: '[Subject: under 50 characters]', preview: '[Preview text: the line inboxes show after the subject]', headline: '[Headline]', greeting: 'Hi [First name],',
  body: ['[Why you are writing, and why it matters to them now.]', '[The offer or news, in two sentences.]'], points: ['[Benefit]', '[Benefit]', '[Benefit]'], cta: '[Button text, e.g. Book my slot]',
  ps: '[A reminder of the deadline or a bonus.]', signer: ['[Your Name]', '[Job Title], [Your Company Name]'], footer: '[Your Company Name] · [Address] · You are receiving this because [reason]. Unsubscribe: [link]',
}, {
  subject: 'Your EICR is due in February', preview: 'Book now for a January slot and a report within 24 hours', headline: 'Beat the February rush', greeting: 'Hi Rashid,',
  body: ['Our records show the Electrical Installation Condition Report for 12 Ash Grove, LS6 runs out on 18 February 2027. Landlords must renew it before then, and give the new report to tenants within 28 days.', 'January is our quietest month, so if you book by 23 December we can test any weekday in January and send your report within 24 hours.'],
  points: ['Fixed price: £165 + VAT for up to 8 circuits', 'We arrange access with your tenant directly', 'Any remedial work is quoted first and only done with your approval'], cta: 'Book my January slot',
  ps: 'Book two or more properties together and we’ll take 10% off the total.', signer: ['Helen Ashworth', 'Bookings, Northgate Interiors & Electrical'], footer: `${SENDER.name} · Unit 7, Brookfield Trade Park, Leeds LS12 4QA · You are receiving this because we tested one of your properties. Unsubscribe: northgate-ie.co.uk/unsubscribe`,
});

// ── Product sheet ──────────────────────────────────────────────────────────
interface Product { company: string; name: string; code: string; summary: string; features: string[]; specs: [string, string][]; options: Cell[][]; box: string[]; warranty: string; contact: string }
const productLayout = (v: Product): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.graphite, eyebrow: `${v.company} · Product sheet`, title: v.name, subtitle: v.code }),
  justified(v.summary),
  columns([h3('Key features'), bullets(...v.features)], [h3('In the box'), bullets(...v.box)]),
  h2('Specifications', ACCENT.graphite), keyDetails(v.specs, ACCENT.graphite, [220, 380]),
  h2('Options and prices', ACCENT.graphite), dataTable([['Code', 'Option', 'Price (ex VAT)'], ...v.options], ACCENT.graphite, { widths: [140, 320, 140], align: ['left', 'left', 'right'] }),
  callout(ACCENT.graphite, 'Warranty', v.warranty),
  ...footerNote(v.contact),
];
export const productSheet = twoWays(productLayout, {
  company: '[Your Company Name]', name: '[Product name]', code: 'Product code [000-000]', summary: '[What the product is, who it is for and its main benefit, in two sentences.]',
  features: ['[Feature]', '[Feature]', '[Feature]'], box: ['[Item]', '[Item]'], specs: [['Dimensions', '[W × H × D mm]'], ['Weight', '[kg]'], ['Power', '[W]'], ['Certification', '[CE / UKCA]']],
  options: [['[Code]', '[Option]', '£0.00']], warranty: '[Warranty length and what it covers.]', contact: '[Your Company Name] · [Phone] · [Email] · [Website]',
}, {
  company: SENDER.name, name: 'Northgate EV Home Charger 7', code: 'Product code NG-EV7-T2 · supplied and installed', summary: 'A 7.4 kW smart charger for homes with off-street parking, installed by our own electricians in one visit. It charges most cars from 20% to 80% overnight and can run on the cheapest off-peak tariff automatically.',
  features: ['7.4 kW single-phase, Type 2 tethered cable (5 m)', 'App scheduling for off-peak tariffs', 'Built-in PEN fault protection: no earth rod needed', 'Meets the Electric Vehicles (Smart Charge Points) Regulations 2021'], box: ['Charger and 5 m tethered cable', 'Wall bracket and cable holster', 'Installation certificate and DNO notification'],
  specs: [['Output', '7.4 kW (32 A), single phase'], ['Dimensions', '330 × 230 × 110 mm'], ['Weight', '4.2 kg including cable'], ['Protection', 'IP65 / IK10, Type A RCD with 6 mA DC detection'], ['Connectivity', 'Wi-Fi and 4G'], ['Certification', 'UKCA, BS EN IEC 61851-1']],
  options: [['NG-EV7-T2', 'Standard installation (up to 10 m cable run)', '£849.00'], ['NG-EV7-EXT', 'Each extra metre of cable run', '£18.00'], ['NG-EV7-LM', 'Load management for homes with a 60 A supply', '£95.00']],
  warranty: 'Three years on the charger, parts and labour, and 12 months on our installation workmanship.', contact: `${SENDER.name} · 0113 496 0127 · ev@northgate-ie.co.uk · northgate-ie.co.uk/ev`,
});
