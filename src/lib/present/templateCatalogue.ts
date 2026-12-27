/**
 * The KaiPresent template library: original presentations written for KaiPresent, with example
 * text to replace. Figures, dates and names that belong to the person are [bracketed] so they are
 * never mistaken for real ones. Nothing here is copied from another product's templates.
 *
 * Each slide is a layout id and the text for its boxes (by role). A `table` replaces the body with
 * an editable table in the presentation's colours.
 */
import type { SlideRole } from './model';

export type Fill = Partial<Record<SlideRole, string>> & { notes?: string; name?: string; table?: string[][]; tableNote?: string };
export type TemplateSlide = [layout: string, fill: Fill];

export const TEMPLATE_COLLECTIONS = ['Business', 'Project planning', 'Construction and services', 'Creative', 'Education', 'Personal and community'] as const;
export type TemplateCollection = typeof TEMPLATE_COLLECTIONS[number];
export const TEMPLATE_STYLES = ['Professional', 'Minimal', 'Editorial', 'Bold', 'Friendly'] as const;
export type TemplateStyle = typeof TEMPLATE_STYLES[number];

export interface TemplateInfo {
  id: string;
  name: string;
  /** The collection it belongs to (kept as `category` for older code). */
  category: TemplateCollection;
  description: string;
  /** What it is for, in a few words, used for searching and suggestions. */
  purpose: string;
  /** Audience ids from Story Studio (customers, investors, employees…). */
  audiences: string[];
  style: TemplateStyle;
  /** Industries and other words people may search for. */
  tags: string[];
  theme: string;
  slides: TemplateSlide[];
}

const T = (t: TemplateInfo) => t;

export const TEMPLATE_CATALOGUE: TemplateInfo[] = [
  // ───────────────────────── Business ─────────────────────────
  T({
    id: 'company-introduction', name: 'Company introduction', category: 'Business', style: 'Professional', theme: 'clean',
    description: 'Who you are, what you do, who you work with and how to reach you.',
    purpose: 'introduce a company', audiences: ['customers', 'partners', 'general'], tags: ['about us', 'credentials', 'overview', 'profile'],
    slides: [
      ['title', { title: '[Company name]', subtitle: 'What we do, in one sentence' }],
      ['title-content', { title: 'Who we are', body: 'Founded in [year] in [town or city]\nA team of [number] people\nWorking with [the kind of customers you serve]' }],
      ['three-column', { title: 'What we do', body: 'Service one\nA short description of the service', body2: 'Service two\nA short description of the service', body3: 'Service three\nA short description of the service' }],
      ['statistics', { title: 'In numbers', stat: '[0]', subtitle: '[0]', caption: '[0]', body: 'Projects completed', body2: 'Years in business', body3: 'Customers who came back' }],
      ['image-text', { title: 'Recent work', body: 'A project you are proud of\nWhat you did and the result\nA short line from the customer' }],
      ['quote', { quote: '“[A short, real quotation from a customer]”', caption: '— [Customer name, company]' }],
      ['conclusion', { title: 'Work with us', body: '[Phone]\n[Email]\n[Website]', caption: 'Thank you' }],
    ],
  }),
  T({
    id: 'business-proposal', name: 'Business proposal', category: 'Business', style: 'Professional', theme: 'ivory',
    description: 'A proposal for a client: their need, your approach, the cost and how to go ahead.',
    purpose: 'win new work with a proposal', audiences: ['customers', 'management', 'stakeholders'], tags: ['proposal', 'bid', 'tender', 'quote', 'services'],
    slides: [
      ['title', { title: 'Proposal for [client name]', subtitle: '[Project name] · [Date]' }],
      ['title-content', { title: 'Your objectives', body: 'What the client wants to achieve\nThe problem they want to solve\nHow they will judge success' }],
      ['two-column', { title: 'Our approach', body: 'What we will do\n\tStep one\n\tStep two\n\tStep three', body2: 'What you will get\n\tDeliverable one\n\tDeliverable two\n\tDeliverable three' }],
      ['timeline', { title: 'Timeline', body: '[Week 1]\nStart and discovery', body2: '[Weeks 2–3]\nMain work', body3: '[Week 4]\nReview with you', caption: '[Week 5]\nHandover' }],
      ['title-content', { name: 'Investment', title: 'Investment', table: [['Item', 'Cost'], ['[Stage one]', '[£ amount]'], ['[Stage two]', '[£ amount]'], ['Total', '[£ amount]']], tableNote: 'Replace these lines with your own prices. State whether VAT is included.' }],
      ['title-content', { title: 'Why us', body: 'Relevant experience\nHow you keep the client informed\nYour guarantee or after-care' }],
      ['conclusion', { title: 'Next steps', body: 'Agree the scope\nSign and return the proposal\nBook the start date', caption: '[Your name] · [Phone] · [Email]' }],
    ],
  }),
  T({
    id: 'sales-presentation', name: 'Sales presentation', category: 'Business', style: 'Bold', theme: 'sunrise',
    description: 'A customer-focused pitch: their problem, your answer, proof and a clear call to action.',
    purpose: 'sell a product or service', audiences: ['customers'], tags: ['sales', 'pitch', 'customer pitch', 'offer', 'demo'],
    slides: [
      ['title', { title: 'Helping [customer type] to [result]', subtitle: '[Your company]' }],
      ['title-content', { title: 'What we heard from you', body: 'Your main challenge\nWhat it costs you today\nWhat you would like instead' }],
      ['image-text', { title: 'Our answer', body: 'What the product or service does\nHow it fits the way you work\nWhat changes from the first week' }],
      ['comparison', { title: 'Before and after', subtitle: 'Today', caption: 'With us', body: 'The current way of working\nThe time or money it takes\nThe risk it brings', body2: 'The new way of working\nThe time or money saved\nThe risk removed' }],
      ['quote', { quote: '“[What a real customer said about the result]”', caption: '— [Name, company]' }],
      ['conclusion', { title: 'Let’s get started', body: 'A free trial or first meeting\nWhat we need from you\nWhen you could start', caption: '[Phone] · [Email]' }],
    ],
  }),
  T({
    id: 'business-pitch', name: 'Business pitch', category: 'Business', style: 'Bold', theme: 'slate',
    description: 'Problem, solution, market, traction and the ask, for investors or partners.',
    purpose: 'raise investment or find a partner', audiences: ['investors', 'partners'], tags: ['investor', 'startup', 'funding', 'pitch deck'],
    slides: [
      ['title', { title: 'Your company name', subtitle: 'One sentence on what you do and for whom' }],
      ['title-content', { title: 'The problem', body: 'Small trade businesses lose hours each week on paperwork\nQuotes go out late, so jobs are lost\nInvoices are chased by hand' }],
      ['image-text', { title: 'Our solution', body: 'One app for quotes, jobs and invoices\nWorks offline on site\nSends quotes in minutes, not days' }],
      ['statistics', { title: 'Traction so far', stat: '1,200', subtitle: '£38k', caption: '96%', body: 'Businesses using the app each month', body2: 'Monthly recurring revenue, growing 9% a month', body3: 'Customers still subscribed after a year' }],
      ['comparison', { title: 'Why we win', subtitle: 'Us', caption: 'Typical alternatives', body: 'Built for trades\nWorks without signal\nOne simple price', body2: 'Built for offices\nNeeds a connection\nPriced per feature' }],
      ['conclusion', { title: 'The ask', body: 'Raising £500k to grow the sales team\n18 months of runway\nTarget: 5,000 businesses by the end of next year', caption: 'Thank you — let’s talk' }],
    ],
  }),
  T({
    id: 'financial-report', name: 'Financial report', category: 'Business', style: 'Professional', theme: 'clean',
    description: 'Results for a month, quarter or year: income, costs, cash and what comes next.',
    purpose: 'report financial results', audiences: ['management', 'investors', 'stakeholders'], tags: ['finance', 'accounts', 'quarterly', 'budget', 'results'],
    slides: [
      ['title', { title: 'Financial report', subtitle: '[Period] · [Company name]' }],
      ['statistics', { title: 'Headlines', stat: '[£0]', subtitle: '[£0]', caption: '[0%]', body: 'Income for the period', body2: 'Profit before tax', body3: 'Change on last year' }],
      ['title-content', { name: 'Income and costs', title: 'Income and costs', table: [['', 'This period', 'Last period'], ['Income', '[£]', '[£]'], ['Direct costs', '[£]', '[£]'], ['Overheads', '[£]', '[£]'], ['Profit', '[£]', '[£]']], tableNote: 'Copy the figures from your accounts. Do not round differently from them.' }],
      ['two-column', { title: 'What changed', body: 'Went well\n\tA reason income rose\n\tA cost that came down', body2: 'Needs attention\n\tA cost that rose\n\tA risk to next period' }],
      ['title-content', { title: 'Cash and commitments', body: 'Cash in the bank at the end of the period: [£]\nMoney owed to us: [£]\nLarge payments due soon: [list]' }],
      ['conclusion', { title: 'Next period', body: 'The main target\nDecisions needed from the board\nWhen the next report is due', caption: 'Questions welcome' }],
    ],
  }),
  T({
    id: 'annual-report', name: 'Annual report', category: 'Business', style: 'Editorial', theme: 'ivory',
    description: 'A year in review for staff, members or shareholders, with highlights and plans.',
    purpose: 'review the year', audiences: ['stakeholders', 'employees', 'investors'], tags: ['annual', 'year in review', 'agm', 'shareholders'],
    slides: [
      ['title', { title: '[Year] in review', subtitle: '[Organisation name] · Annual report' }],
      ['quote', { quote: '“A short opening message from the chair or owner.”', caption: '— [Name, role]' }],
      ['statistics', { title: 'Our year in numbers', stat: '[0]', subtitle: '[0]', caption: '[0]', body: 'Customers served', body2: 'People employed', body3: 'New products or services' }],
      ['timeline', { title: 'Highlights', body: '[Spring]\nA milestone', body2: '[Summer]\nA milestone', body3: '[Autumn]\nA milestone', caption: '[Winter]\nA milestone' }],
      ['section', { subtitle: 'Looking ahead', title: 'Plans for [next year]' }],
      ['three-column', { title: 'Our priorities', body: 'Priority one\nWhat we will do and why', body2: 'Priority two\nWhat we will do and why', body3: 'Priority three\nWhat we will do and why' }],
      ['conclusion', { title: 'Thank you', body: 'To our customers\nTo our team\nTo our partners', caption: '[Website]' }],
    ],
  }),
  T({
    id: 'strategic-plan', name: 'Strategic plan', category: 'Business', style: 'Professional', theme: 'forest',
    description: 'Where you are, where you want to be in three years and how you will get there.',
    purpose: 'agree a strategy', audiences: ['management', 'employees', 'stakeholders'], tags: ['strategy', 'vision', 'goals', 'plan', 'swot'],
    slides: [
      ['title', { title: 'Strategic plan [years]', subtitle: '[Organisation name]' }],
      ['title-content', { title: 'Our vision', body: 'Where we want to be in three years, in one or two sentences' }],
      ['two-column', { title: 'Where we are today', body: 'Strengths\n\tWhat we do well\n\tWhat customers value', body2: 'Weaknesses\n\tWhat holds us back\n\tWhat customers complain about' }],
      ['two-column', { title: 'What is around us', body: 'Opportunities\n\tA market that is growing\n\tA partner we could work with', body2: 'Threats\n\tA competitor\n\tA rising cost' }],
      ['three-column', { title: 'Three goals', body: 'Goal one\nHow we will measure it', body2: 'Goal two\nHow we will measure it', body3: 'Goal three\nHow we will measure it' }],
      ['timeline', { title: 'Roadmap', body: '[Year 1]\nFoundations', body2: '[Year 2]\nGrowth', body3: '[Year 3]\nScale', caption: 'Every quarter\nReview progress' }],
      ['conclusion', { title: 'What we need from you', body: 'Agree the goals\nNominate an owner for each\nShare the plan with your team', caption: 'Thank you' }],
    ],
  }),
  T({
    id: 'marketing-proposal', name: 'Marketing proposal', category: 'Business', style: 'Bold', theme: 'sunrise',
    description: 'A campaign plan: audience, message, channels, budget and how results are measured.',
    purpose: 'plan a marketing campaign', audiences: ['management', 'customers', 'partners'], tags: ['marketing', 'campaign', 'social media', 'advertising', 'launch'],
    slides: [
      ['title', { title: '[Campaign name]', subtitle: 'Marketing proposal · [Season or dates]' }],
      ['title-content', { title: 'The goal', body: 'What the campaign should achieve\nBy when\nHow we will know it worked' }],
      ['image-text', { title: 'Who we are talking to', body: 'Who they are\nWhat they care about\nWhere they spend their time' }],
      ['quote', { quote: '“The one message we want people to remember.”', caption: 'Our campaign message' }],
      ['three-column', { title: 'Channels', body: 'Social media\nWhat we will post and how often', body2: 'Email\nWho receives it and when', body3: 'Local\nPrint, events or partners' }],
      ['title-content', { name: 'Budget', title: 'Budget', table: [['Channel', 'Budget'], ['[Channel]', '[£ amount]'], ['[Channel]', '[£ amount]'], ['Total', '[£ amount]']], tableNote: 'Example lines only: enter your own budget.' }],
      ['conclusion', { title: 'Approval needed', body: 'Agree the message and channels\nApprove the budget\nConfirm the start date', caption: 'Thank you' }],
    ],
  }),
  T({
    id: 'product-demo', name: 'Product demonstration', category: 'Business', style: 'Minimal', theme: 'clean',
    description: 'Walk an audience through a product step by step, ending with questions.',
    purpose: 'demonstrate a product', audiences: ['customers', 'technical', 'partners'], tags: ['demo', 'walkthrough', 'software', 'features', 'how it works'],
    slides: [
      ['title', { title: '[Product name] in action', subtitle: 'A short demonstration' }],
      ['title-content', { title: 'What you will see today', body: 'The problem it solves\nThree things it does\nHow to get started' }],
      ['image-text', { title: 'Step 1: [first task]', body: 'What the user does\nWhat they see\nWhy it matters' }],
      ['image-text', { title: 'Step 2: [second task]', body: 'What the user does\nWhat they see\nWhy it matters' }],
      ['image-text', { title: 'Step 3: [third task]', body: 'What the user does\nWhat they see\nWhy it matters' }],
      ['conclusion', { title: 'Questions and next steps', body: 'Try it yourself\nWhere to find help\nHow to buy', caption: '[Website]' }],
    ],
  }),

  // ───────────────────────── Project planning ─────────────────────────
  T({
    id: 'project-timeline', name: 'Project timeline', category: 'Project planning', style: 'Minimal', theme: 'clean',
    description: 'The phases of a project on one line, with what happens in each.',
    purpose: 'show a project timeline', audiences: ['stakeholders', 'customers', 'employees'], tags: ['timeline', 'schedule', 'phases', 'programme'],
    slides: [
      ['title', { title: '[Project name]', subtitle: 'Project timeline' }],
      ['timeline', { title: 'The project at a glance', body: '[Month 1]\nPlanning', body2: '[Months 2–3]\nDelivery', body3: '[Month 4]\nTesting', caption: '[Month 5]\nComplete' }],
      ['three-column', { title: 'Phase details', body: 'Planning\nWhat is agreed and who signs it off', body2: 'Delivery\nThe main work and who does it', body3: 'Testing\nHow the work is checked' }],
      ['title-content', { title: 'Key dates', body: '[Date]: start\n[Date]: halfway review\n[Date]: completion' }],
      ['conclusion', { title: 'What could move the dates', body: 'Decisions that are still open\nDeliveries from suppliers\nWeather or access', caption: 'We will update this timeline every [week or month]' }],
    ],
  }),
  T({
    id: 'gantt-chart', name: 'Gantt chart', category: 'Project planning', style: 'Professional', theme: 'clean',
    description: 'Tasks against weeks in an editable table, with owners and a key.',
    purpose: 'plan tasks week by week', audiences: ['stakeholders', 'employees', 'management'], tags: ['gantt', 'schedule', 'programme', 'tasks', 'weeks'],
    slides: [
      ['title', { title: '[Project name]', subtitle: 'Programme of work' }],
      ['title-content', { name: 'Gantt chart', title: 'Programme', table: [['Task', 'Owner', 'Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6'], ['[Task one]', '[Name]', '■', '■', '', '', '', ''], ['[Task two]', '[Name]', '', '■', '■', '■', '', ''], ['[Task three]', '[Name]', '', '', '', '■', '■', ''], ['[Task four]', '[Name]', '', '', '', '', '■', '■']], tableNote: '■ = work planned that week. Edit the table to add tasks or weeks.' }],
      ['title-content', { title: 'Dependencies', body: '[Task two] cannot start until [task one] is finished\n[Task four] needs [a delivery or decision]' }],
      ['conclusion', { title: 'Next review', body: 'Owners update their tasks every Friday\nChanges are agreed at the weekly meeting', caption: 'Next review: [date]' }],
    ],
  }),
  T({
    id: 'project-roadmap', name: 'Project roadmap', category: 'Project planning', style: 'Bold', theme: 'slate',
    description: 'Now, next and later: what is being built and in what order.',
    purpose: 'share a roadmap', audiences: ['stakeholders', 'customers', 'employees', 'technical'], tags: ['roadmap', 'product', 'releases', 'now next later'],
    slides: [
      ['title', { title: '[Product or project] roadmap', subtitle: '[Period]' }],
      ['three-column', { title: 'Now, next, later', body: 'Now\nWhat is being worked on', body2: 'Next\nWhat starts when that is done', body3: 'Later\nIdeas we plan to look at' }],
      ['timeline', { title: 'Milestones', body: '[Quarter 1]\nMilestone', body2: '[Quarter 2]\nMilestone', body3: '[Quarter 3]\nMilestone', caption: '[Quarter 4]\nMilestone' }],
      ['title-content', { title: 'How we decide the order', body: 'What customers ask for most\nWhat brings the most value soonest\nWhat the work depends on' }],
      ['conclusion', { title: 'Your feedback', body: 'Tell us what matters most to you\nThe roadmap is reviewed every [period]', caption: 'Thank you' }],
    ],
  }),
  T({
    id: 'milestone-tracker', name: 'Milestone tracker', category: 'Project planning', style: 'Professional', theme: 'forest',
    description: 'Each milestone with its date, owner and status in one table.',
    purpose: 'track milestones', audiences: ['management', 'stakeholders'], tags: ['milestones', 'tracker', 'status', 'rag'],
    slides: [
      ['title', { title: '[Project name]', subtitle: 'Milestone tracker · [Date]' }],
      ['title-content', { name: 'Milestones', title: 'Milestones', table: [['Milestone', 'Due', 'Owner', 'Status'], ['[Milestone one]', '[Date]', '[Name]', 'Complete'], ['[Milestone two]', '[Date]', '[Name]', 'On track'], ['[Milestone three]', '[Date]', '[Name]', 'At risk'], ['[Milestone four]', '[Date]', '[Name]', 'Not started']], tableNote: 'Status: Complete, On track, At risk or Late.' }],
      ['title-content', { title: 'Milestones at risk', body: '[Milestone three]: why it is at risk\nWhat we are doing about it\nWhat we need from you' }],
      ['conclusion', { title: 'Next update', body: 'The tracker is updated every [week]', caption: 'Next update: [date]' }],
    ],
  }),
  T({
    id: 'resource-plan', name: 'Resource plan', category: 'Project planning', style: 'Professional', theme: 'clean',
    description: 'Who and what the project needs, when, and where the gaps are.',
    purpose: 'plan people and equipment', audiences: ['management', 'stakeholders'], tags: ['resources', 'staffing', 'capacity', 'equipment'],
    slides: [
      ['title', { title: '[Project name]', subtitle: 'Resource plan' }],
      ['title-content', { name: 'People', title: 'People', table: [['Role', 'Needed', 'Available', 'From'], ['[Role]', '[number]', '[number]', '[Date]'], ['[Role]', '[number]', '[number]', '[Date]'], ['[Role]', '[number]', '[number]', '[Date]']] }],
      ['two-column', { title: 'Equipment and materials', body: 'Have already\n\t[Item]\n\t[Item]', body2: 'Need to order or hire\n\t[Item] by [date]\n\t[Item] by [date]' }],
      ['title-content', { title: 'Gaps and how we will fill them', body: '[Role] short by [number] in [month]: hire, train or move people\n[Item] not available: alternative supplier' }],
      ['conclusion', { title: 'Decisions needed', body: 'Approve extra staff or hire costs\nConfirm priorities if people are shared', caption: 'Thank you' }],
    ],
  }),
  T({
    id: 'responsibility-matrix', name: 'Responsibility matrix', category: 'Project planning', style: 'Minimal', theme: 'mono',
    description: 'Who is responsible, accountable, consulted and informed for each task.',
    purpose: 'agree who does what', audiences: ['employees', 'stakeholders', 'management'], tags: ['raci', 'roles', 'responsibilities', 'ownership'],
    slides: [
      ['title', { title: 'Who does what', subtitle: '[Project name] · Responsibility matrix' }],
      ['title-content', { name: 'RACI', title: 'Responsibilities', table: [['Task', '[Person A]', '[Person B]', '[Person C]', '[Person D]'], ['[Task one]', 'R', 'A', 'C', 'I'], ['[Task two]', 'A', 'R', 'I', 'C'], ['[Task three]', 'C', 'I', 'R', 'A'], ['[Task four]', 'I', 'C', 'A', 'R']], tableNote: 'R does the work · A signs it off · C is asked first · I is kept informed' }],
      ['title-content', { title: 'Rules we agree', body: 'Each task has exactly one A\nA person who is C is asked before a decision, not after\nChanges to this matrix are agreed by [name]' }],
      ['conclusion', { title: 'Please check your rows', body: 'Tell [name] by [date] if anything is wrong', caption: 'Thank you' }],
    ],
  }),
  T({
    id: 'risk-register', name: 'Risk register', category: 'Project planning', style: 'Professional', theme: 'slate',
    description: 'Each risk with its likelihood, impact, owner and what is being done.',
    purpose: 'present project risks', audiences: ['management', 'stakeholders'], tags: ['risk', 'issues', 'mitigation', 'register'],
    slides: [
      ['title', { title: '[Project name]', subtitle: 'Risk register · [Date]' }],
      ['title-content', { name: 'Risks', title: 'Top risks', table: [['Risk', 'Likelihood', 'Impact', 'Owner', 'Action'], ['[Risk one]', 'High', 'High', '[Name]', '[What we are doing]'], ['[Risk two]', 'Medium', 'High', '[Name]', '[What we are doing]'], ['[Risk three]', 'Low', 'Medium', '[Name]', '[What we are doing]']] }],
      ['two-column', { title: 'Changes since last time', body: 'New risks\n\t[Risk]', body2: 'Closed risks\n\t[Risk] and why it closed' }],
      ['conclusion', { title: 'Help needed', body: 'Risks the project cannot manage on its own\nDecisions needed and by when', caption: 'Next review: [date]' }],
    ],
  }),
  T({
    id: 'status-report', name: 'Project status report', category: 'Project planning', style: 'Professional', theme: 'clean',
    description: 'Overall status, progress, issues and decisions in five slides.',
    purpose: 'report project status', audiences: ['management', 'stakeholders', 'customers'], tags: ['status', 'update', 'weekly', 'monthly', 'report'],
    slides: [
      ['title', { title: '[Project name]', subtitle: 'Status report · [Date]' }],
      ['statistics', { title: 'Overall status', stat: '[On track]', subtitle: '[0%]', caption: '[£0]', body: 'Overall', body2: 'Work complete', body3: 'Spent against budget of [£]' }],
      ['two-column', { title: 'Progress', body: 'Done since last report\n\t[Item]\n\t[Item]', body2: 'Planned for next period\n\t[Item]\n\t[Item]' }],
      ['title-content', { title: 'Issues', body: '[Issue]: effect and what we are doing\n[Issue]: effect and what we are doing' }],
      ['conclusion', { title: 'Decisions needed', body: '[Decision] by [date]\n[Decision] by [date]', caption: 'Next report: [date]' }],
    ],
  }),
  T({
    id: 'progress-dashboard', name: 'Progress dashboard', category: 'Project planning', style: 'Bold', theme: 'slate',
    description: 'Big numbers for progress, budget, time and quality on one page.',
    purpose: 'show progress at a glance', audiences: ['management', 'stakeholders'], tags: ['dashboard', 'kpi', 'metrics', 'progress'],
    slides: [
      ['title', { title: '[Project name]', subtitle: 'Progress dashboard · [Date]' }],
      ['statistics', { title: 'Progress', stat: '[0%]', subtitle: '[0]', caption: '[0]', body: 'Work complete', body2: 'Tasks finished this week', body3: 'Tasks overdue' }],
      ['statistics', { title: 'Budget and time', stat: '[£0]', subtitle: '[0%]', caption: '[0 days]', body: 'Spent so far', body2: 'Of the budget used', body3: 'Ahead or behind plan' }],
      ['conclusion', { title: 'What the numbers mean', body: 'The main thing going well\nThe main thing to watch', caption: 'Next update: [date]' }],
    ],
  }),
  T({
    id: 'action-plan', name: 'Action plan', category: 'Project planning', style: 'Minimal', theme: 'forest',
    description: 'A list of actions with owners and dates, agreed after a meeting or review.',
    purpose: 'agree actions', audiences: ['employees', 'management', 'general'], tags: ['actions', 'to do', 'follow-up', 'meeting'],
    slides: [
      ['title', { title: 'Action plan', subtitle: '[Topic] · Agreed on [date]' }],
      ['title-content', { title: 'What we are trying to achieve', body: 'The goal in one sentence\nHow we will know it is done' }],
      ['title-content', { name: 'Actions', title: 'Actions', table: [['Action', 'Owner', 'Due', 'Done'], ['[Action]', '[Name]', '[Date]', ''], ['[Action]', '[Name]', '[Date]', ''], ['[Action]', '[Name]', '[Date]', '']] }],
      ['conclusion', { title: 'How we will follow up', body: 'Owners report back at [meeting]\nOverdue actions are raised with [name]', caption: 'Thank you' }],
    ],
  }),
  T({
    id: 'sprint-plan', name: 'Sprint planning', category: 'Project planning', style: 'Minimal', theme: 'clean',
    description: 'The goal for a short work cycle, what is in it, and how it is checked.',
    purpose: 'plan a sprint', audiences: ['technical', 'employees'], tags: ['sprint', 'agile', 'scrum', 'backlog', 'software'],
    slides: [
      ['title', { title: 'Sprint [number]', subtitle: '[Start date] to [end date]' }],
      ['title-content', { title: 'Sprint goal', body: 'What we will have working at the end, in one sentence' }],
      ['title-content', { name: 'Sprint backlog', title: 'In this sprint', table: [['Item', 'Size', 'Owner'], ['[Item]', '[S/M/L]', '[Name]'], ['[Item]', '[S/M/L]', '[Name]'], ['[Item]', '[S/M/L]', '[Name]']] }],
      ['two-column', { title: 'Not in this sprint', body: 'Moved to later\n\t[Item]', body2: 'Risks\n\t[What could stop us]' }],
      ['conclusion', { title: 'Definition of done', body: 'Tested\nReviewed by a second person\nDocumented', caption: 'Review and demo on [date]' }],
    ],
  }),
  T({
    id: 'implementation-schedule', name: 'Implementation schedule', category: 'Project planning', style: 'Professional', theme: 'ivory',
    description: 'How a new system, process or service will be rolled out, stage by stage.',
    purpose: 'roll out a change', audiences: ['employees', 'stakeholders', 'management'], tags: ['implementation', 'rollout', 'change', 'go live', 'migration'],
    slides: [
      ['title', { title: 'Rolling out [change]', subtitle: 'Implementation schedule' }],
      ['timeline', { title: 'Stages', body: '[Date]\nPrepare', body2: '[Date]\nPilot with one team', body3: '[Date]\nEveryone', caption: '[Date]\nReview' }],
      ['title-content', { name: 'Schedule', title: 'Who changes when', table: [['Team', 'Training', 'Go live'], ['[Team]', '[Date]', '[Date]'], ['[Team]', '[Date]', '[Date]'], ['[Team]', '[Date]', '[Date]']] }],
      ['two-column', { title: 'Support', body: 'Before\n\tTraining sessions\n\tWritten guides', body2: 'After\n\tWho to ask\n\tHow problems are reported' }],
      ['conclusion', { title: 'What we need from you', body: 'Attend your team’s training\nTell us about problems early', caption: 'Questions: [name]' }],
    ],
  }),

  // ───────────────────────── Construction and services ─────────────────────────
  T({
    id: 'renovation-proposal', name: 'Renovation proposal', category: 'Construction and services', style: 'Editorial', theme: 'ivory',
    description: 'Win a kitchen or bathroom job: scope, timeline, price and next steps.',
    purpose: 'win a renovation job', audiences: ['customers'], tags: ['renovation', 'kitchen', 'bathroom', 'builder', 'quote', 'trades'],
    slides: [
      ['title', { title: 'Kitchen and bathroom renovation', subtitle: 'Proposal for 14 Elm Road · Prepared by your company name', notes: 'Introduce yourself and thank the client for their time.' }],
      ['title-content', { title: 'What you asked for', body: 'A modern kitchen with an island and more storage\nA family bathroom with a walk-in shower\nBetter lighting throughout\nWork finished before the end of March' }],
      ['two-column', { title: 'Scope of works', body: 'Kitchen\n\tStrip out and dispose of old units\n\tNew units, quartz worktops and island\n\tUnderfloor heating and LED lighting', body2: 'Bathroom\n\tRemove bath and old tiling\n\tWalk-in shower with low-profile tray\n\tNew sanitaryware and heated towel rail' }],
      ['timeline', { title: 'How the work will run', body: 'Week 1\nStrip out and first fix', body2: 'Weeks 2–3\nPlastering and tiling', body3: 'Weeks 4–5\nFitting kitchen and bathroom', caption: 'Week 6\nFinishing, snagging and handover' }],
      ['statistics', { title: 'Your investment', stat: '£28,400', subtitle: '6 weeks', caption: '2 years', body: 'Fixed price including VAT, materials and waste removal', body2: 'On site, working Monday to Friday, 8am to 5pm', body3: 'Guarantee on all workmanship' }],
      ['image-text', { title: 'Recent work', body: 'Similar kitchen refit in Hove, completed in five weeks\nClient rated the work 5 out of 5\nPhotos and references available on request', notes: 'Replace the picture with a photo of your own finished work.' }],
      ['conclusion', { title: 'Next steps', body: 'Confirm the scope and choose finishes\nPay a 20% deposit to book the start date\nWe order materials and confirm the programme', caption: 'Thank you — call us on 01234 567890 with any questions' }],
    ],
  }),
  T({
    id: 'kitchen-bathroom-design', name: 'Kitchen and bathroom design', category: 'Construction and services', style: 'Editorial', theme: 'ivory',
    description: 'Present a design: the layout, finishes and choices the client needs to make.',
    purpose: 'present a room design', audiences: ['customers'], tags: ['kitchen', 'bathroom', 'design', 'interiors', 'finishes', 'mood board'],
    slides: [
      ['title', { title: 'Your new [kitchen or bathroom]', subtitle: 'Design presentation for [client name]' }],
      ['full-image', { caption: 'The design: [a short description of the look]' }],
      ['image-text', { title: 'The layout', body: 'Where everything goes and why\nHow you will move around the room\nStorage and lighting' }],
      ['three-column', { title: 'Finishes', body: 'Surfaces\n[Worktop or tile choice]', body2: 'Fittings\n[Taps, handles, sanitaryware]', body3: 'Colours\n[Paint and accent colours]' }],
      ['comparison', { title: 'Choices to make', subtitle: 'Option A', caption: 'Option B', body: '[Description]\n[Effect on price]\n[Effect on time]', body2: '[Description]\n[Effect on price]\n[Effect on time]' }],
      ['conclusion', { title: 'Next steps', body: 'Choose your options\nWe confirm the final price\nAgree the start date', caption: '[Your name] · [Phone]' }],
    ],
  }),
  T({
    id: 'electrical-project', name: 'Electrical project', category: 'Construction and services', style: 'Professional', theme: 'clean',
    description: 'Explain electrical works to a client: survey findings, the work, safety and certificates.',
    purpose: 'explain electrical work', audiences: ['customers', 'stakeholders'], tags: ['electrical', 'electrician', 'rewire', 'consumer unit', 'eicr', 'lighting'],
    slides: [
      ['title', { title: 'Electrical works at [address]', subtitle: '[Your company] · [Date]' }],
      ['title-content', { title: 'What we found', body: 'Findings from the survey or inspection\nWhat needs attention now\nWhat can wait' }],
      ['two-column', { title: 'The work', body: 'Essential\n\t[Item]\n\t[Item]', body2: 'Recommended\n\t[Item]\n\t[Item]' }],
      ['timeline', { title: 'On the day', body: 'Arrive\nIsolate the supply', body2: 'Work\n[What happens]', body3: 'Test\nEvery circuit', caption: 'Hand over\nCertificate and explanation' }],
      ['title-content', { title: 'Safety and paperwork', body: 'Power will be off between [times]\nWork is tested and certified on completion\nBuilding Control is notified where required' }],
      ['conclusion', { title: 'Next steps', body: 'Agree the work and price\nBook a date', caption: '[Phone] · [Email]' }],
    ],
  }),
  T({
    id: 'property-improvement', name: 'Property improvement proposal', category: 'Construction and services', style: 'Professional', theme: 'forest',
    description: 'Improvements for a home or building: options, benefits, costs and a plan.',
    purpose: 'propose property improvements', audiences: ['customers', 'stakeholders'], tags: ['property', 'landlord', 'maintenance', 'energy', 'extension', 'refurbishment'],
    slides: [
      ['title', { title: 'Improving [property]', subtitle: 'Proposal · [Date]' }],
      ['image-text', { title: 'The property today', body: 'Condition and age\nWhat works well\nWhat needs improving' }],
      ['three-column', { title: 'Options', body: 'Option 1\n[Improvement] — benefit', body2: 'Option 2\n[Improvement] — benefit', body3: 'Option 3\n[Improvement] — benefit' }],
      ['title-content', { name: 'Costs', title: 'Costs', table: [['Option', 'Cost', 'Time'], ['[Option 1]', '[£ amount]', '[weeks]'], ['[Option 2]', '[£ amount]', '[weeks]'], ['[Option 3]', '[£ amount]', '[weeks]']] }],
      ['conclusion', { title: 'Our recommendation', body: 'The option we suggest and why\nWhat happens next', caption: '[Your name] · [Phone]' }],
    ],
  }),
  T({
    id: 'material-specification', name: 'Material specification', category: 'Construction and services', style: 'Minimal', theme: 'mono',
    description: 'The materials and products chosen for each area, for client sign-off.',
    purpose: 'agree materials', audiences: ['customers', 'technical'], tags: ['materials', 'specification', 'products', 'schedule', 'sign-off'],
    slides: [
      ['title', { title: 'Material specification', subtitle: '[Project name] · Revision [number]' }],
      ['title-content', { name: 'Specification', title: 'Materials by area', table: [['Area', 'Item', 'Product', 'Finish'], ['[Area]', '[Item]', '[Make and range]', '[Colour or finish]'], ['[Area]', '[Item]', '[Make and range]', '[Colour or finish]'], ['[Area]', '[Item]', '[Make and range]', '[Colour or finish]']] }],
      ['image-text', { title: 'Samples', body: 'Photos of the chosen samples\nWhere they can be seen\nLead times' }],
      ['conclusion', { title: 'Sign-off', body: 'Please confirm each line by [date]\nChanges after ordering may add cost and time', caption: 'Signed: ____________  Date: ________' }],
    ],
  }),
  T({
    id: 'client-quotation', name: 'Client quotation', category: 'Construction and services', style: 'Professional', theme: 'clean',
    description: 'A quotation as slides: the work, the price table, terms and how to accept.',
    purpose: 'present a quotation', audiences: ['customers'], tags: ['quote', 'quotation', 'estimate', 'price', 'invoice'],
    slides: [
      ['title', { title: 'Quotation [number]', subtitle: 'For [client name] · Valid until [date]' }],
      ['title-content', { title: 'The work', body: 'A short description of the work\nWhere and when\nWhat is not included' }],
      ['title-content', { name: 'Price', title: 'Price', table: [['Description', 'Qty', 'Unit price', 'Total'], ['[Item]', '[1]', '[£]', '[£]'], ['[Item]', '[1]', '[£]', '[£]'], ['Subtotal', '', '', '[£]'], ['VAT', '', '', '[£]'], ['Total', '', '', '[£]']], tableNote: 'Enter your own prices. For a quotation made in KaiInvoice, use From KaiHub apps instead.' }],
      ['title-content', { title: 'Terms', body: 'Deposit: [amount or percentage]\nPayment terms: [days]\nGuarantee: [period]' }],
      ['conclusion', { title: 'To accept', body: 'Sign and return this quotation\nPay the deposit to book a date', caption: '[Your name] · [Phone] · [Email]' }],
    ],
  }),
  T({
    id: 'before-after', name: 'Before and after', category: 'Construction and services', style: 'Bold', theme: 'slate',
    description: 'Show finished work side by side with how it looked before.',
    purpose: 'show completed work', audiences: ['customers', 'general'], tags: ['before and after', 'photos', 'case study', 'portfolio', 'results'],
    slides: [
      ['title', { title: '[Project name]', subtitle: 'Before and after' }],
      ['comparison', { title: '[Room or area]', subtitle: 'Before', caption: 'After', body: 'What it was like\nThe problems', body2: 'What we did\nThe result' }],
      ['full-image', { caption: 'Before: [short description]' }],
      ['full-image', { caption: 'After: [short description]' }],
      ['quote', { quote: '“[What the client said]”', caption: '— [Client name]' }],
      ['conclusion', { title: 'Your project next?', body: 'Free survey and quotation', caption: '[Phone] · [Website]' }],
    ],
  }),
  T({
    id: 'project-handover', name: 'Project handover', category: 'Construction and services', style: 'Professional', theme: 'forest',
    description: 'Hand over finished work: what was done, how to look after it, guarantees and contacts.',
    purpose: 'hand over finished work', audiences: ['customers', 'stakeholders'], tags: ['handover', 'completion', 'warranty', 'manuals', 'aftercare'],
    slides: [
      ['title', { title: 'Handover: [project name]', subtitle: '[Date]' }],
      ['title-content', { title: 'What was completed', body: '[Item]\n[Item]\n[Item]' }],
      ['two-column', { title: 'Looking after it', body: 'Do\n\t[Care instruction]\n\t[Care instruction]', body2: 'Avoid\n\t[Thing to avoid]\n\t[Thing to avoid]' }],
      ['title-content', { title: 'Documents', body: 'Certificates: [list]\nManuals and warranties: [list]\nWhere copies are kept' }],
      ['conclusion', { title: 'If you need us', body: 'Guarantee: [period]\nHow to report a problem', caption: '[Phone] · [Email]' }],
    ],
  }),
  T({
    id: 'progress-report', name: 'Project progress report', category: 'Construction and services', style: 'Professional', theme: 'clean',
    description: 'Weekly or monthly update for a client or site team.',
    purpose: 'report site progress', audiences: ['customers', 'stakeholders', 'management'], tags: ['progress', 'site', 'construction', 'weekly', 'update'],
    slides: [
      ['title', { title: 'Project progress report', subtitle: 'Riverside apartments · Week 12' }],
      ['statistics', { title: 'This week at a glance', stat: '68%', subtitle: '2 days', caption: '0', body: 'Of the programme complete, against 65% planned', body2: 'Ahead of schedule on the first-floor fit-out', body3: 'Reportable safety incidents this month' }],
      ['two-column', { title: 'Done and next', body: 'Completed\n\tFirst-floor partitions and boarding\n\tElectrical first fix, flats 1–4\n\tRoof membrane signed off', body2: 'Next two weeks\n\tPlastering, flats 1–4\n\tWindow installation, east side\n\tFire-stopping inspection' }],
      ['title-content', { title: 'Risks and issues', body: 'Window delivery moved by one week — work resequenced, no delay to completion\nScaffold adaption needed on the north elevation\nClient decision needed on kitchen finishes by Friday' }],
      ['image-text', { title: 'Site photos', body: 'East elevation, scaffold complete\nFirst-floor corridor, boarding in progress' }],
      ['conclusion', { title: 'Decisions needed', body: 'Approve kitchen finish samples\nConfirm access arrangements for the window delivery', caption: 'Next report: Friday, week 13' }],
    ],
  }),
  T({
    id: 'health-safety', name: 'Health and safety briefing', category: 'Construction and services', style: 'Bold', theme: 'sunrise',
    description: 'A site induction or safety briefing: hazards, rules, emergencies and sign-off.',
    purpose: 'brief people on safety', audiences: ['employees', 'general'], tags: ['health and safety', 'induction', 'toolbox talk', 'site rules', 'ppe', 'risk assessment'],
    slides: [
      ['title', { title: 'Site safety briefing', subtitle: '[Site name] · [Date]' }],
      ['three-column', { title: 'Main hazards on this site', body: '[Hazard]\nHow we control it', body2: '[Hazard]\nHow we control it', body3: '[Hazard]\nHow we control it' }],
      ['title-content', { title: 'Site rules', body: 'Sign in and out every day\nWear [the PPE required] at all times\nReport every accident and near miss' }],
      ['title-content', { title: 'In an emergency', body: 'Assembly point: [where]\nFirst aider: [name]\nFire alarm: [how it sounds]\nNearest hospital: [name]' }],
      ['conclusion', { title: 'Questions and sign-off', body: 'Ask now if anything is unclear\nSign the briefing record before starting work', caption: 'Site manager: [name] · [phone]' }],
    ],
  }),

  // ───────────────────────── Creative ─────────────────────────
  T({
    id: 'modern-editorial', name: 'Modern editorial', category: 'Creative', style: 'Editorial', theme: 'ivory',
    description: 'A magazine-style deck with large pictures, quotations and generous space.',
    purpose: 'tell a story with pictures', audiences: ['general', 'customers', 'partners'], tags: ['editorial', 'magazine', 'feature', 'story', 'brand'],
    slides: [
      ['title', { title: '[A short, striking title]', subtitle: '[A line that sets the scene]' }],
      ['full-image', { caption: 'Chapter one — [a short caption]' }],
      ['quote', { quote: '“[A line that captures the idea]”', caption: '— [Who said it]' }],
      ['image-text', { title: '[Heading]', body: 'A short paragraph that develops the story\nA detail the reader will remember' }],
      ['section', { subtitle: 'Chapter two', title: '[Heading]' }],
      ['full-image', { caption: '[A closing picture and caption]' }],
      ['conclusion', { title: '[Closing thought]', body: '[What you want the reader to do or feel]', caption: '[Name or website]' }],
    ],
  }),
  T({
    id: 'minimalist-deck', name: 'Minimalist deck', category: 'Creative', style: 'Minimal', theme: 'mono',
    description: 'One idea per slide, in black and white, for a calm, confident talk.',
    purpose: 'give a simple, focused talk', audiences: ['general', 'management', 'investors'], tags: ['minimal', 'simple', 'keynote', 'talk', 'black and white'],
    slides: [
      ['title', { title: '[One idea]', subtitle: '[Your name]' }],
      ['section', { subtitle: '01', title: '[The problem]' }],
      ['section', { subtitle: '02', title: '[The idea]' }],
      ['statistics', { title: 'Why it matters', stat: '[0]', subtitle: '[0]', caption: '[0]', body: '[What the number means]', body2: '[What the number means]', body3: '[What the number means]' }],
      ['section', { subtitle: '03', title: '[What we should do]' }],
      ['conclusion', { title: 'Thank you', body: '[Contact]', caption: '' }],
    ],
  }),
  T({
    id: 'portfolio', name: 'Photo portfolio', category: 'Creative', style: 'Minimal', theme: 'mono',
    description: 'Full-picture slides for showing finished work or a photographic portfolio.',
    purpose: 'show a portfolio', audiences: ['customers', 'general'], tags: ['portfolio', 'photography', 'gallery', 'work'],
    slides: [
      ['title', { title: 'Portfolio', subtitle: 'Selected work, 2024–2026' }],
      ['full-image', { caption: 'Project one — a short caption about this picture' }],
      ['full-image', { caption: 'Project two — what was made, where and when' }],
      ['image-text', { title: 'About the work', body: 'The approach behind the projects\nMaterials and techniques\nWho the work was for' }],
      ['full-image', { caption: 'Project three — a closing picture' }],
      ['conclusion', { title: 'Get in touch', body: 'Email: hello@example.com\nPhone: 01234 567890', caption: 'Thank you for looking' }],
    ],
  }),
  T({
    id: 'product-launch', name: 'Product launch', category: 'Creative', style: 'Bold', theme: 'clean',
    description: 'Announce a new product or feature: what it is, who it helps and when it arrives.',
    purpose: 'launch a product', audiences: ['customers', 'employees', 'partners'], tags: ['launch', 'product', 'announcement', 'release', 'technology'],
    slides: [
      ['title', { title: 'Introducing your product', subtitle: 'Launch briefing · Spring release' }],
      ['image-text', { title: 'What it is', body: 'A short description of the product\nThe main job it does for people\nWhere it fits in your range' }],
      ['three-column', { title: 'Key features', body: 'Fast\nOpens and saves in under a second', body2: 'Private\nWorks on the device, no account needed', body3: 'Connected\nShares with the rest of your tools' }],
      ['timeline', { title: 'Roadmap', body: 'Now\nPrivate beta', body2: 'April\nPublic launch', body3: 'June\nTeam features', caption: 'Autumn\nMobile apps' }],
      ['statistics', { title: 'Beta results', stat: '92%', subtitle: '4.7', caption: '3×', body: 'Of testers would recommend it', body2: 'Average rating out of 5', body3: 'Faster than the previous version' }],
      ['conclusion', { title: 'Launch checklist', body: 'Final testing sign-off\nRelease notes and help pages ready\nSupport team briefed', caption: 'Launch day: date to be confirmed' }],
    ],
  }),
  T({
    id: 'technology-briefing', name: 'Technology briefing', category: 'Creative', style: 'Bold', theme: 'slate',
    description: 'A dark, technical deck for explaining a system, an architecture or a change.',
    purpose: 'explain a technical system', audiences: ['technical', 'management'], tags: ['technology', 'software', 'architecture', 'it', 'system', 'security'],
    slides: [
      ['title', { title: '[System or change]', subtitle: 'Technical briefing · [Date]' }],
      ['title-content', { title: 'Why we are doing this', body: 'The current limitation\nWhat it costs us\nWhat we gain' }],
      ['three-column', { title: 'How it works', body: 'Input\n[Where data comes from]', body2: 'Processing\n[What happens to it]', body3: 'Output\n[Where it goes]' }],
      ['comparison', { title: 'Options considered', subtitle: '[Option A]', caption: '[Option B]', body: 'Strengths\nWeaknesses\nCost', body2: 'Strengths\nWeaknesses\nCost' }],
      ['title-content', { title: 'Security and privacy', body: 'What data is stored and where\nWho can reach it\nHow it is protected' }],
      ['conclusion', { title: 'Decision needed', body: 'The option we recommend\nWhat happens if we wait', caption: 'Questions' }],
    ],
  }),
  T({
    id: 'architecture-presentation', name: 'Architectural presentation', category: 'Creative', style: 'Editorial', theme: 'mono',
    description: 'Present a building or space: context, concept, plans, materials and views.',
    purpose: 'present a building design', audiences: ['customers', 'stakeholders', 'general'], tags: ['architecture', 'design', 'planning application', 'interiors', 'building'],
    slides: [
      ['title', { title: '[Project name]', subtitle: '[Location] · Design presentation' }],
      ['full-image', { caption: 'The site today' }],
      ['image-text', { title: 'The concept', body: 'The idea behind the design\nHow it responds to the site\nWhat it will feel like' }],
      ['full-image', { caption: 'Plan: [level or area]' }],
      ['three-column', { title: 'Materials', body: '[Material]\nWhy it was chosen', body2: '[Material]\nWhy it was chosen', body3: '[Material]\nWhy it was chosen' }],
      ['full-image', { caption: 'View: [description]' }],
      ['conclusion', { title: 'Next stages', body: '[Planning, detailed design, tender]', caption: '[Practice name]' }],
    ],
  }),
  T({
    id: 'visual-story', name: 'Visual storytelling', category: 'Creative', style: 'Editorial', theme: 'sunrise',
    description: 'A story in pictures: the beginning, the turning point and the ending.',
    purpose: 'tell a story', audiences: ['general', 'customers', 'employees'], tags: ['story', 'narrative', 'case study', 'journey', 'pictures'],
    slides: [
      ['title', { title: '[The story’s title]', subtitle: '[Who it is about]' }],
      ['full-image', { caption: 'Where it began' }],
      ['image-text', { title: 'The challenge', body: 'What stood in the way\nWhy it mattered' }],
      ['full-image', { caption: 'The turning point' }],
      ['image-text', { title: 'What changed', body: 'What was done\nWho helped' }],
      ['full-image', { caption: 'Where it is now' }],
      ['conclusion', { title: 'What we learned', body: '[The lesson for the audience]', caption: '' }],
    ],
  }),
  T({
    id: 'infographic', name: 'Infographic presentation', category: 'Creative', style: 'Bold', theme: 'forest',
    description: 'Facts and figures made visual: big numbers, steps and comparisons.',
    purpose: 'explain facts and figures', audiences: ['general', 'stakeholders', 'students'], tags: ['infographic', 'data', 'statistics', 'facts', 'visual'],
    slides: [
      ['title', { title: '[Topic] in numbers', subtitle: '[Source and date of the figures]' }],
      ['statistics', { title: 'The big picture', stat: '[0]', subtitle: '[0%]', caption: '[0]', body: '[What it measures]', body2: '[What it measures]', body3: '[What it measures]' }],
      ['timeline', { title: 'How it happens', body: 'Step 1\n[Description]', body2: 'Step 2\n[Description]', body3: 'Step 3\n[Description]', caption: 'Step 4\n[Description]' }],
      ['comparison', { title: 'Then and now', subtitle: '[Year]', caption: '[Year]', body: '[Fact]\n[Fact]', body2: '[Fact]\n[Fact]' }],
      ['conclusion', { title: 'Sources', body: '[Where each figure comes from]', caption: 'Check every figure against its source before presenting' }],
    ],
  }),
  T({
    id: 'creative-business', name: 'Creative business presentation', category: 'Creative', style: 'Friendly', theme: 'sunrise',
    description: 'A warm, picture-led deck for a studio, shop or small creative business.',
    purpose: 'present a creative business', audiences: ['customers', 'partners', 'general'], tags: ['studio', 'shop', 'small business', 'brand', 'creative'],
    slides: [
      ['title', { title: '[Business name]', subtitle: '[What you make or do]' }],
      ['image-text', { title: 'Our story', body: 'How the business started\nWhat makes it different' }],
      ['three-column', { title: 'What we offer', body: '[Product or service]\nA short description', body2: '[Product or service]\nA short description', body3: '[Product or service]\nA short description' }],
      ['full-image', { caption: '[A picture of your work]' }],
      ['quote', { quote: '“[A real customer quotation]”', caption: '— [Customer name]' }],
      ['conclusion', { title: 'Find us', body: '[Address]\n[Website]\n[Social media]', caption: 'Thank you' }],
    ],
  }),

  // ───────────────────────── Education ─────────────────────────
  T({
    id: 'lesson', name: 'Lesson', category: 'Education', style: 'Friendly', theme: 'forest',
    description: 'A classroom lesson: objectives, starter, teaching, activity and plenary.',
    purpose: 'teach a lesson', audiences: ['students'], tags: ['lesson', 'school', 'teacher', 'classroom', 'learning objectives'],
    slides: [
      ['title', { title: '[Lesson title]', subtitle: '[Subject] · [Year group]' }],
      ['title-content', { title: 'Today we will', body: 'Learn [first objective]\nPractise [second objective]\nBe able to [third objective]' }],
      ['title-content', { title: 'Starter', body: 'A short question or puzzle to get everyone thinking\n[3 minutes]' }],
      ['image-text', { title: '[Main idea]', body: 'Explain the idea in simple steps\nGive a worked example' }],
      ['title-content', { title: 'Your turn', body: 'The activity\nWorking alone, in pairs or groups\n[Time]' }],
      ['conclusion', { title: 'What did we learn?', body: 'One thing you learned\nOne question you still have', caption: 'Homework: [task] · Due [date]' }],
    ],
  }),
  T({
    id: 'training-session', name: 'Training session', category: 'Education', style: 'Friendly', theme: 'forest',
    description: 'A workshop or lesson with objectives, content, an activity and a recap.',
    purpose: 'train people', audiences: ['employees', 'students'], tags: ['training', 'toolbox talk', 'safety', 'course', 'staff'],
    slides: [
      ['title', { title: 'Working safely at height', subtitle: 'Toolbox talk · 30 minutes' }],
      ['title-content', { title: 'By the end of this session you will', body: 'Know when a task counts as working at height\nChoose the right access equipment\nCheck ladders and towers before use\nKnow what to do if something goes wrong' }],
      ['section', { subtitle: 'Part 1', title: 'Planning the job' }],
      ['three-column', { title: 'Avoid, prevent, protect', body: 'Avoid\nDo the work from the ground where you can', body2: 'Prevent\nUse a tower or platform with guard rails', body3: 'Protect\nUse nets or harnesses when a fall cannot be prevented' }],
      ['quote', { quote: '“Most falls from height happen on jobs that were expected to take only a few minutes.”', caption: '— Common finding in accident investigations' }],
      ['title-content', { title: 'Activity: spot the hazards', body: 'Look at the photo in pairs\nList every hazard you can see\nAgree the one change that would help most\nShare with the group in five minutes' }],
      ['conclusion', { title: 'Recap', body: 'Plan first: avoid, prevent, protect\nCheck equipment every time\nStop and ask if you are unsure', caption: 'Questions? Sign the attendance sheet before you leave' }],
    ],
  }),
  T({
    id: 'research-presentation', name: 'Research presentation', category: 'Education', style: 'Professional', theme: 'clean',
    description: 'Question, method, findings, limitations and conclusions, with sources.',
    purpose: 'present research findings', audiences: ['students', 'technical', 'stakeholders'], tags: ['research', 'findings', 'study', 'dissertation', 'data'],
    slides: [
      ['title', { title: '[Research title]', subtitle: '[Your name] · [Institution or organisation]' }],
      ['title-content', { title: 'The question', body: 'What we wanted to find out\nWhy it matters' }],
      ['title-content', { title: 'Method', body: 'Who or what was studied\nHow information was gathered\nHow it was analysed' }],
      ['statistics', { title: 'Main findings', stat: '[0]', subtitle: '[0%]', caption: '[0]', body: '[Finding]', body2: '[Finding]', body3: '[Finding]' }],
      ['two-column', { title: 'What it means', body: 'Conclusions\n\t[Conclusion]', body2: 'Limitations\n\t[What the study could not show]' }],
      ['conclusion', { title: 'References', body: '[Author, year, title]\n[Author, year, title]', caption: 'Questions welcome' }],
    ],
  }),
  T({
    id: 'workshop', name: 'Workshop', category: 'Education', style: 'Friendly', theme: 'sunrise',
    description: 'An interactive session with an agenda, group exercises and agreed outcomes.',
    purpose: 'run a workshop', audiences: ['employees', 'stakeholders', 'general'], tags: ['workshop', 'facilitation', 'brainstorm', 'group', 'interactive'],
    slides: [
      ['title', { title: '[Workshop title]', subtitle: '[Date] · [Facilitator]' }],
      ['timeline', { title: 'Agenda', body: '[Time]\nWelcome', body2: '[Time]\nExercise 1', body3: '[Time]\nExercise 2', caption: '[Time]\nAgree actions' }],
      ['title-content', { title: 'Ground rules', body: 'One conversation at a time\nEvery idea is welcome\nPhones away' }],
      ['title-content', { title: 'Exercise 1: [name]', body: 'What to do\nIn groups of [number]\n[Minutes]' }],
      ['title-content', { title: 'Exercise 2: [name]', body: 'What to do\nIn groups of [number]\n[Minutes]' }],
      ['conclusion', { title: 'What we agreed', body: '[Outcome]\n[Outcome]', caption: 'Notes will be shared by [date]' }],
    ],
  }),
  T({
    id: 'course-module', name: 'Course module', category: 'Education', style: 'Professional', theme: 'clean',
    description: 'One module of a course: outcomes, topics, a check and further reading.',
    purpose: 'teach a course module', audiences: ['students', 'employees'], tags: ['course', 'module', 'e-learning', 'curriculum', 'unit'],
    slides: [
      ['title', { title: 'Module [number]: [title]', subtitle: '[Course name]' }],
      ['title-content', { title: 'Learning outcomes', body: 'By the end of this module you will be able to:\n[Outcome]\n[Outcome]\n[Outcome]' }],
      ['section', { subtitle: 'Topic 1', title: '[Topic]' }],
      ['image-text', { title: '[Key idea]', body: 'Explanation\nExample' }],
      ['section', { subtitle: 'Topic 2', title: '[Topic]' }],
      ['title-content', { title: 'Check your understanding', body: '[Question 1]\n[Question 2]\n[Question 3]' }],
      ['conclusion', { title: 'Further reading', body: '[Book, article or website]', caption: 'Next: Module [number]' }],
    ],
  }),
  T({
    id: 'academic-presentation', name: 'Academic presentation', category: 'Education', style: 'Editorial', theme: 'ivory',
    description: 'A conference or seminar talk: background, argument, evidence and discussion.',
    purpose: 'present at a seminar or conference', audiences: ['students', 'technical'], tags: ['academic', 'conference', 'seminar', 'thesis', 'university'],
    slides: [
      ['title', { title: '[Paper title]', subtitle: '[Author] · [Institution] · [Conference]' }],
      ['title-content', { title: 'Background', body: 'What is already known\nThe gap this work addresses' }],
      ['quote', { quote: '“[The central argument or hypothesis]”', caption: 'Our argument' }],
      ['two-column', { title: 'Evidence', body: '[Evidence one]\n\t[Detail]', body2: '[Evidence two]\n\t[Detail]' }],
      ['title-content', { title: 'Discussion', body: 'How this fits with earlier work\nOpen questions' }],
      ['conclusion', { title: 'References', body: '[Reference]\n[Reference]', caption: '[Email] · Questions welcome' }],
    ],
  }),
  T({
    id: 'knowledge-sharing', name: 'Knowledge-sharing session', category: 'Education', style: 'Minimal', theme: 'clean',
    description: 'Share what you learned with colleagues: the topic, tips and where to find more.',
    purpose: 'share knowledge with a team', audiences: ['employees', 'technical'], tags: ['lunch and learn', 'knowledge', 'lessons learned', 'tips', 'team'],
    slides: [
      ['title', { title: '[Topic]', subtitle: 'Lunch and learn · [Your name]' }],
      ['title-content', { title: 'Why this matters to us', body: 'Where it comes up in our work\nWhat it could save us' }],
      ['three-column', { title: 'Three things I learned', body: '[Lesson]\nA short explanation', body2: '[Lesson]\nA short explanation', body3: '[Lesson]\nA short explanation' }],
      ['title-content', { title: 'Try it this week', body: 'One small thing to try\nHow to tell if it helps' }],
      ['conclusion', { title: 'Find out more', body: '[Link or document]\n[Who to ask]', caption: 'Thank you' }],
    ],
  }),

  // ───────────────────────── Personal and community ─────────────────────────
  T({
    id: 'charity-fundraiser', name: 'Charity fundraiser', category: 'Personal and community', style: 'Friendly', theme: 'sunrise',
    description: 'Ask for support for a cause: the need, the plan, what money achieves and how to give.',
    purpose: 'raise money for a cause', audiences: ['general', 'stakeholders'], tags: ['charity', 'fundraising', 'donation', 'appeal', 'volunteer'],
    slides: [
      ['title', { title: '[Appeal name]', subtitle: '[Charity or group name]' }],
      ['full-image', { caption: '[A picture that shows the need]' }],
      ['title-content', { title: 'Why we need your help', body: 'The problem\nWho it affects\nWhat happens without help' }],
      ['statistics', { title: 'What your money does', stat: '[£0]', subtitle: '[£0]', caption: '[£0]', body: '[What it pays for]', body2: '[What it pays for]', body3: '[What it pays for]' }],
      ['title-content', { title: 'How to help', body: 'Donate: [how]\nVolunteer: [how]\nShare: [how]' }],
      ['conclusion', { title: 'Thank you', body: '[Target] by [date]', caption: '[Website] · [Registered charity number if you have one]' }],
    ],
  }),
  T({
    id: 'community-event', name: 'Community event', category: 'Personal and community', style: 'Friendly', theme: 'forest',
    description: 'Plan or promote a local event: what, where, when, the programme and how to join in.',
    purpose: 'plan or promote an event', audiences: ['general'], tags: ['event', 'community', 'festival', 'fair', 'open day', 'club'],
    slides: [
      ['title', { title: '[Event name]', subtitle: '[Date] · [Place]' }],
      ['image-text', { title: 'What is happening', body: 'A short description of the event\nWho it is for' }],
      ['timeline', { title: 'Programme', body: '[Time]\n[Activity]', body2: '[Time]\n[Activity]', body3: '[Time]\n[Activity]', caption: '[Time]\n[Activity]' }],
      ['three-column', { title: 'Good to know', body: 'Getting there\n[Parking, buses]', body2: 'Cost\n[Free or price]', body3: 'Accessibility\n[Step-free access, toilets]' }],
      ['conclusion', { title: 'Get involved', body: 'Volunteer, run a stall or sponsor\nContact [name]', caption: '[Website or social media]' }],
    ],
  }),
  T({
    id: 'club-agm', name: 'Club or society AGM', category: 'Personal and community', style: 'Professional', theme: 'clean',
    description: 'An annual general meeting: the year, accounts, elections and plans.',
    purpose: 'run an annual meeting', audiences: ['stakeholders', 'general'], tags: ['agm', 'club', 'society', 'committee', 'members', 'residents'],
    slides: [
      ['title', { title: '[Club name] AGM', subtitle: '[Date]' }],
      ['title-content', { title: 'Agenda', body: 'Welcome and apologies\nMinutes of last year’s meeting\nChair’s report\nAccounts\nElection of officers\nAny other business' }],
      ['title-content', { title: 'Chair’s report', body: 'Highlights of the year\nThanks to volunteers' }],
      ['title-content', { name: 'Accounts', title: 'Accounts', table: [['', 'This year', 'Last year'], ['Income', '[£]', '[£]'], ['Spending', '[£]', '[£]'], ['Balance', '[£]', '[£]']], tableNote: 'From the treasurer’s accounts.' }],
      ['title-content', { title: 'Election of officers', body: 'Chair: [nominee]\nTreasurer: [nominee]\nSecretary: [nominee]' }],
      ['conclusion', { title: 'Any other business', body: '[Item]', caption: 'Thank you for coming' }],
    ],
  }),
  T({
    id: 'celebration', name: 'Wedding or celebration', category: 'Personal and community', style: 'Editorial', theme: 'ivory',
    description: 'Photos and words for a wedding, anniversary, birthday or retirement.',
    purpose: 'celebrate a special occasion', audiences: ['general'], tags: ['wedding', 'birthday', 'anniversary', 'retirement', 'party', 'memories'],
    slides: [
      ['title', { title: '[Names or occasion]', subtitle: '[Date]' }],
      ['full-image', { caption: '[A favourite photo]' }],
      ['quote', { quote: '“[A favourite saying or message]”', caption: '— [From]' }],
      ['timeline', { title: 'Through the years', body: '[Year]\n[Memory]', body2: '[Year]\n[Memory]', body3: '[Year]\n[Memory]', caption: '[Year]\n[Memory]' }],
      ['full-image', { caption: '[Another photo]' }],
      ['conclusion', { title: 'Thank you for celebrating with us', body: '', caption: '' }],
    ],
  }),
  T({
    id: 'travel-recap', name: 'Travel recap', category: 'Personal and community', style: 'Editorial', theme: 'sunrise',
    description: 'Share a trip with family or friends: route, highlights, photos and tips.',
    purpose: 'share a trip', audiences: ['general'], tags: ['travel', 'holiday', 'trip', 'photos', 'journey'],
    slides: [
      ['title', { title: '[Destination]', subtitle: '[Dates]' }],
      ['timeline', { title: 'The route', body: '[Day 1]\n[Place]', body2: '[Day 3]\n[Place]', body3: '[Day 5]\n[Place]', caption: '[Day 7]\n[Place]' }],
      ['full-image', { caption: '[Highlight]' }],
      ['full-image', { caption: '[Highlight]' }],
      ['three-column', { title: 'Tips if you go', body: 'Getting around\n[Tip]', body2: 'Where to eat\n[Tip]', body3: 'Do not miss\n[Tip]' }],
      ['conclusion', { title: 'Next time', body: '[Where you would go next]', caption: '' }],
    ],
  }),
  T({
    id: 'personal-goals', name: 'Personal goals and budget', category: 'Personal and community', style: 'Minimal', theme: 'clean',
    description: 'Plan a year: goals, a simple budget, habits and how you will check progress.',
    purpose: 'plan personal goals', audiences: ['general'], tags: ['goals', 'budget', 'planning', 'new year', 'family', 'savings'],
    slides: [
      ['title', { title: 'My plan for [year]', subtitle: '' }],
      ['three-column', { title: 'Goals', body: 'Health\n[Goal]', body2: 'Money\n[Goal]', body3: 'Learning\n[Goal]' }],
      ['title-content', { name: 'Budget', title: 'Monthly budget', table: [['', 'Amount'], ['Income', '[£]'], ['Bills', '[£]'], ['Food', '[£]'], ['Savings', '[£]'], ['Left over', '[£]']] }],
      ['title-content', { title: 'Habits', body: '[Daily habit]\n[Weekly habit]' }],
      ['conclusion', { title: 'Check-ins', body: 'Review progress on the first of each month', caption: '' }],
    ],
  }),
  T({
    id: 'job-interview', name: 'Job interview presentation', category: 'Personal and community', style: 'Professional', theme: 'slate',
    description: 'The short presentation many interviews ask for: you, the task and your first 90 days.',
    purpose: 'present at a job interview', audiences: ['management'], tags: ['interview', 'job', 'career', 'cv', '90 days'],
    slides: [
      ['title', { title: '[The question you were asked]', subtitle: '[Your name] · Interview for [role]' }],
      ['title-content', { title: 'About me', body: 'Current or last role\nTwo achievements that matter for this job\nWhy this role' }],
      ['title-content', { title: 'My answer', body: 'The main point\nHow I would approach it\nAn example from my experience' }],
      ['timeline', { title: 'My first 90 days', body: '30 days\nListen and learn', body2: '60 days\nFirst improvements', body3: '90 days\nDeliver [result]', caption: 'Ongoing\nReview with you' }],
      ['conclusion', { title: 'Thank you', body: 'Questions welcome', caption: '[Email] · [Phone]' }],
    ],
  }),
  T({
    id: 'school-parents', name: 'School information evening', category: 'Personal and community', style: 'Friendly', theme: 'forest',
    description: 'For parents and carers: the year ahead, key dates, how to help and who to contact.',
    purpose: 'inform parents and carers', audiences: ['general', 'stakeholders'], tags: ['school', 'parents', 'carers', 'information evening', 'term'],
    slides: [
      ['title', { title: 'Welcome to [year group or class]', subtitle: '[School name] · [Date]' }],
      ['three-column', { title: 'This year', body: 'Topics\n[What children will learn]', body2: 'Trips\n[Planned visits]', body3: 'Assessments\n[When and how]' }],
      ['title-content', { title: 'Key dates', body: '[Date]: [event]\n[Date]: [event]\n[Date]: [event]' }],
      ['title-content', { title: 'How you can help at home', body: 'Reading together\n[Homework routine]\n[Other ways to help]' }],
      ['conclusion', { title: 'Contacts', body: 'Class teacher: [name]\nOffice: [phone or email]', caption: 'Thank you for coming' }],
    ],
  }),
];
