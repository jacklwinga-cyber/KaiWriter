/**
 * Story Studio: plan the message before the slides.
 *
 * A story is who the talk is for, what it should achieve and a storyboard of cards in order. A
 * blueprint gives the usual storyline for a kind of talk (a customer pitch is not a training
 * session), and the audience adapts it: how many points a slide carries, how much to explain and
 * how long each slide takes. Everything here runs on this device, without AI.
 *
 * Nothing is invented. The person's own answers (key message, what the audience should do, their
 * evidence) are used where they belong; everything else is a [bracketed] placeholder that the
 * story check and the slide review list until it is replaced.
 */
import { blankSlide, clean, MAX_OUTLINE_SLIDES, type Outline, type OutlineKind, type OutlineSlide, type Purpose } from './outline';

// ---- Audiences ------------------------------------------------------------------------------------

export type Knowledge = 'new' | 'some' | 'expert';
export const KNOWLEDGE: Array<{ id: Knowledge; label: string }> = [
  { id: 'new', label: 'New to the subject' }, { id: 'some', label: 'Knows the basics' }, { id: 'expert', label: 'Knows it well' },
];

export interface AudienceProfile {
  id: string;
  label: string;
  /** What this audience usually wants from a talk, shown as a hint. */
  expects: string;
  knows: Knowledge;
  /** The most points a slide should carry for them. */
  maxPoints: number;
  /** About how long each slide takes to present, in seconds. */
  secondsPerSlide: number;
  /** Speaker-note advice for this audience. */
  tip: string;
}

export const AUDIENCES: AudienceProfile[] = [
  { id: 'customers', label: 'Customers', knows: 'new', maxPoints: 4, secondsPerSlide: 75, expects: 'What it means for them, what it costs and what happens next', tip: 'Speak about their needs first and your company second. Use plain words, not trade terms.' },
  { id: 'investors', label: 'Investors', knows: 'some', maxPoints: 3, secondsPerSlide: 60, expects: 'The opportunity, the evidence, the numbers and what you are asking for', tip: 'Lead with the opportunity and back every claim with a figure you can show the source of.' },
  { id: 'employees', label: 'Employees', knows: 'some', maxPoints: 4, secondsPerSlide: 75, expects: 'What is changing, why, and what it means for their work', tip: 'Be clear about what changes for them and who to ask.' },
  { id: 'management', label: 'Management team', knows: 'some', maxPoints: 3, secondsPerSlide: 60, expects: 'The decision needed, the options, the cost and the risk', tip: 'Put the recommendation and the decision you need near the start.' },
  { id: 'stakeholders', label: 'Project stakeholders', knows: 'some', maxPoints: 4, secondsPerSlide: 75, expects: 'Progress, dates, risks and what is needed from them', tip: 'Say plainly what is on track, what is late and what you need from them.' },
  { id: 'students', label: 'Students', knows: 'new', maxPoints: 4, secondsPerSlide: 90, expects: 'Clear explanations, examples and a summary to remember', tip: 'Explain each new term the first time you use it, and give an example.' },
  { id: 'technical', label: 'Technical professionals', knows: 'expert', maxPoints: 6, secondsPerSlide: 90, expects: 'Accurate detail, methods, measurements and limits', tip: 'Give exact figures and units, and say where the method has limits.' },
  { id: 'partners', label: 'Business partners', knows: 'some', maxPoints: 4, secondsPerSlide: 75, expects: 'What each side brings, what each side gains and how you will work together', tip: 'Show what is in it for them as well as for you.' },
  { id: 'general', label: 'General audience', knows: 'new', maxPoints: 4, secondsPerSlide: 75, expects: 'A clear story without jargon', tip: 'Keep to one idea per slide and avoid abbreviations.' },
];
export const audienceById = (id: string) => AUDIENCES.find((a) => a.id === id) ?? AUDIENCES[AUDIENCES.length - 1];

// ---- Blueprints -----------------------------------------------------------------------------------

export type SectionNeed = 'evidence' | 'figures' | 'dates' | 'people' | 'action';
export interface BlueprintSection {
  role: string;
  title: string;
  kind: OutlineKind;
  /** The question this section answers, shown on its card. */
  ask: string;
  points: string[];
  /** What the section needs before it is ready, checked by the story check. */
  needs?: SectionNeed;
}
export interface Blueprint { id: string; label: string; group: string; purpose: Purpose; hint: string; sections: BlueprintSection[] }

const S = (role: string, title: string, kind: OutlineKind, ask: string, points: string[], needs?: SectionNeed): BlueprintSection => ({ role, title, kind, ask, points, ...(needs ? { needs } : {}) });
const OPEN = S('opening', 'Opening', 'title', 'Who are you, and what is this about?', []);
const CLOSE = (title = 'Next steps') => S('close', title, 'conclusion', 'What should the audience do now?', ['[What happens next]', '[Who to contact]'], 'action');

export const BLUEPRINTS: Blueprint[] = [
  { id: 'story', label: 'General story', group: 'General', purpose: 'general', hint: 'The classic eight-part storyline for any subject', sections: [
    OPEN,
    S('context', 'Context and background', 'content', 'What does the audience need to know first?', ['[Where things stand]', '[Why it matters now]']),
    S('problem', 'The problem or opportunity', 'content', 'What problem are we addressing, and why should they care?', ['[The problem in one line]', '[Who it affects]']),
    S('evidence', 'What the evidence shows', 'statistics', 'What evidence supports the message?', ['[Figure]', '[Figure]', '[Figure]'], 'evidence'),
    S('solution', 'The proposed solution', 'content', 'What do we propose?', ['[The solution in one line]', '[How it works]']),
    S('benefits', 'Benefits and outcomes', 'columns', 'What will be better afterwards?', ['[Benefit]', '[Benefit]', '[Benefit]']),
    S('plan', 'How we get there', 'timeline', 'What are the steps?', ['[Step 1]', '[Step 2]', '[Step 3]'], 'dates'),
    CLOSE('Conclusion and next steps'),
  ] },
  { id: 'customer-pitch', label: 'Customer pitch', group: 'Sales and clients', purpose: 'sales', hint: 'Win a customer: their needs, your answer, the price, the next step', sections: [
    OPEN,
    S('needs', 'What you need', 'content', 'What does the customer want to achieve?', ['[Their goal]', '[What matters most to them]']),
    S('challenges', 'Where things stand today', 'content', 'What is getting in their way?', ['[Challenge]', '[Challenge]']),
    S('solution', 'How we would help', 'content', 'What do we offer them?', ['[What we would do]', '[How it solves the challenge]']),
    S('benefits', 'What you gain', 'columns', 'What will be better for them?', ['[Benefit]', '[Benefit]', '[Benefit]']),
    S('evidence', 'Work we have done', 'quote', 'What proves we can do it?', [], 'evidence'),
    S('price', 'Price', 'table', 'What does it cost, exactly?', [], 'figures'),
    S('timeline', 'Timeline', 'timeline', 'When would it happen?', ['[Start]', '[Main work]', '[Finish]'], 'dates'),
    CLOSE(),
  ] },
  { id: 'client-proposal', label: 'Client proposal', group: 'Sales and clients', purpose: 'proposal', hint: 'A formal proposal: brief, approach, scope, price and terms', sections: [
    OPEN,
    S('brief', 'Your brief', 'content', 'What did the client ask for?', ['[What you asked for]', '[What success looks like]']),
    S('approach', 'Our approach', 'content', 'How would we do it?', ['[Approach]', '[Why this approach]']),
    S('scope', 'Scope of work', 'content', 'What is included, and what is not?', ['[Included]', '[Included]', '[Not included]']),
    S('timeline', 'Programme', 'timeline', 'What happens when?', ['[Stage 1]', '[Stage 2]', '[Stage 3]'], 'dates'),
    S('price', 'Investment', 'table', 'What does it cost, exactly?', [], 'figures'),
    S('why', 'Why choose us', 'columns', 'Why us rather than someone else?', ['[Reason]', '[Reason]', '[Reason]'], 'evidence'),
    CLOSE(),
  ] },
  { id: 'product-demo', label: 'Product demonstration', group: 'Sales and clients', purpose: 'sales', hint: 'Show a product working, feature by feature', sections: [
    OPEN,
    S('problem', 'The problem it solves', 'content', 'What job does the product do?', ['[The problem]']),
    S('overview', 'Meet the product', 'picture', 'What is it?', ['[What it is in one line]']),
    S('features', 'How it works', 'columns', 'What are the main features?', ['[Feature]', '[Feature]', '[Feature]']),
    S('demo', 'See it in action', 'picture', 'What will you show live?', ['[What you will show]']),
    S('evidence', 'Results', 'statistics', 'What results can you show?', ['[Figure]', '[Figure]'], 'evidence'),
    S('price', 'Plans and pricing', 'table', 'What does it cost?', [], 'figures'),
    CLOSE('Try it'),
  ] },
  { id: 'marketing', label: 'Marketing campaign', group: 'Sales and clients', purpose: 'sales', hint: 'Plan or report on a campaign: goal, audience, message, channels, results', sections: [
    OPEN,
    S('goal', 'Campaign goal', 'content', 'What should the campaign achieve?', ['[Goal]', '[How we will measure it]']),
    S('audience', 'Who we are talking to', 'content', 'Who is the campaign for?', ['[Audience]']),
    S('message', 'The message', 'quote', 'What one thing should people remember?', []),
    S('channels', 'Channels', 'columns', 'Where will people see it?', ['[Channel]', '[Channel]', '[Channel]']),
    S('timeline', 'Timeline', 'timeline', 'When does it run?', ['[Launch]', '[Main push]', '[Review]'], 'dates'),
    S('budget', 'Budget', 'table', 'What does it cost?', [], 'figures'),
    S('results', 'Measuring results', 'statistics', 'How will we know it worked?', ['[Measure]', '[Measure]'], 'evidence'),
    CLOSE(),
  ] },
  { id: 'project-plan', label: 'Project plan', group: 'Projects', purpose: 'report', hint: 'Objectives, scope, people, milestones, risks and next steps', sections: [
    OPEN,
    S('objectives', 'Project objectives', 'content', 'What will the project achieve?', ['[Objective]', '[Objective]']),
    S('scope', 'Scope and deliverables', 'comparison', 'What is in and out of scope?', ['[In scope]', '[Deliverable]'], undefined),
    S('people', 'Who is responsible', 'table', 'Who does what?', [], 'people'),
    S('resources', 'Resources needed', 'content', 'What people, money and equipment are needed?', ['[Resource]', '[Resource]']),
    S('milestones', 'Milestones', 'timeline', 'What are the key dates?', ['[Milestone]', '[Milestone]', '[Milestone]', '[Milestone]'], 'dates'),
    S('dependencies', 'Dependencies', 'content', 'What does the project rely on?', ['[Dependency]']),
    S('risks', 'Risks', 'table', 'What could go wrong, and what will we do about it?', []),
    S('tracking', 'How we will track progress', 'content', 'How will progress be measured and reported?', ['[Measure]', '[Reporting]']),
    CLOSE(),
  ] },
  { id: 'construction', label: 'Construction project', group: 'Projects', purpose: 'proposal', hint: 'A building or renovation job: site, design, programme, safety and cost', sections: [
    OPEN,
    S('site', 'The site today', 'picture', 'What is there now?', ['[Describe the site]']),
    S('design', 'The proposed work', 'picture', 'What will be built or changed?', ['[Describe the work]']),
    S('scope', 'Scope of work', 'content', 'What is included?', ['[Included]', '[Included]', '[Not included]']),
    S('programme', 'Programme', 'timeline', 'When does each stage happen?', ['[Stage 1]', '[Stage 2]', '[Stage 3]', '[Completion]'], 'dates'),
    S('safety', 'Health, safety and disruption', 'content', 'How will the site be kept safe and tidy?', ['[Safety measure]', '[Working hours]']),
    S('price', 'Cost', 'table', 'What does it cost, exactly?', [], 'figures'),
    CLOSE(),
  ] },
  { id: 'progress-update', label: 'Project progress update', group: 'Projects', purpose: 'report', hint: 'What is done, what is late and what is needed', sections: [
    OPEN,
    S('summary', 'Summary', 'content', 'How is the project going, in one line?', ['[Overall status]']),
    S('done', 'Done since last time', 'content', 'What has been completed?', ['[Completed]', '[Completed]']),
    S('figures', 'Progress in figures', 'statistics', 'What do the numbers show?', ['[Figure]', '[Figure]'], 'figures'),
    S('issues', 'Issues and risks', 'table', 'What is late or at risk?', []),
    S('next', 'Next period', 'timeline', 'What happens next, and when?', ['[Next task]', '[Next task]'], 'dates'),
    CLOSE('What we need from you'),
  ] },
  { id: 'investor-pitch', label: 'Investor pitch', group: 'Business', purpose: 'sales', hint: 'Opportunity, product, business model, numbers and the ask', sections: [
    OPEN,
    S('problem', 'The problem', 'content', 'What problem do customers have?', ['[The problem]']),
    S('market', 'Market opportunity', 'statistics', 'How big is the opportunity?', ['[Market size]', '[Growth]'], 'evidence'),
    S('product', 'Our solution', 'picture', 'What is the product?', ['[What it does]']),
    S('model', 'Business model', 'content', 'How does the business make money?', ['[How you charge]', '[Who pays]']),
    S('competition', 'Competitive position', 'comparison', 'How are we different?', ['[Us]'], undefined),
    S('financials', 'Financials', 'chart', 'What do the numbers show? (your own figures only)', [], 'figures'),
    S('growth', 'Growth strategy', 'timeline', 'How will the business grow?', ['[Step]', '[Step]', '[Step]']),
    S('team', 'The team', 'columns', 'Who is behind it?', ['[Name, role]', '[Name, role]', '[Name, role]'], 'people'),
    S('ask', 'Funding we are seeking', 'content', 'What are you asking for, and what is it for?', ['[Amount sought]', '[What it pays for]'], 'figures'),
    CLOSE(),
  ] },
  { id: 'team-strategy', label: 'Team strategy', group: 'Business', purpose: 'general', hint: 'Shared vision, objectives, responsibilities, measures and reviews', sections: [
    OPEN,
    S('vision', 'Our shared vision', 'quote', 'Where are we heading?', []),
    S('objectives', 'Strategic objectives', 'columns', 'What are the main objectives?', ['[Objective]', '[Objective]', '[Objective]']),
    S('responsibilities', 'Who leads what', 'table', 'Which team is responsible for each objective?', [], 'people'),
    S('kpis', 'How we will measure it', 'statistics', 'What are the key measures?', ['[Measure]', '[Measure]', '[Measure]']),
    S('workstreams', 'Workstreams and priorities', 'content', 'What work comes first?', ['[Priority]', '[Priority]']),
    S('actions', 'Action plan', 'table', 'Who does what by when?', [], 'dates'),
    S('reviews', 'Review schedule', 'timeline', 'When will we check progress?', ['[Review]', '[Review]'], 'dates'),
    CLOSE(),
  ] },
  { id: 'business-report', label: 'Business report', group: 'Business', purpose: 'report', hint: 'Summary, results, analysis and recommendations', sections: [
    OPEN,
    S('summary', 'Summary', 'content', 'What is the main finding?', ['[Main finding]']),
    S('results', 'Results', 'statistics', 'What are the key figures?', ['[Figure]', '[Figure]', '[Figure]'], 'figures'),
    S('analysis', 'What is behind the figures', 'content', 'Why did the results happen?', ['[Reason]', '[Reason]']),
    S('risks', 'Issues and risks', 'content', 'What needs attention?', ['[Issue]']),
    S('recommendations', 'Recommendations', 'content', 'What do you recommend?', ['[Recommendation]', '[Recommendation]']),
    CLOSE('Decisions needed'),
  ] },
  { id: 'financial-review', label: 'Financial review', group: 'Business', purpose: 'report', hint: 'Income, costs, cash and outlook, using your own figures', sections: [
    OPEN,
    S('headline', 'Headline figures', 'statistics', 'What are the headline numbers?', ['[Figure]', '[Figure]', '[Figure]'], 'figures'),
    S('income', 'Income', 'chart', 'How did income change?', [], 'figures'),
    S('costs', 'Costs', 'table', 'Where did the money go?', [], 'figures'),
    S('cash', 'Cash position', 'content', 'How much cash is there, and for how long?', ['[Cash position]'], 'figures'),
    S('outlook', 'Outlook', 'content', 'What do you expect next?', ['[Expectation]']),
    CLOSE('Decisions needed'),
  ] },
  { id: 'research', label: 'Research findings', group: 'Education and research', purpose: 'report', hint: 'Question, method, findings, limits and conclusions', sections: [
    OPEN,
    S('question', 'The research question', 'content', 'What did you set out to find?', ['[Question]']),
    S('method', 'How we did it', 'content', 'What was the method?', ['[Method]', '[Sample or data]']),
    S('findings', 'Findings', 'statistics', 'What did you find?', ['[Finding]', '[Finding]'], 'evidence'),
    S('meaning', 'What it means', 'content', 'Why does it matter?', ['[Meaning]']),
    S('limits', 'Limits', 'content', 'What can it not tell us?', ['[Limit]']),
    CLOSE('Conclusions'),
  ] },
  { id: 'education', label: 'Educational presentation', group: 'Education and research', purpose: 'training', hint: 'Teach a topic: aims, ideas, examples, practice and summary', sections: [
    OPEN,
    S('aims', 'What you will learn', 'content', 'What will learners be able to do afterwards?', ['[Aim]', '[Aim]']),
    S('background', 'Background', 'content', 'What do they need to know first?', ['[Background]']),
    S('idea', 'The key idea', 'content', 'What is the main idea?', ['[Key idea]']),
    S('example', 'An example', 'picture', 'What example makes it clear?', ['[Example]']),
    S('practice', 'Try it', 'content', 'What will learners do?', ['[Activity]']),
    CLOSE('Summary'),
  ] },
  { id: 'training', label: 'Training session', group: 'Education and research', purpose: 'training', hint: 'Practical training: why, how, safety, practice and check', sections: [
    OPEN,
    S('why', 'Why this matters', 'content', 'Why do people need this training?', ['[Reason]']),
    S('aims', 'By the end you will', 'content', 'What will people be able to do?', ['[Skill]', '[Skill]']),
    S('steps', 'How to do it', 'timeline', 'What are the steps?', ['[Step 1]', '[Step 2]', '[Step 3]']),
    S('mistakes', 'Common mistakes', 'comparison', 'What goes wrong, and how do you avoid it?', ['[Mistake]'], undefined),
    S('practice', 'Practice', 'content', 'What will people practise?', ['[Exercise]']),
    S('check', 'Check your understanding', 'content', 'How will you check they have learnt it?', ['[Question]', '[Question]']),
    CLOSE('Summary and where to get help'),
  ] },
];
export const blueprintById = (id: string) => BLUEPRINTS.find((b) => b.id === id) ?? BLUEPRINTS[0];

// ---- The story ------------------------------------------------------------------------------------

export interface StoryCard {
  id: string;
  /** The blueprint section it came from ('custom' for a card the person added). */
  role: string;
  kind: OutlineKind;
  title: string;
  /** The one thing this part of the talk should say. */
  message: string;
  points: string[];
  /** The person's own figures, sources or examples for this part. */
  evidence: string[];
  /** An idea for the picture or chart on the slide. */
  visual: string;
  notes: string;
  /** Links or file names the person is working from. Never opened by KaiPresent. */
  references: string[];
  /** The slide made from this card, and a fingerprint of what was made, to tell whether it was edited since. */
  link?: { slideId: string; made: string };
}

export interface Story {
  version: 1;
  blueprint: string;
  audience: string;
  knowledge: Knowledge;
  expectations: string;
  objective: string;
  keyMessage: string;
  /** What the audience should do afterwards. */
  response: string;
  minutes: number;
  tone: string;
  subject: string;
  /** The person's evidence (one item per line), placed where the storyline needs it. */
  evidence: string[];
  cards: StoryCard[];
}

export type StoryAnswers = Omit<Story, 'version' | 'cards'>;

let seq = 0;
const cardId = () => `c${Date.now().toString(36)}${(seq++).toString(36)}`;
const LIM = { title: 120, line: 240, lines: 10, notes: 2000, refs: 6 };
const lines = (v: unknown, n = LIM.lines, max = LIM.line) => (Array.isArray(v) ? v.map((x) => clean(x, max)).filter(Boolean).slice(0, n) : []);
const KINDS: OutlineKind[] = ['title', 'agenda', 'section', 'content', 'columns', 'comparison', 'timeline', 'statistics', 'picture', 'quote', 'table', 'chart', 'conclusion'];

export function emptyAnswers(): StoryAnswers {
  return { blueprint: 'story', audience: 'general', knowledge: 'new', expectations: '', objective: '', keyMessage: '', response: '', minutes: 10, tone: '', subject: '', evidence: [] };
}

/** One card for a blueprint section, adapted to the audience and filled from the person's answers. */
function cardFor(section: BlueprintSection, a: StoryAnswers, evidence: string[]): StoryCard {
  const aud = audienceById(a.audience);
  const card: StoryCard = { id: cardId(), role: section.role, kind: section.kind, title: section.title, message: '', points: section.points.slice(0, aud.maxPoints), evidence: [], visual: '', notes: '', references: [] };
  if (section.role === 'opening') {
    card.title = a.subject || '[Presentation title]';
    card.message = a.keyMessage || '[Your key message in one line]';
  } else if (section.role === 'close') {
    card.message = a.response || '[What you want the audience to do]';
    if (a.keyMessage) card.points = [a.keyMessage, ...card.points].slice(0, aud.maxPoints);
  }
  if (section.needs === 'evidence' && evidence.length) {
    card.evidence = evidence.slice(0, aud.maxPoints);
    if (section.kind === 'statistics' || section.kind === 'content' || section.kind === 'columns') card.points = card.evidence.slice();
    if (section.kind === 'quote') card.message = card.evidence[0];
  }
  const explain = a.knowledge === 'new' || aud.knows === 'new' ? ' Explain any term they may not know.' : a.knowledge === 'expert' ? ' They know the subject: give the detail and skip the basics.' : '';
  card.notes = `${section.ask}${explain} ${aud.tip}`.trim();
  card.visual = section.kind === 'statistics' ? 'Large figures with a short label each'
    : section.kind === 'timeline' ? 'A timeline of the stages' : section.kind === 'picture' ? '[Describe the photo or drawing to show]'
      : section.kind === 'table' || section.kind === 'chart' ? 'A table or chart of your own figures' : '';
  return card;
}

/** A new storyboard from the blueprint and the answers. Evidence goes to the sections that ask for it. */
export function newStory(a: StoryAnswers): Story {
  const bp = blueprintById(a.blueprint);
  const answers: StoryAnswers = {
    ...a, subject: clean(a.subject, LIM.title), keyMessage: clean(a.keyMessage, LIM.line), response: clean(a.response, LIM.line),
    objective: clean(a.objective, LIM.line), expectations: clean(a.expectations, LIM.line), tone: clean(a.tone, 40),
    minutes: Math.max(1, Math.min(240, Math.round(Number(a.minutes) || 10))), evidence: lines(a.evidence, 20),
  };
  const sections = bp.sections;
  const evidenceSections = sections.filter((s) => s.needs === 'evidence').length || 1;
  const per = Math.ceil(answers.evidence.length / evidenceSections);
  let used = 0;
  const cards = sections.map((s) => {
    const mine = s.needs === 'evidence' ? answers.evidence.slice(used, used + per) : [];
    if (s.needs === 'evidence') used += mine.length;
    return cardFor(s, answers, mine);
  });
  // Evidence no section asked for goes on the card of a "general" evidence section, or is listed on the opening.
  if (used < answers.evidence.length) cards[0].evidence = answers.evidence.slice(used);
  return { version: 1, ...answers, cards };
}

/** The card started again from its blueprint section, keeping its place and its link to a slide. */
export function regenerateCard(story: Story, id: string): Story {
  const bp = blueprintById(story.blueprint);
  return { ...story, cards: story.cards.map((c) => {
    if (c.id !== id) return c;
    const section = bp.sections.find((s) => s.role === c.role);
    const fresh = section ? cardFor(section, story, story.evidence) : { ...blankCard(c.kind, c.title) };
    return { ...fresh, id: c.id, ...(c.link ? { link: c.link } : {}), references: c.references };
  }) };
}

export function blankCard(kind: OutlineKind = 'content', title = 'New section'): StoryCard {
  return { id: cardId(), role: 'custom', kind, title, message: '', points: ['[Add a point]'], evidence: [], visual: '', notes: '', references: [] };
}

export function moveCard(story: Story, from: number, to: number): Story {
  if (from === to || from < 0 || to < 0 || from >= story.cards.length || to >= story.cards.length) return story;
  const cards = story.cards.slice();
  const [c] = cards.splice(from, 1);
  cards.splice(to, 0, c);
  return { ...story, cards };
}

/** About how long the talk takes, in minutes, from the number of slides and the audience. */
export function estimateMinutes(story: Story): number {
  return Math.round((story.cards.length * audienceById(story.audience).secondsPerSlide) / 60 * 10) / 10;
}

// ---- The story check ------------------------------------------------------------------------------

export interface StoryFinding { cardId?: string; message: string }

const PLACEHOLDER = /\[[^\]]+\]/;
const ACRONYM = /\b[A-Z]{3,6}s?\b/g;
const COMMON_CAPS = new Set(['VAT', 'CIS', 'UK', 'USA', 'EU', 'CEO', 'OK', 'PDF', 'FAQ', 'TV', 'ID', 'GBP', 'USD', 'EUR', 'AM', 'PM', 'BBC', 'NHS']);
const cardText = (c: StoryCard) => [c.title, c.message, ...c.points, ...c.evidence].join('\n');

/**
 * What the storyboard is missing, found by fixed rules (not AI). Each finding says what to do.
 */
export function checkStory(story: Story): StoryFinding[] {
  const out: StoryFinding[] = [];
  const aud = audienceById(story.audience);
  const bp = blueprintById(story.blueprint);
  if (!story.keyMessage.trim()) out.push({ message: 'There is no key message yet. Write the one thing the audience should remember; it goes on the opening and the closing slides.' });
  if (!story.response.trim()) out.push({ message: 'It does not say what the audience should do afterwards. Add it, so the talk ends with a clear call to action.' });
  if (!story.cards.length) return [...out, { message: 'The storyboard is empty. Add a section to start.' }];
  const first = story.cards[0];
  if (first.kind !== 'title' || PLACEHOLDER.test(first.title)) out.push({ cardId: first.id, message: 'The opening has no real title yet. Give the talk a title that says what it is about.' });
  const last = story.cards[story.cards.length - 1];
  if (last.kind !== 'conclusion') out.push({ cardId: last.id, message: `The talk ends on “${last.title}”, not on a conclusion or next steps. Add a closing section, or move it to the end.` });
  const seen = new Map<string, string>();
  for (const c of story.cards) {
    const t = c.title.trim().toLowerCase();
    if (t && seen.has(t)) out.push({ cardId: c.id, message: `Two sections are called “${c.title}”. Merge them, or rename one so each says something different.` });
    else if (t) seen.set(t, c.id);
    if (c.kind !== 'title' && c.kind !== 'section' && c.kind !== 'quote' && c.kind !== 'table' && c.kind !== 'chart' && !c.points.length && !c.message.trim()) out.push({ cardId: c.id, message: `“${c.title}” has nothing to say yet. Add its main point.` });
    if (c.points.length > aud.maxPoints) out.push({ cardId: c.id, message: `“${c.title}” has ${c.points.length} points; for ${aud.label.toLowerCase()} keep to ${aud.maxPoints} or split it into two sections.` });
    const section = bp.sections.find((s) => s.role === c.role);
    if (section?.needs === 'evidence' && !c.evidence.length) out.push({ cardId: c.id, message: `“${c.title}” makes claims but has no evidence yet. Add your own figures, sources or examples; KaiPresent will not make them up.` });
    if ((section?.needs === 'figures') && PLACEHOLDER.test(cardText(c) + (c.points.length ? '' : '[none]'))) out.push({ cardId: c.id, message: `“${c.title}” needs your real figures. Add them in the table or points (they are never estimated for you).` });
    if (section?.needs === 'dates' && PLACEHOLDER.test(c.points.join(' '))) out.push({ cardId: c.id, message: `“${c.title}” still has placeholder stages or dates. Add the ones you have agreed.` });
    if (section?.needs === 'people' && !c.points.some((p) => !PLACEHOLDER.test(p))) out.push({ cardId: c.id, message: `“${c.title}” does not name anyone yet. Add the people and roles; they are never assigned for you.` });
    if (aud.knows !== 'expert' && story.knowledge !== 'expert') {
      const terms = [...new Set((cardText(c).match(ACRONYM) ?? []).map((x) => x.replace(/s$/, '')).filter((x) => !COMMON_CAPS.has(x)))];
      if (terms.length && !c.notes.match(new RegExp(`\\b(${terms.join('|')})\\b.{0,40}(means|stands for|is)`, 'i'))) out.push({ cardId: c.id, message: `“${c.title}” uses ${terms.slice(0, 3).join(', ')}. Spell ${terms.length > 1 ? 'them' : 'it'} out or explain ${terms.length > 1 ? 'them' : 'it'} for ${aud.label.toLowerCase()}.` });
    }
  }
  const est = estimateMinutes(story);
  if (story.minutes && est > story.minutes * 1.25) out.push({ message: `${story.cards.length} sections take about ${est} minutes for ${aud.label.toLowerCase()}, more than the ${story.minutes} you have. Merge or remove sections.` });
  else if (story.minutes >= 5 && est < story.minutes * 0.5) out.push({ message: `${story.cards.length} sections take about ${est} minutes; you have ${story.minutes}. Add detail or examples, or plan time for questions.` });
  if (story.keyMessage.trim() && story.cards.length > 2 && !story.cards.slice(1, -1).some((c) => sharesWords(c, story.keyMessage))) out.push({ message: 'None of the middle sections mentions the key message. Check that each section supports it.' });
  const placeholders = story.cards.filter((c) => PLACEHOLDER.test(cardText(c))).length;
  if (placeholders) out.push({ message: `${placeholders} section${placeholders === 1 ? ' still has' : 's still have'} [bracketed] placeholders to replace before you present.` });
  return out;
}

const STOP = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'your', 'our', 'will', 'are', 'can', 'from', 'into', 'more', 'less', 'than', 'have', 'has', 'you', 'they', 'their', 'its', 'not', 'all', 'any', 'how', 'why', 'what', 'who']);
const words = (s: string) => new Set(s.toLowerCase().match(/[a-z][a-z'-]{2,}/g)?.filter((w) => !STOP.has(w)) ?? []);
function sharesWords(c: StoryCard, message: string): boolean {
  const m = words(message);
  return [...words(cardText(c))].some((w) => m.has(w));
}

// ---- Storyboard to outline ----------------------------------------------------------------------

/** The outline for the storyboard: one slide per card, in order, with each card's id as the slide's outline id. */
export function storyOutline(story: Story): Outline {
  const bp = blueprintById(story.blueprint);
  const aud = audienceById(story.audience);
  const slides: OutlineSlide[] = story.cards.slice(0, MAX_OUTLINE_SLIDES).map((c) => {
    const s = blankSlide(c.kind, c.title);
    s.id = c.id;
    s.message = c.message;
    s.points = c.points.slice(0, 10);
    if (c.kind === 'statistics') s.points2 = c.points.map(() => '[What it means]');
    if (c.kind === 'comparison') { s.labels = ['[Option A]', '[Option B]']; s.points2 = ['[Point]']; }
    if (c.kind === 'quote') s.labels = ['[Name, role]'];
    if (c.kind === 'table' || c.kind === 'chart') s.table = c.evidence.length ? [['Item', 'Value'], ...c.evidence.map((e) => { const m = /^(.*?)[:\t–-]\s*(.+)$/.exec(e); return m ? [m[1].trim(), m[2].trim()] : [e, '[Value]']; })] : [['Item', 'Value'], ['[Item]', '[Your figure]']];
    s.notes = [
      c.message && c.kind !== 'title' ? `Say: ${c.message}` : '',
      c.notes,
      c.evidence.length ? `Evidence: ${c.evidence.join('; ')}` : '',
      c.visual ? `Visual idea: ${c.visual}` : '',
    ].filter(Boolean).join('\n');
    s.sources = c.references.slice(0, 6);
    return s;
  });
  return {
    title: story.subject || slides[0]?.title || 'Presentation', subtitle: story.keyMessage, audience: aud.label.toLowerCase(), purpose: bp.purpose,
    tone: story.tone, language: 'en-GB', slides,
    notes: [`${bp.label} for ${aud.label.toLowerCase()}, about ${estimateMinutes(story)} minutes. Every [bracketed] line is a placeholder to replace.`],
  };
}

// ---- Saving ---------------------------------------------------------------------------------------

/** Checks a saved story; null when unusable. */
export function normalizeStory(v: unknown): Story | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.cards)) return null;
  const cards: StoryCard[] = o.cards.slice(0, MAX_OUTLINE_SLIDES).flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const c = raw as Record<string, unknown>;
    const link = c.link && typeof c.link === 'object' ? c.link as Record<string, unknown> : null;
    return [{
      id: typeof c.id === 'string' && c.id ? c.id.slice(0, 40) : cardId(), role: clean(c.role, 40) || 'custom',
      kind: KINDS.includes(c.kind as OutlineKind) ? c.kind as OutlineKind : 'content', title: clean(c.title, LIM.title), message: clean(c.message, LIM.line),
      points: lines(c.points), evidence: lines(c.evidence), visual: clean(c.visual, LIM.line),
      notes: typeof c.notes === 'string' ? c.notes.slice(0, LIM.notes) : '', references: lines(c.references, LIM.refs, 300),
      ...(link && typeof link.slideId === 'string' && typeof link.made === 'string' ? { link: { slideId: link.slideId.slice(0, 60), made: link.made.slice(0, 40) } } : {}),
    }];
  });
  const k = KNOWLEDGE.some((x) => x.id === o.knowledge) ? o.knowledge as Knowledge : 'some';
  return {
    version: 1, blueprint: BLUEPRINTS.some((b) => b.id === o.blueprint) ? String(o.blueprint) : 'story',
    audience: AUDIENCES.some((a) => a.id === o.audience) ? String(o.audience) : 'general', knowledge: k,
    expectations: clean(o.expectations, LIM.line), objective: clean(o.objective, LIM.line), keyMessage: clean(o.keyMessage, LIM.line),
    response: clean(o.response, LIM.line), minutes: Math.max(1, Math.min(240, Math.round(Number(o.minutes) || 10))), tone: clean(o.tone, 40),
    subject: clean(o.subject, LIM.title), evidence: lines(o.evidence, 20), cards,
  };
}
