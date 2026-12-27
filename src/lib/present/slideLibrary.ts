/**
 * Ready-made slides that can be added to any presentation. They are drawn with the layouts, in the
 * presentation's own theme, size and master items, so they match the slides already there.
 */
import type { Fill } from './templateCatalogue';

export interface LibrarySlide { id: string; name: string; group: 'Openings' | 'Story' | 'Evidence' | 'Plans' | 'People' | 'Closings'; hint: string; layout: string; fill: Fill }

export const SLIDE_LIBRARY: LibrarySlide[] = [
  { id: 'title', name: 'Title slide', group: 'Openings', hint: 'The name of the talk and who is giving it', layout: 'title', fill: { title: '[Presentation title]', subtitle: '[Your name] · [Date]' } },
  { id: 'agenda', name: 'Agenda', group: 'Openings', hint: 'What the talk covers, in order', layout: 'title-content', fill: { title: 'Agenda', body: '[Topic one]\n[Topic two]\n[Topic three]\nQuestions' } },
  { id: 'executive-summary', name: 'Executive summary', group: 'Openings', hint: 'The whole message on one slide', layout: 'title-content', fill: { title: 'Summary', body: 'The situation in one line\nWhat we recommend\nWhat it will cost and achieve\nThe decision needed' } },
  { id: 'section', name: 'Section divider', group: 'Openings', hint: 'Starts a new part of the talk', layout: 'section', fill: { subtitle: 'Part [number]', title: '[Section name]' } },
  { id: 'problem', name: 'Problem statement', group: 'Story', hint: 'The problem and why it matters', layout: 'title-content', fill: { title: 'The problem', body: 'What is going wrong\nWho it affects\nWhat it costs today' } },
  { id: 'solution', name: 'Solution', group: 'Story', hint: 'Your answer, beside a picture', layout: 'image-text', fill: { title: 'Our solution', body: 'What we propose\nHow it solves the problem\nWhat changes first' } },
  { id: 'comparison', name: 'Comparison', group: 'Story', hint: 'Two options side by side', layout: 'comparison', fill: { title: 'Comparing the options', subtitle: '[Option A]', caption: '[Option B]', body: '[Strength]\n[Weakness]\n[Cost]', body2: '[Strength]\n[Weakness]\n[Cost]' } },
  { id: 'case-study', name: 'Case study', group: 'Evidence', hint: 'A real example: challenge, action, result', layout: 'three-column', fill: { title: 'Case study: [client or project]', body: 'Challenge\n[What they faced]', body2: 'What we did\n[The work]', body3: 'Result\n[What changed]' } },
  { id: 'testimonial', name: 'Testimonial', group: 'Evidence', hint: 'A quotation from a customer', layout: 'quote', fill: { quote: '“[What the customer said]”', caption: '— [Name, company]' } },
  { id: 'statistics', name: 'Statistics', group: 'Evidence', hint: 'Three big numbers with what they mean', layout: 'statistics', fill: { title: '[Heading]', stat: '[0]', subtitle: '[0]', caption: '[0]', body: '[What it means]', body2: '[What it means]', body3: '[What it means]' } },
  { id: 'kpi-dashboard', name: 'KPI dashboard', group: 'Evidence', hint: 'Measures against their targets', layout: 'title-content', fill: { title: 'Key measures', table: [['Measure', 'Target', 'Actual', 'Trend'], ['[Measure]', '[0]', '[0]', '[Up/Down]'], ['[Measure]', '[0]', '[0]', '[Up/Down]'], ['[Measure]', '[0]', '[0]', '[Up/Down]']] } },
  { id: 'financial-summary', name: 'Financial summary', group: 'Evidence', hint: 'Income, costs and the result', layout: 'title-content', fill: { title: 'Financial summary', table: [['', 'Amount'], ['Income', '[£]'], ['Costs', '[£]'], ['Result', '[£]']], tableNote: 'Enter your own figures.' } },
  { id: 'table', name: 'Table', group: 'Evidence', hint: 'An editable table', layout: 'title-content', fill: { title: '[Heading]', table: [['[Heading]', '[Heading]', '[Heading]'], ['', '', ''], ['', '', '']] } },
  { id: 'timeline', name: 'Timeline', group: 'Plans', hint: 'Four steps along a line', layout: 'timeline', fill: { title: 'Timeline', body: '[Date]\n[Step]', body2: '[Date]\n[Step]', body3: '[Date]\n[Step]', caption: '[Date]\n[Step]' } },
  { id: 'milestones', name: 'Milestones', group: 'Plans', hint: 'Milestones with dates and status', layout: 'title-content', fill: { title: 'Milestones', table: [['Milestone', 'Due', 'Status'], ['[Milestone]', '[Date]', '[Status]'], ['[Milestone]', '[Date]', '[Status]'], ['[Milestone]', '[Date]', '[Status]']] } },
  { id: 'roadmap', name: 'Roadmap', group: 'Plans', hint: 'Now, next and later', layout: 'three-column', fill: { title: 'Roadmap', body: 'Now\n[What is in progress]', body2: 'Next\n[What comes after]', body3: 'Later\n[Ideas for later]' } },
  { id: 'team', name: 'Team profiles', group: 'People', hint: 'Three people and their roles', layout: 'three-column', fill: { title: 'The team', body: '[Name]\n[Role and experience]', body2: '[Name]\n[Role and experience]', body3: '[Name]\n[Role and experience]' } },
  { id: 'conclusion', name: 'Conclusion', group: 'Closings', hint: 'Key points and a closing line', layout: 'conclusion', fill: { title: 'In summary', body: '[Key point]\n[Key point]\n[Key point]', caption: 'Thank you — questions welcome' } },
  { id: 'call-to-action', name: 'Call to action', group: 'Closings', hint: 'What you want the audience to do next', layout: 'conclusion', fill: { title: 'Next steps', body: '[What to do]\n[By when]\n[Who to contact]', caption: '[Phone] · [Email]' } },
];
