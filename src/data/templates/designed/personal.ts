/** Personal, academic, creative and productivity templates. */
import {
  ACCENT, bold, bullets, callout, dataTable, gap, h2, h3, justified, keyDetails, lines, muted, p, para, rule, run,
  signatures, steps, table, titleBlock, twoWays, type BlockNode, type Cell,
} from '../kit';
import { DATES, PERSON } from '../sampleProfiles';

const SERIF = '"Times New Roman", Tinos, serif';
const MONO = '"Courier New", Cousine, monospace';
const serif = (content: string, o: { bold?: boolean; italic?: boolean; size?: number } = {}) => run(content, { font: SERIF, size: o.size ?? 16, bold: o.bold, italic: o.italic });
const serifPara = (content: string, align = 'justify') => para([serif(content)], align);
const mono = (content: string, bold = false) => run(content, { font: MONO, size: 15, bold });
const monoPara = (content: string, align = '') => para([mono(content)], align);

/** Checkbox lines for to-do and planner lists. */
const ticks = (...items: string[]) => items.map((item) => p([run('☐  ', { color: ACCENT.teal }), run(item)]));

// ── Résumé ─────────────────────────────────────────────────────────────────
interface Resume { name: string; headline: string; contact: string[]; profile: string; skills: string[]; jobs: [string, string, string, string[]][]; education: Cell[][]; extras: string[] }
const resumeLayout = (v: Resume): BlockNode[] => [
  para([run(v.name, { bold: true, color: ACCENT.navy, size: 32 })]),
  para([run(v.headline, { color: '#333F48', size: 17 })]),
  lines(v.contact.map((line) => [muted(line, 13)])),
  rule(),
  h2('Profile', ACCENT.navy), justified(v.profile),
  h2('Key skills', ACCENT.navy),
  table([v.skills.slice(0, Math.ceil(v.skills.length / 2)), v.skills.slice(Math.ceil(v.skills.length / 2))].map((col) => ({ content: [bullets(...col)] })).reduce<Cell[][]>((rows, cell) => { rows[0].push(cell); return rows; }, [[]]), { borderless: true, widths: [300, 300] }),
  h2('Experience', ACCENT.navy),
  ...v.jobs.flatMap(([role, org, dates, points]) => [
    table([[{ content: [para([bold(role), run(`, ${org}`)])] }, { content: [para([muted(dates, 13)], 'right')] }]], { borderless: true, widths: [430, 170] }),
    bullets(...points),
  ]),
  h2('Education and qualifications', ACCENT.navy),
  dataTable([['Qualification', 'Where', 'Year'], ...v.education], ACCENT.navy, { widths: [280, 220, 100] }),
  h2('Also', ACCENT.navy), bullets(...v.extras),
];
export const resume = twoWays(resumeLayout, {
  name: '[Your Name]', headline: '[Job title you are applying for]', contact: ['[Town] · [Phone] · [Email]', '[LinkedIn or portfolio]'],
  profile: '[Three sentences: who you are professionally, your strongest achievement with a number, and the job you want next.]',
  skills: ['[Skill]', '[Skill]', '[Skill]', '[Skill]', '[Skill]', '[Skill]'],
  jobs: [['[Job Title]', '[Employer]', '[Month Year] – Present', ['[Achievement with a number]', '[Achievement with a number]', '[Responsibility]']], ['[Job Title]', '[Employer]', '[Month Year] – [Month Year]', ['[Achievement]', '[Achievement]']]],
  education: [['[Degree or qualification]', '[Institution]', '[Year]']], extras: ['[Languages, licences, volunteering]'],
}, {
  name: PERSON.name, headline: 'Senior Marketing Manager · B2B and construction', contact: [`${PERSON.town} · ${PERSON.phone} · ${PERSON.email}`, PERSON.linkedin],
  profile: 'Marketing manager with nine years in B2B services, the last four leading a team of three at a £40m building-services group. I rebuilt its lead-generation programme, growing qualified enquiries by 64% in two years while cutting cost per lead by a third. I am looking for a head-of-marketing role in a growing construction or property business.',
  skills: ['Demand generation and CRM (HubSpot)', 'Content and case-study programmes', 'Bid and tender support', 'Events and trade shows', 'Budget management to £350k', 'Team leadership and coaching'],
  jobs: [['Senior Marketing Manager', 'Calder Building Services Group, Leeds', 'Mar 2022 – Present', ['Grew qualified enquiries from 410 to 672 a year (+64%) and cut cost per lead from £182 to £121', 'Launched a case-study programme: 18 published, used in 70% of winning tenders', 'Lead a team of three and a £350k annual budget']], ['Marketing Executive, then Manager', 'Kirk & Lowe Facilities, Bradford', 'Jun 2017 – Feb 2022', ['Ran 12 trade shows a year; booked 240+ meetings at the 2021 Yorkshire Property Show', 'Moved the company from spreadsheets to HubSpot in four months']]],
  education: [['CIM Diploma in Professional Marketing', 'Chartered Institute of Marketing', '2020'], ['BA (Hons) Marketing, 2:1', 'Leeds Beckett University', '2017']], extras: ['Full UK driving licence', 'Conversational French', 'Volunteer mentor, Leeds Business Women network (since 2023)'],
});

// ── Cover letter ───────────────────────────────────────────────────────────
interface Letter { name: string; contact: string[]; date: string; to: string[]; salutation: string; role: string; body: string[]; close: string }
const coverLayout = (v: Letter): BlockNode[] => [
  para([run(v.name, { bold: true, color: ACCENT.navy, size: 26 })]),
  lines(v.contact.map((line) => [muted(line, 13)])),
  rule(),
  p(v.date), gap(),
  lines(v.to.map((line, i) => (i ? [run(line)] : [bold(line)]))),
  gap(), p(v.salutation), p([bold(v.role)]),
  ...v.body.map(justified),
  gap(), p(v.close), gap(), p([bold(v.name)]),
];
export const coverLetter = twoWays(coverLayout, {
  name: '[Your Name]', contact: ['[Town] · [Phone] · [Email]'], date: '[Date]', to: ['[Hiring manager’s name]', '[Company Name]', '[Address]'], salutation: 'Dear [Hiring manager’s name],', role: 'Application for [Job title], reference [reference]',
  body: ['[Opening: the role, where you saw it, and the one reason you are a strong fit.]', '[Evidence: one or two achievements with numbers that match what the job advert asks for.]', '[Why this company: something specific you admire about their work or plans.]', '[Close: when you are available to talk, and thanks.]'], close: 'Yours sincerely,',
}, {
  name: PERSON.name, contact: [`${PERSON.town} · ${PERSON.phone} · ${PERSON.email}`], date: DATES.longIssue, to: ['Mr Tom Whitaker', 'Head of People, Brightstone Homes', '1 Wellington Place, Leeds LS1 4AP'], salutation: 'Dear Mr Whitaker,', role: 'Application for Head of Marketing, reference BH-2026-118',
  body: ['I am applying for the Head of Marketing role advertised on your careers page. For four years I have led marketing at Calder Building Services Group, and I would like to bring the same results to a housebuilder at Brightstone’s stage of growth.', 'Your advert asks for someone who can turn a strong reputation into a steady flow of enquiries. At Calder I grew qualified enquiries by 64% in two years and cut the cost of each one by a third, mainly by building a case-study programme that our bid team now uses in 70% of winning tenders.', 'I have followed Brightstone since your Kirkstall Forge scheme won the 2025 Yorkshire Residential award. Your plan to open three new sites a year needs marketing that sells homes before the show home opens, and that is the kind of programme I enjoy building.', 'I am available to talk at any time, with four weeks’ notice in my current role. Thank you for considering my application.'], close: 'Yours sincerely,',
});

// ── Personal statement ─────────────────────────────────────────────────────
interface Statement { name: string; course: string; paras: [string, string][]; count: string }
const statementLayout = (v: Statement): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.plum, eyebrow: 'Personal statement', title: v.course, meta: [['Applicant', v.name], ['Length', v.count]] }),
  ...v.paras.flatMap(([note, body]) => [para([muted(note.toUpperCase(), 11)]), justified(body)]),
];
export const personalStatement = twoWays(statementLayout, {
  name: '[Your Name]', course: '[Course name]', count: '[Characters used] of 4,000 characters',
  paras: [['Why this subject', '[The moment or question that made you want to study this, and what you have done about it since.]'], ['What you have learned', '[Reading, projects or work experience, and what each taught you. Show, don’t list.]'], ['Skills you bring', '[Evidence of the skills the course needs: analysis, persistence, teamwork, with examples.]'], ['Looking ahead', '[What you hope to do with the degree, and why this course is the right next step.]']],
}, {
  name: 'Kemi Adeyemi', course: 'BEng Civil Engineering', count: '2,410 of 4,000 characters',
  paras: [['Why this subject', 'When the Kirkstall flood defences were built near my home, I walked past the site every day for two years. I wanted to know why the engineers chose movable weirs instead of a higher wall, and when I wrote to the Environment Agency they sent me the design summary. Reading it, I realised civil engineering is about judging risk for whole communities, and that is what I want to do.'], ['What you have learned', 'In my A-level Physics coursework I tested how beam depth affects deflection, building twelve timber beams and comparing results with the formula. Three beams failed early, and working out why (knots in the grain) taught me more than the beams that behaved. A week with a structural engineer at a Leeds consultancy showed me how the same thinking scales up to a six-storey office.'], ['Skills you bring', 'As captain of my school’s Engineering Education Scheme team, I led five students designing a footbridge for a local client. We missed our first deadline, so I set up weekly check-ins and a shared task list, and we finished on time and won the regional award.'], ['Looking ahead', 'I would like to specialise in water and flood engineering and become a chartered engineer. Your course’s year in industry and its hydraulics laboratory are why it is my first choice.']],
});

// ── Journal ────────────────────────────────────────────────────────────────
interface Journal { date: string; mood: string; grateful: string[]; entry: string[]; wins: string[]; tomorrow: string[] }
const journalLayout = (v: Journal): BlockNode[] => [
  para([run(v.date, { bold: true, color: ACCENT.plum, size: 26, font: 'Georgia, serif' })]),
  keyDetails([['Mood', v.mood]], ACCENT.plum),
  h3('Three things I am grateful for'), steps(...v.grateful),
  h3('Today'), ...v.entry.map((e) => para([run(e, { font: 'Georgia, serif', size: 16 })], 'justify')),
  table([[{ content: [h3('Small wins'), bullets(...v.wins)] }, { content: [h3('Tomorrow I will'), bullets(...v.tomorrow)] }]], { borderless: true, widths: [300, 300] }),
];
export const journal = twoWays(journalLayout, {
  date: '[Day, Date]', mood: '[One word, or a score out of 10]', grateful: ['[Something]', '[Someone]', '[A moment]'],
  entry: ['[What happened today, how it felt, and what you noticed. Write freely; no one else needs to read it.]'], wins: ['[A small win]'], tomorrow: ['[One thing that matters most]'],
}, {
  date: 'Sunday, 13 December 2026', mood: 'Calm, 7/10', grateful: ['The frost on the allotment this morning', 'Mum’s phone call, an hour and a half of laughing', 'Finishing the quarterly report on Friday instead of taking it home'],
  entry: ['Slow start. Walked to Roundhay Park before breakfast and did the full lake loop for the first time since my knee went in September. No pain, which felt like a small miracle.', 'Afternoon: wrote Christmas cards and finally replied to Ruth. I had been putting it off because I didn’t know what to say about her dad, and in the end I just said I was thinking of her. That was enough.'],
  wins: ['Lake loop, 4.1 km, no knee pain', 'Inbox under 20 before Monday'], tomorrow: ['Book the January physio check', 'Leave work by 17:30 for choir'],
});

// ── Planner ────────────────────────────────────────────────────────────────
interface Planner { week: string; focus: string; days: [string, string[]][]; priorities: string[]; habits: string[]; notes: string }
const plannerLayout = (v: Planner): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.teal, eyebrow: 'Weekly planner', title: v.week, subtitle: `Focus: ${v.focus}` }),
  table([[{ content: [h3('Top priorities'), ...ticks(...v.priorities)] }, { content: [h3('Habits'), ...ticks(...v.habits)] }]], { borderless: true, widths: [300, 300] }),
  dataTable([['Day', 'Plans'], ...v.days.map(([d, items]) => [{ content: [para([bold(d)])] }, { content: items.length ? ticks(...items) : [p('')] }] as Cell[])], ACCENT.teal, { widths: [130, 470] }),
  callout(ACCENT.teal, 'Notes', v.notes),
];
export const planner = twoWays(plannerLayout, {
  week: 'Week of [Date]', focus: '[The one thing that would make this week a success]',
  days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d) => [d, ['[Plan]']] as [string, string[]]),
  priorities: ['[Priority 1]', '[Priority 2]', '[Priority 3]'], habits: ['[Habit, e.g. 30-minute walk]', '[Habit]'], notes: '[Anything else to remember this week.]',
}, {
  week: 'Week of 14 December 2026', focus: 'Close the year cleanly at work, then switch off',
  days: [['Monday', ['09:30 Team plan for Q1', 'Send Brightstone application']], ['Tuesday', ['Canal Wharf press release goes live', '19:00 Choir']], ['Wednesday', ['Budget review with Helen', 'Order Mum’s present']], ['Thursday', ['Office Christmas lunch, 12:30', 'Physio 17:15']], ['Friday', ['Out-of-office on by 15:00', 'Train to York 17:42']], ['Saturday', ['York Christmas market with Ruth']], ['Sunday', ['Rest. Plan January goals']]],
  priorities: ['Finish 2027 marketing plan draft', 'Submit job application', 'Wrap and post presents by Wednesday'], habits: ['Walk 7,000 steps a day', 'Screens off at 22:30', 'No work email after 18:00'], notes: 'Dentist moved to 7 January. Bins: recycling on Thursday, not Friday, this week.',
});

// ── Certificate ────────────────────────────────────────────────────────────
interface Cert { org: string; kind: string; name: string; reason: string; detail: string; date: string; signers: [string, string][]; ref: string }
const certLayout = (v: Cert): BlockNode[] => [
  gap(),
  para([run(v.org.toUpperCase(), { bold: true, color: ACCENT.bronze, size: 14, spacing: 4 })], 'center'),
  gap(),
  para([run(v.kind, { color: ACCENT.bronze, size: 40, font: 'Georgia, serif', italic: true })], 'center'),
  para([muted('This is to certify that', 15)], 'center'),
  gap(),
  para([run(v.name, { bold: true, size: 36, font: 'Georgia, serif' })], 'center'),
  rule(),
  para([run(v.reason, { size: 17 })], 'center'),
  para([muted(v.detail, 14)], 'center'),
  gap(),
  para([run(`Awarded on ${v.date}`, { size: 14, italic: true })], 'center'),
  gap(),
  signatures(ACCENT.bronze, ...v.signers.map(([name, title]) => ({ role: title, name }))),
  para([muted(`Certificate no. ${v.ref}`, 11)], 'center'),
];
export const certificate = twoWays(certLayout, {
  org: '[Organisation name]', kind: 'Certificate of Achievement', name: '[Recipient Name]', reason: 'for [what the certificate recognises]', detail: '[Course, hours, grade or other detail]', date: '[Date]',
  signers: [['[Name]', '[Job Title]'], ['[Name]', '[Job Title]']], ref: '[CERT-001]',
}, {
  org: 'Northgate Interiors & Electrical', kind: 'Certificate of Completion', name: 'Chloe Barnes', reason: 'for successfully completing the Northgate Apprentice Foundation Programme', detail: '120 hours of supervised site work, safe isolation assessed and passed, Year 1 · 2026', date: '11 December 2026',
  signers: [['Daniel Mercer', 'Managing Director'], ['Sam Reid', 'Apprentice Mentor']], ref: 'NG-APP-2026-007',
});

// ── Academic paper ─────────────────────────────────────────────────────────
interface Paper { title: string; authors: string; affiliation: string; abstract: string; keywords: string; sections: [string, string[]][]; table: Cell[][]; caption: string; refs: string[] }
const paperLayout = (v: Paper): BlockNode[] => [
  para([serif(v.title, { bold: true, size: 24 })], 'center'),
  para([serif(v.authors, { size: 15 })], 'center'),
  para([serif(v.affiliation, { italic: true, size: 14 })], 'center'),
  gap(),
  callout(ACCENT.graphite, 'Abstract', [serif(v.abstract, { size: 15 })], [serif('Keywords: ', { bold: true, size: 14 }), serif(v.keywords, { italic: true, size: 14 })]),
  ...v.sections.flatMap(([heading, paras], i) => [
    para([serif(`${i + 1}. ${heading}`, { bold: true, size: 18 })]),
    ...paras.map((x) => serifPara(x)),
    ...(i === 2 ? [para([serif(v.caption, { italic: true, size: 14 })], 'center'), dataTable(v.table, ACCENT.graphite, { widths: [240, 120, 120, 120], align: ['left', 'right', 'right', 'right'], size: 14 })] : []),
  ]),
  para([serif('References', { bold: true, size: 18 })]),
  ...v.refs.map((r) => para([serif(r, { size: 14 })])),
];
export const academicPaper = twoWays(paperLayout, {
  title: '[Title of the paper]', authors: '[Author 1], [Author 2]', affiliation: '[Department, University]',
  abstract: '[150–250 words: the question, the method, the main result with numbers, and why it matters.]', keywords: '[keyword]; [keyword]; [keyword]',
  sections: [['Introduction', ['[The problem, what is known, the gap, and your research question.]']], ['Method', ['[Participants or data, design, measures and analysis.]']], ['Results', ['[What you found, with statistics. Refer to Table 1.]']], ['Discussion', ['[What the results mean, limitations, and further work.]']]],
  caption: 'Table 1. [Caption]', table: [['[Variable]', '[Group A]', '[Group B]', '[p]'], ['[Measure]', '[0.0]', '[0.0]', '[0.00]']], refs: ['[Author, A. (Year). Title. Journal, volume(issue), pages. https://doi.org/…]'],
}, {
  title: 'Night-time LED retrofits and occupant satisfaction in multi-let offices: a before-and-after study', authors: 'A. Okafor and D. Mercer', affiliation: 'School of the Built Environment, University of West Yorkshire (fictional)',
  abstract: 'Lighting retrofits in occupied offices are usually judged on energy savings alone. We surveyed 214 occupants of a three-storey multi-let office in Leeds before and eight weeks after an out-of-hours LED and DALI retrofit. Measured lighting energy fell by 58%. Mean satisfaction with lighting rose from 3.1 to 4.2 on a five-point scale (p < 0.001), and reports of glare fell from 31% to 9%. No occupant reported disruption from the works. The results suggest that out-of-hours retrofits can improve comfort as well as cut energy use, without the productivity loss often assumed.',
  keywords: 'LED retrofit; occupant satisfaction; DALI; office lighting; energy efficiency',
  sections: [['Introduction', ['Lighting accounts for about a fifth of electricity use in UK offices. Retrofitting LED fittings is among the cheapest carbon savings available to landlords, yet many defer it for fear of disrupting tenants. Few studies measure how occupants experience a retrofit, as opposed to its energy savings.']], ['Method', ['The study building has seven tenants and 312 light fittings. All occupants were invited to complete the same 12-item questionnaire two weeks before and eight weeks after the retrofit (n = 214 and 198). Lighting energy was sub-metered for four weeks on each side of the works.']], ['Results', ['Satisfaction rose on every item. The largest changes were in glare and flicker (Table 1). Energy use fell from a mean of 167 to 70 kWh per working day.']], ['Discussion', ['The improvement in satisfaction was larger than expected and suggests that comfort, not only cost, can justify retrofits to tenants. The study covers one building and one season; a multi-site study over a full year is planned.']]],
  caption: 'Table 1. Occupant responses before and after the retrofit (mean, 1–5 scale)', table: [['Item', 'Before', 'After', 'p'], ['Overall lighting satisfaction', '3.1', '4.2', '< 0.001'], ['Freedom from glare', '2.8', '4.0', '< 0.001'], ['Freedom from flicker', '3.0', '4.5', '< 0.001'], ['Ability to adjust lighting', '2.2', '3.6', '< 0.001']],
  refs: ['CIBSE (2022). SLL Code for Lighting. London: Chartered Institution of Building Services Engineers.', 'Department for Energy Security and Net Zero (2025). Energy Consumption in the UK. London: DESNZ.'],
});

// ── Assignment ─────────────────────────────────────────────────────────────
interface Assignment { module: string; title: string; student: string; tutor: string; due: string; words: string; sections: [string, string[]][]; refs: string[] }
const assignmentLayout = (v: Assignment): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.forest, eyebrow: v.module, title: v.title, meta: [['Student', v.student], ['Tutor', v.tutor], ['Due date', v.due], ['Word count', v.words]] }),
  ...v.sections.flatMap(([h, paras]) => [h2(h, ACCENT.forest), ...paras.map(justified)]),
  h2('References', ACCENT.forest), ...v.refs.map((r) => p(r)),
  callout(ACCENT.forest, 'Declaration', 'I confirm that this work is my own and that all sources are acknowledged.'),
];
export const assignment = twoWays(assignmentLayout, {
  module: '[Module code and name]', title: '[Assignment title]', student: '[Your Name] ([Student number])', tutor: '[Tutor name]', due: '[Due Date]', words: '[0000]',
  sections: [['Introduction', ['[State the question, your argument and how the essay is organised.]']], ['[Main point 1]', ['[Point, evidence, explanation, link back to the question.]']], ['[Main point 2]', ['[Point, evidence, explanation, link back to the question.]']], ['Conclusion', ['[Answer the question directly and summarise why.]']]],
  refs: ['[Author (Year) Title. Place: Publisher.]'],
}, {
  module: 'BE2104 Sustainable Building Services', title: 'Should landlords be required to retrofit LED lighting? A cost–benefit discussion', student: 'Kemi Adeyemi (22041987)', tutor: 'Dr S. Patel', due: '15/01/2027', words: '1,480',
  sections: [['Introduction', ['This essay argues that a requirement for landlords to retrofit LED lighting at lease renewal would be justified by the energy, carbon and comfort benefits. It first sets out the costs, then the benefits, and finally the main objection: disruption to tenants.']], ['The costs are modest and falling', ['A typical office retrofit costs about £55 per fitting installed. For a 312-fitting building this is roughly £17,000, with a payback of under four years at 2026 electricity prices (Okafor and Mercer, 2026).']], ['The benefits go beyond energy', ['Energy savings of 50–60% are well established. Less often discussed is comfort: in the Canal Wharf study, satisfaction with lighting rose from 3.1 to 4.2 out of 5, and glare complaints fell by two-thirds.']], ['Conclusion', ['Because costs are recovered quickly and tenants benefit, a requirement linked to lease renewal is proportionate. Allowing out-of-hours working answers the main objection.']]],
  refs: ['Okafor, A. and Mercer, D. (2026) ‘Night-time LED retrofits and occupant satisfaction in multi-let offices’, Building Services Review, 14(3), pp. 41–55.', 'CIBSE (2022) SLL Code for Lighting. London: CIBSE.'],
});

// ── Thesis ─────────────────────────────────────────────────────────────────
interface Thesis { title: string; author: string; degree: string; institution: string; date: string; abstract: string; contents: Cell[][]; chapter: [string, string[]] }
const thesisLayout = (v: Thesis): BlockNode[] => [
  gap(), gap(),
  para([serif(v.title, { bold: true, size: 28 })], 'center'), gap(),
  para([serif(v.author, { size: 18 })], 'center'), gap(),
  para([serif(v.degree, { italic: true, size: 16 })], 'center'),
  para([serif(v.institution, { size: 16 })], 'center'),
  para([serif(v.date, { size: 16 })], 'center'),
  rule(),
  para([serif('Abstract', { bold: true, size: 20 })]), serifPara(v.abstract),
  para([serif('Contents', { bold: true, size: 20 })]),
  dataTable([['Chapter', 'Page'], ...v.contents], ACCENT.graphite, { widths: [500, 100], align: ['left', 'right'], header: false, size: 15 }),
  para([serif(v.chapter[0], { bold: true, size: 22 })]),
  ...v.chapter[1].map((x) => serifPara(x)),
];
export const thesis = twoWays(thesisLayout, {
  title: '[Thesis title]', author: '[Your Name]', degree: 'A thesis submitted for the degree of [Degree]', institution: '[Department], [University]', date: '[Month Year]',
  abstract: '[300 words: the problem, your approach, your main findings and your contribution.]',
  contents: [['Abstract', 'ii'], ['1  Introduction', '1'], ['2  Literature review', '[0]'], ['3  Methodology', '[0]'], ['4  Results', '[0]'], ['5  Discussion', '[0]'], ['6  Conclusion', '[0]'], ['References', '[0]'], ['Appendices', '[0]']],
  chapter: ['1  Introduction', ['[1.1 Background: the context of the research.]', '[1.2 Research questions: what this thesis sets out to answer.]', '[1.3 Structure: what each chapter covers.]']],
}, {
  title: 'Retrofitting the Occupied Office: Energy, Comfort and Disruption in UK Lighting Upgrades', author: 'Amara Okafor', degree: 'A thesis submitted for the degree of Master of Science by Research', institution: 'School of the Built Environment, University of West Yorkshire (fictional)', date: 'September 2027',
  abstract: 'Most UK offices still use fluorescent lighting, although LED replacements pay back in under five years. This thesis asks why landlords delay retrofits and whether their main concern, disruption to tenants, is justified. Through 18 interviews with landlords and facilities managers and a before-and-after study of 214 occupants in a Leeds office, it finds that perceived disruption, not cost, is the main barrier, but that out-of-hours retrofits caused no measurable disruption and improved satisfaction significantly. It proposes a retrofit protocol for occupied buildings.',
  contents: [['Abstract', 'ii'], ['1  Introduction', '1'], ['2  Literature review', '9'], ['3  Methodology', '27'], ['4  Results', '41'], ['5  Discussion', '63'], ['6  Conclusion', '78'], ['References', '84'], ['Appendix A: Questionnaire', '91']],
  chapter: ['1  Introduction', ['1.1 Background. Lighting uses about a fifth of the electricity consumed in UK offices, and LED technology can cut that by more than half. Yet surveys suggest that most multi-let offices still use fluorescent fittings installed before 2012.', '1.2 Research questions. This thesis asks: (1) what stops landlords retrofitting; (2) how occupants experience an out-of-hours retrofit; and (3) what a low-disruption retrofit protocol should include.']],
});

// ── Book chapter and manuscript ────────────────────────────────────────────
interface Chapter { book: string; number: string; title: string; epigraph: [string, string]; paras: string[] }
const chapterLayout = (v: Chapter): BlockNode[] => [
  para([run(v.book.toUpperCase(), { color: '#5F6B76', size: 12, spacing: 3 })], 'center'), gap(),
  para([run(v.number, { font: 'Georgia, serif', size: 18, color: ACCENT.burgundy, italic: true })], 'center'),
  para([run(v.title, { font: 'Georgia, serif', size: 34, bold: true })], 'center'), gap(),
  para([run(`“${v.epigraph[0]}”`, { font: 'Georgia, serif', italic: true, size: 15 })], 'center'),
  para([muted(`– ${v.epigraph[1]}`, 13)], 'center'), gap(),
  ...v.paras.map((x, i) => para(i === 0 ? [run(x.slice(0, 1), { font: 'Georgia, serif', size: 40, bold: true, color: ACCENT.burgundy }), run(x.slice(1), { font: 'Georgia, serif', size: 17 })] : [run(x, { font: 'Georgia, serif', size: 17 })], 'justify')),
  para([run('* * *', { size: 16, color: ACCENT.burgundy })], 'center'),
];
export const bookChapter = twoWays(chapterLayout, {
  book: '[Book title]', number: 'Chapter [One]', title: '[Chapter title]', epigraph: ['[An optional quotation that sets the mood]', '[Source]'],
  paras: ['[Open in the middle of something happening. Introduce a character who wants something.]', '[Build the scene: where they are, what they notice, what gets in their way.]', '[End the chapter on a question or a turn that makes the reader keep going.]'],
}, {
  book: 'The Lamplighters', number: 'Chapter One', title: 'The Last Fluorescent', epigraph: ['Every building remembers the people who kept its lights on.', 'Overheard on a night shift'],
  paras: ['At two in the morning Canal Wharf sounded like a held breath. Sam Reid stood on the third floor with a torch in his teeth and listened to the last fluorescent tube in the building hum, flicker, and hum again, as if it knew.', 'He had replaced three hundred and eleven of them in four weeks. This one, above desk 3C, had a yellow sticky note on its diffuser: PLEASE FIX THE FLICKER — R. He had seen the same handwriting on the kitchen rota and the lost-property box. Whoever R was, they had been asking for a long time.', 'Sam climbed the steps, twisted the tube free and felt its warmth fade in his hands. Below him, in the blue light of a forgotten monitor, the screensaver changed. It showed a photograph of this floor in 1987, every desk occupied, and a young woman by the window looking straight at the camera, holding a pen above a yellow note.'],
});
interface Manuscript { title: string; author: string; contact: string[]; words: string; agent: string; chapter: string; paras: string[] }
const manuscriptLayout = (v: Manuscript): BlockNode[] => [
  table([[{ content: [lines(v.contact.map((x) => [serif(x, { size: 14 })]))] }, { content: [para([serif(`About ${v.words} words`, { size: 14 })], 'right')] }]], { borderless: true, widths: [400, 200] }),
  gap(), gap(), gap(),
  para([serif(v.title.toUpperCase(), { size: 18 })], 'center'),
  para([serif(`by ${v.author}`, { size: 16 })], 'center'),
  gap(), gap(),
  para([serif(v.chapter, { size: 16 })], 'center'), gap(),
  ...v.paras.map((x) => para([serif(`        ${x}`)])),
  para([serif('#', { size: 16 })], 'center'),
  para([serif(v.agent, { italic: true, size: 13 })], 'center'),
];
export const manuscript = twoWays(manuscriptLayout, {
  title: '[Title]', author: '[Your Name or pen name]', contact: ['[Legal name]', '[Address]', '[Phone]', '[Email]'], words: '[80,000]', agent: '[Submission note: e.g. First three chapters, submitted to Agent Name]',
  chapter: 'Chapter One', paras: ['[Manuscript format: Times New Roman 12 pt, double-spaced, first-line indents, no extra space between paragraphs.]', '[Your opening paragraphs.]'],
}, {
  title: 'The Lamplighters', author: 'A. M. Okafor', contact: ['Amara Okafor', '22 Harehills Lane, Leeds LS8 5DX', '07700 900417', 'amara.okafor@mailbox.co.uk'], words: '84,000', agent: 'First three chapters, submitted to Fenwick & Hale Literary Agency, December 2026',
  chapter: 'Chapter One', paras: ['At two in the morning Canal Wharf sounded like a held breath. Sam Reid stood on the third floor with a torch in his teeth and listened to the last fluorescent tube in the building hum, flicker, and hum again, as if it knew.', 'He had replaced three hundred and eleven of them in four weeks. This one, above desk 3C, had a yellow sticky note on its diffuser: PLEASE FIX THE FLICKER — R.'],
});

// ── Screenplay ─────────────────────────────────────────────────────────────
type Beat = ['scene' | 'action' | 'character' | 'paren' | 'dialogue' | 'transition', string];
interface Screenplay { title: string; author: string; contact: string; beats: Beat[] }
const indentCell = (content: BlockNode, left: number): BlockNode => table([[{ content: '', borderless: true }, { content: [content] }]], { borderless: true, widths: [left, 600 - left] });
const screenplayLayout = (v: Screenplay): BlockNode[] => [
  gap(), gap(),
  para([mono(v.title.toUpperCase(), true)], 'center'), para([mono('Written by')], 'center'), para([mono(v.author)], 'center'), gap(),
  para([mono(v.contact)], 'right'), rule(),
  ...v.beats.map(([kind, text]) => {
    if (kind === 'scene') return para([mono(text.toUpperCase(), true)]);
    if (kind === 'action') return monoPara(text);
    if (kind === 'transition') return para([mono(text.toUpperCase())], 'right');
    if (kind === 'character') return para([mono(text.toUpperCase())], 'center');
    if (kind === 'paren') return para([mono(`(${text})`)], 'center');
    return indentCell(monoPara(text), 110);
  }),
];
export const screenplay = twoWays(screenplayLayout, {
  title: '[Title]', author: '[Your Name]', contact: '[Email] · [Phone]',
  beats: [['scene', 'INT. [LOCATION] - [DAY/NIGHT]'], ['action', '[What we see. Present tense, short lines.]'], ['character', '[CHARACTER]'], ['paren', '[how they say it]'], ['dialogue', '[What they say.]'], ['transition', 'CUT TO:']],
}, {
  title: 'The Lamplighters', author: 'A. M. Okafor', contact: 'amara.okafor@mailbox.co.uk · 07700 900417',
  beats: [['scene', 'INT. CANAL WHARF, THIRD FLOOR - NIGHT'], ['action', 'Dark open-plan office. One fluorescent tube flickers above desk 3C. SAM REID (30s, hi-vis, torch in his teeth) climbs a stepladder beneath it.'], ['action', 'A yellow sticky note on the diffuser: PLEASE FIX THE FLICKER — R.'], ['character', 'Sam'], ['paren', 'around the torch'], ['dialogue', 'Three hundred and twelve. Last one, R.'], ['action', 'He twists the tube free. Silence. Below him, a forgotten monitor wakes. A screensaver: this floor in 1987, every desk full.'], ['character', 'Voice (O.S.)'], ['dialogue', 'You took your time.'], ['action', 'Sam spins. The torch drops, rolls, and stops at a pair of 1980s court shoes.'], ['transition', 'Cut to black.']],
});

// ── Storyboard ─────────────────────────────────────────────────────────────
interface Board { title: string; client: string; length: string; frames: [string, string, string, string][] }
const boardLayout = (v: Board): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.plum, eyebrow: 'Storyboard', title: v.title, meta: [['Client', v.client], ['Length', v.length]] }),
  ...chunk(v.frames, 2).map((pair) => table([pair.map(([shot, visual, audio, time], i) => ({
    content: [
      para([run(`FRAME ${v.frames.indexOf(pair[i]) + 1}`, { bold: true, color: ACCENT.plum, size: 12, spacing: 1 }), muted(`  ${time}`, 12)]),
      table([[{ content: [para([muted('Sketch or photo goes here', 12)], 'center'), gap(), gap()], background: '#F3EDF4' }]], { borderless: true, widths: [280] }),
      para([bold('Shot: '), run(shot)]), para([bold('Visual: '), run(visual)]), para([bold('Audio: '), run(audio)]),
    ],
  }))], { borderless: true, widths: pair.map(() => 300) })),
];
function chunk<T>(items: T[], n: number): T[][] { const out: T[][] = []; for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n)); return out; }
export const storyboard = twoWays(boardLayout, {
  title: '[Project title]', client: '[Client Name]', length: '[00] seconds',
  frames: [1, 2, 3, 4].map((n) => [`[Wide / close-up]`, `[What we see in frame ${n}]`, '[Voice-over, music or sound]', '[0:00]'] as [string, string, string, string]),
}, {
  title: 'Northgate: “Lights on, no one noticed”', client: 'Northgate Interiors & Electrical', length: '30 seconds',
  frames: [['Wide, static', 'Office at 18:00. Last worker switches off her monitor and leaves.', 'Music: soft piano. SFX: door closes.', '0:00–0:04'], ['Time-lapse', 'Night. Northgate team works fast, ladders moving, panels going up.', 'VO: “While Leeds sleeps…”', '0:04–0:14'], ['Close-up', 'Engineer wipes down a desk and places a coffee cup back exactly.', 'VO: “…we leave everything as we found it.”', '0:14–0:20'], ['Wide, morning', 'Same worker arrives. Bright, even light. She smiles and sits down.', 'VO: “Except the lighting.” Logo and phone number.', '0:20–0:30']],
});

// ── Meeting notes ──────────────────────────────────────────────────────────
interface Meeting { title: string; date: string; time: string; place: string; chair: string; present: string; apologies: string; agenda: [string, string[]][]; decisions: string[]; actions: Cell[][]; next: string }
const meetingLayout = (v: Meeting): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.navy, eyebrow: 'Meeting notes', title: v.title, meta: [['Date and time', `${v.date}, ${v.time}`], ['Where', v.place], ['Chair', v.chair], ['Present', v.present], ['Apologies', v.apologies]] }),
  ...v.agenda.flatMap(([item, notes], i) => [h3(`${i + 1}. ${item}`), bullets(...notes)]),
  callout(ACCENT.navy, 'Decisions', ...v.decisions.map((d) => `✓ ${d}`)),
  h2('Actions', ACCENT.navy),
  dataTable([['Action', 'Owner', 'Due', 'Status'], ...v.actions], ACCENT.navy, { widths: [300, 110, 100, 90] }),
  p([bold('Next meeting: '), run(v.next)]),
];
export const meetingNotes = twoWays(meetingLayout, {
  title: '[Meeting name]', date: '[Date]', time: '[Start]–[End]', place: '[Room or video link]', chair: '[Name]', present: '[Names]', apologies: '[Names]',
  agenda: [['[Agenda item]', ['[Key point discussed]', '[Key point discussed]']], ['[Agenda item]', ['[Key point discussed]']]], decisions: ['[Decision made]'],
  actions: [['[Action]', '[Name]', '[Date]', 'Open']], next: '[Date, time and place]',
}, {
  title: 'Canal Wharf LED upgrade: progress meeting 3', date: DATES.meeting, time: '10:00–10:50', place: 'Canal Wharf, ground-floor meeting room', chair: 'Priya Desai (Harrow & Vale)', present: 'Priya Desai, Daniel Mercer, Sam Reid, Marcus Vale', apologies: 'Helen Ashworth',
  agenda: [['Progress', ['Floors 1 and 2 complete; floor 3 finishes 03/12, three weeks early', 'Floor 1 metering shows 58% lower lighting energy']], ['Snagging', ['Three snags open: two sensor timings in meeting rooms 2.4 and 2.6, one cover plate', 'All to be closed by 03/12']], ['Handover', ['Training for the facilities team proposed for 07/12', 'Certificates to be uploaded to the shared folder on the day']], ['Next buildings', ['Harrow & Vale would like surveys of Quay Street and Tower Works in January']]],
  decisions: ['Training on 07/12 at 14:00', 'Northgate to quote surveys for Quay Street and Tower Works'],
  actions: [['Close three open snags', 'Sam Reid', '03/12/2026', 'Open'], ['Book training room and invite facilities team', 'Priya Desai', '01/12/2026', 'Open'], ['Quote for two building surveys', 'Daniel Mercer', '11/12/2026', 'Open'], ['Issue press release draft for approval', 'Helen Ashworth', '08/12/2026', 'Open']],
  next: '07/12/2026, 13:30, Canal Wharf (followed by training at 14:00)',
});

// ── Project plan ───────────────────────────────────────────────────────────
interface Plan { name: string; owner: string; dates: string; goal: string; scope: [string[], string[]]; milestones: Cell[][]; team: Cell[][]; risks: Cell[][]; budget: string; comms: string[] }
const planLayout = (v: Plan): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.teal, eyebrow: 'Project plan', title: v.name, meta: [['Project owner', v.owner], ['Dates', v.dates], ['Budget', v.budget]] }),
  callout(ACCENT.teal, 'Goal', v.goal),
  table([[{ content: [h3('In scope'), bullets(...v.scope[0])] }, { content: [h3('Out of scope'), bullets(...v.scope[1])] }]], { borderless: true, widths: [300, 300] }),
  h2('Milestones', ACCENT.teal), dataTable([['Milestone', 'Owner', 'Start', 'Finish'], ...v.milestones], ACCENT.teal, { widths: [270, 120, 105, 105] }),
  h2('Team', ACCENT.teal), dataTable([['Name', 'Role', 'Responsible for'], ...v.team], ACCENT.teal, { widths: [140, 150, 310] }),
  h2('Risks', ACCENT.teal), dataTable([['Risk', 'Impact', 'Mitigation'], ...v.risks], ACCENT.teal, { widths: [200, 90, 310] }),
  h2('Communication', ACCENT.teal), bullets(...v.comms),
];
export const projectPlan = twoWays(planLayout, {
  name: '[Project Name]', owner: '[Your Name]', dates: '[Start Date] to [End Date]', budget: '[Amount]', goal: '[One sentence: what will be true when the project is finished, and how you will measure it.]',
  scope: [['[Included]', '[Included]'], ['[Not included]']], milestones: [['[Milestone]', '[Owner]', '[Date]', '[Date]']], team: [['[Name]', '[Role]', '[Responsibilities]']],
  risks: [['[Risk]', '[High/Med/Low]', '[Mitigation]']], comms: ['[Weekly update: format, audience, day]', '[Steering meeting: frequency]'],
}, {
  name: 'Quay Street maintenance mobilisation', owner: 'Daniel Mercer', dates: '04/01/2027 to 26/03/2027', budget: '£6,800 (mobilisation, internal)', goal: 'By 26 March 2027, Quay Street is fully on the Northgate planned-maintenance contract: every asset logged, every certificate in date and visible to the client online.',
  scope: [['Asset survey of all electrical installations', 'Baseline EICR and emergency lighting test', 'Online certificate folder for the client', 'Planned-maintenance schedule for 24 months'], ['Remedial works found by the survey (quoted separately)', 'Fire alarm system (client’s existing contractor)']],
  milestones: [['Kick-off with client', 'Daniel Mercer', '04/01/2027', '04/01/2027'], ['Asset survey', 'Sam Reid', '05/01/2027', '22/01/2027'], ['Baseline testing', 'Sam Reid', '25/01/2027', '19/02/2027'], ['Remedial quote issued', 'Daniel Mercer', '22/02/2027', '26/02/2027'], ['Client folder live; handover', 'Helen Ashworth', '01/03/2027', '26/03/2027']],
  team: [['Daniel Mercer', 'Project owner', 'Client relationship, quotes, sign-off'], ['Sam Reid', 'Project manager', 'Survey, testing, site team'], ['Helen Ashworth', 'Finance and admin', 'Invoicing, online folder, contract records']],
  risks: [['Tenant access refused on test days', 'Medium', 'Two weeks’ notice via building management; Saturday slots held'], ['Survey finds unsafe circuits', 'High', 'Make safe on the day; report within 24 hours; quote within 5 days']],
  comms: ['Friday email update to Priya Desai, copying Marcus Vale', 'Fortnightly 30-minute call; notes and actions within one working day'],
});

// ── To-do list ─────────────────────────────────────────────────────────────
interface Todo { title: string; date: string; groups: [string, string[]][]; done: string[]; later: string[] }
const todoLayout = (v: Todo): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.forest, eyebrow: 'To-do list', title: v.title, subtitle: v.date }),
  ...v.groups.flatMap(([g, items]) => [h3(g), ...ticks(...items)]),
  table([[{ content: [h3('Done'), ...v.done.map((d) => p([run('☑  ', { color: ACCENT.forest }), run(d, { color: '#5F6B76' })]))] }, { content: [h3('Later'), bullets(...v.later)] }]], { borderless: true, widths: [300, 300] }),
];
export const todoList = twoWays(todoLayout, {
  title: '[List name]', date: '[Date]', groups: [['Must do today', ['[Task]', '[Task]']], ['Should do this week', ['[Task]', '[Task]']], ['Calls and emails', ['[Who and why]']]], done: ['[Finished task]'], later: ['[Someday task]'],
}, {
  title: 'Before the Christmas break', date: 'Monday 14 December 2026',
  groups: [['Must do today', ['Send Brightstone application (deadline 17:00)', 'Approve Canal Wharf press release', 'Sign off December payroll']], ['Should do this week', ['Draft 2027 marketing plan (first 3 pages)', 'Book January physio check', 'Wrap and post presents by Wednesday']], ['Calls and emails', ['Ring Ruth about Saturday trains', 'Email Priya: confirm survey dates for Quay Street', 'Reply to the Yorkshire Property Show about stand 41']]],
  done: ['Quarterly report sent', 'Office Christmas lunch booked'], later: ['Redesign the website case-study page', 'Look into a CIM chartered marketer course'],
});

// ── Sprint retrospective ───────────────────────────────────────────────────
interface Retro { team: string; sprint: string; dates: string; goal: string; met: string; metrics: [string, string][]; well: string[]; better: string[]; ideas: string[]; actions: Cell[][]; kudos: string[] }
const retroLayout = (v: Retro): BlockNode[] => [
  ...titleBlock({ accent: ACCENT.plum, eyebrow: `${v.team} · Retrospective`, title: v.sprint, meta: [['Dates', v.dates], ['Sprint goal', v.goal], ['Goal met?', v.met]] }),
  table([[...v.metrics.map(([n, l]) => ({ content: [para([run(n, { bold: true, color: ACCENT.plum, size: 26 })], 'center'), para([muted(l, 12)], 'center')] }))]], { borderless: true, widths: v.metrics.map(() => Math.floor(600 / v.metrics.length)) }),
  table([[
    { content: [h3('Went well'), bullets(...v.well)], background: '#EAF3EC' },
    { content: [h3('To improve'), bullets(...v.better)], background: '#FBEDEE' },
    { content: [h3('Ideas'), bullets(...v.ideas)], background: '#F3EDF4' },
  ]], { borderless: true, widths: [200, 200, 200] }),
  h2('Actions for next sprint', ACCENT.plum), dataTable([['Action', 'Owner', 'Due'], ...v.actions], ACCENT.plum, { widths: [360, 130, 110] }),
  h3('Shout-outs'), bullets(...v.kudos),
];
export const sprintRetrospective = twoWays(retroLayout, {
  team: '[Team name]', sprint: 'Sprint [number]', dates: '[Start Date] to [End Date]', goal: '[Sprint goal]', met: '[Yes / Partly / No]',
  metrics: [['[00]', 'Points planned'], ['[00]', 'Points done'], ['[0]', 'Bugs escaped']], well: ['[What went well]'], better: ['[What to improve]'], ideas: ['[Idea to try]'],
  actions: [['[Action]', '[Owner]', '[Date]']], kudos: ['[Thank someone for something specific]'],
}, {
  team: 'KaiWriter app team', sprint: 'Sprint 24', dates: '30/11/2026 to 11/12/2026', goal: 'Ship premium templates and reliable table deletion', met: 'Partly: tables shipped, templates in review',
  metrics: [['34', 'points planned'], ['29', 'points done'], ['1', 'bug escaped']], well: ['Table delete fix shipped with 6 regression tests', 'Live smoke test before every deploy', 'Pairing on the template kit sped up review'], better: ['Template screenshots reviewed too late', 'CI billing block cost a day on KaiKeys'], ideas: ['Screenshot every template in CI', 'Template design review on day 3'],
  actions: [['Add template render check to CI', 'Sam', '18/12/2026'], ['Set a billing alert on GitHub Actions', 'Daniel', '15/12/2026'], ['Book a mid-sprint design review', 'Amara', '04/01/2027']], kudos: ['Amara for the sample business profiles: every figure adds up', 'Sam for catching the header-row bug in the delete test'],
});

