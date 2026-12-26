/**
 * KaiPresent starter templates: original, editable presentations built from the slide layouts,
 * with realistic example content to replace. Everything is local; no AI is used.
 */
import { newId } from '../brand/brandProfile';
import type { TextNode } from '../design/model';
import { newPresentation, type Presentation, type SlideRole, type SlideSize } from './model';
import { THEMES, applyMaster, layoutSlide } from './layouts';

type Fill = Partial<Record<SlideRole, string>> & { notes?: string; name?: string };
export interface TemplateInfo { id: string; name: string; category: 'Business' | 'Construction and property' | 'Education' | 'Technology' | 'Creative'; description: string; theme: string; slides: Array<[layout: string, fill: Fill]> }

export const PRESENTATION_TEMPLATES: TemplateInfo[] = [
  {
    id: 'renovation-proposal', name: 'Renovation proposal', category: 'Construction and property', theme: 'ivory',
    description: 'Win a kitchen or bathroom job: scope, timeline, price and next steps.',
    slides: [
      ['title', { title: 'Kitchen and bathroom renovation', subtitle: 'Proposal for 14 Elm Road · Prepared by your company name', notes: 'Introduce yourself and thank the client for their time.' }],
      ['title-content', { title: 'What you asked for', body: 'A modern kitchen with an island and more storage\nA family bathroom with a walk-in shower\nBetter lighting throughout\nWork finished before the end of March' }],
      ['two-column', { title: 'Scope of works', body: 'Kitchen\n\tStrip out and dispose of old units\n\tNew units, quartz worktops and island\n\tUnderfloor heating and LED lighting', body2: 'Bathroom\n\tRemove bath and old tiling\n\tWalk-in shower with low-profile tray\n\tNew sanitaryware and heated towel rail' }],
      ['timeline', { title: 'How the work will run', body: 'Week 1\nStrip out and first fix', body2: 'Weeks 2–3\nPlastering and tiling', body3: 'Weeks 4–5\nFitting kitchen and bathroom', caption: 'Week 6\nFinishing, snagging and handover' }],
      ['statistics', { title: 'Your investment', stat: '£28,400', subtitle: '6 weeks', caption: '2 years', body: 'Fixed price including VAT, materials and waste removal', body2: 'On site, working Monday to Friday, 8am to 5pm', body3: 'Guarantee on all workmanship' }],
      ['image-text', { title: 'Recent work', body: 'Similar kitchen refit in Hove, completed in five weeks\nClient rated the work 5 out of 5\nPhotos and references available on request', notes: 'Replace the picture with a photo of your own finished work.' }],
      ['conclusion', { title: 'Next steps', body: 'Confirm the scope and choose finishes\nPay a 20% deposit to book the start date\nWe order materials and confirm the programme', caption: 'Thank you — call us on 01234 567890 with any questions' }],
    ],
  },
  {
    id: 'progress-report', name: 'Project progress report', category: 'Construction and property', theme: 'clean',
    description: 'Weekly or monthly update for a client or site team.',
    slides: [
      ['title', { title: 'Project progress report', subtitle: 'Riverside apartments · Week 12' }],
      ['statistics', { title: 'This week at a glance', stat: '68%', subtitle: '2 days', caption: '0', body: 'Of the programme complete, against 65% planned', body2: 'Ahead of schedule on the first-floor fit-out', body3: 'Reportable safety incidents this month' }],
      ['two-column', { title: 'Done and next', body: 'Completed\n\tFirst-floor partitions and boarding\n\tElectrical first fix, flats 1–4\n\tRoof membrane signed off', body2: 'Next two weeks\n\tPlastering, flats 1–4\n\tWindow installation, east side\n\tFire-stopping inspection' }],
      ['title-content', { title: 'Risks and issues', body: 'Window delivery moved by one week — work resequenced, no delay to completion\nScaffold adaption needed on the north elevation\nClient decision needed on kitchen finishes by Friday' }],
      ['image-text', { title: 'Site photos', body: 'East elevation, scaffold complete\nFirst-floor corridor, boarding in progress' }],
      ['conclusion', { title: 'Decisions needed', body: 'Approve kitchen finish samples\nConfirm access arrangements for the window delivery', caption: 'Next report: Friday, week 13' }],
    ],
  },
  {
    id: 'business-pitch', name: 'Business pitch', category: 'Business', theme: 'slate',
    description: 'Problem, solution, market, traction and the ask, for investors or partners.',
    slides: [
      ['title', { title: 'Your company name', subtitle: 'One sentence on what you do and for whom' }],
      ['title-content', { title: 'The problem', body: 'Small trade businesses lose hours each week on paperwork\nQuotes go out late, so jobs are lost\nInvoices are chased by hand' }],
      ['image-text', { title: 'Our solution', body: 'One app for quotes, jobs and invoices\nWorks offline on site\nSends quotes in minutes, not days' }],
      ['statistics', { title: 'Traction so far', stat: '1,200', subtitle: '£38k', caption: '96%', body: 'Businesses using the app each month', body2: 'Monthly recurring revenue, growing 9% a month', body3: 'Customers still subscribed after a year' }],
      ['comparison', { title: 'Why we win', subtitle: 'Us', caption: 'Typical alternatives', body: 'Built for trades\nWorks without signal\nOne simple price', body2: 'Built for offices\nNeeds a connection\nPriced per feature' }],
      ['conclusion', { title: 'The ask', body: 'Raising £500k to grow the sales team\n18 months of runway\nTarget: 5,000 businesses by the end of next year', caption: 'Thank you — let’s talk' }],
    ],
  },
  {
    id: 'training-session', name: 'Training session', category: 'Education', theme: 'forest',
    description: 'A workshop or lesson with objectives, content, an activity and a recap.',
    slides: [
      ['title', { title: 'Working safely at height', subtitle: 'Toolbox talk · 30 minutes' }],
      ['title-content', { title: 'By the end of this session you will', body: 'Know when a task counts as working at height\nChoose the right access equipment\nCheck ladders and towers before use\nKnow what to do if something goes wrong' }],
      ['section', { subtitle: 'Part 1', title: 'Planning the job' }],
      ['three-column', { title: 'Avoid, prevent, protect', body: 'Avoid\nDo the work from the ground where you can', body2: 'Prevent\nUse a tower or platform with guard rails', body3: 'Protect\nUse nets or harnesses when a fall cannot be prevented' }],
      ['quote', { quote: '“Most falls from height happen on jobs that were expected to take only a few minutes.”', caption: '— Common finding in accident investigations' }],
      ['title-content', { title: 'Activity: spot the hazards', body: 'Look at the photo in pairs\nList every hazard you can see\nAgree the one change that would help most\nShare with the group in five minutes' }],
      ['conclusion', { title: 'Recap', body: 'Plan first: avoid, prevent, protect\nCheck equipment every time\nStop and ask if you are unsure', caption: 'Questions? Sign the attendance sheet before you leave' }],
    ],
  },
  {
    id: 'product-launch', name: 'Product launch', category: 'Technology', theme: 'clean',
    description: 'Announce a new product or feature: what it is, who it helps and when it arrives.',
    slides: [
      ['title', { title: 'Introducing your product', subtitle: 'Launch briefing · Spring release' }],
      ['image-text', { title: 'What it is', body: 'A short description of the product\nThe main job it does for people\nWhere it fits in your range' }],
      ['three-column', { title: 'Key features', body: 'Fast\nOpens and saves in under a second', body2: 'Private\nWorks on the device, no account needed', body3: 'Connected\nShares with the rest of your tools' }],
      ['timeline', { title: 'Roadmap', body: 'Now\nPrivate beta', body2: 'April\nPublic launch', body3: 'June\nTeam features', caption: 'Autumn\nMobile apps' }],
      ['statistics', { title: 'Beta results', stat: '92%', subtitle: '4.7', caption: '3×', body: 'Of testers would recommend it', body2: 'Average rating out of 5', body3: 'Faster than the previous version' }],
      ['conclusion', { title: 'Launch checklist', body: 'Final testing sign-off\nRelease notes and help pages ready\nSupport team briefed', caption: 'Launch day: date to be confirmed' }],
    ],
  },
  {
    id: 'portfolio', name: 'Photo portfolio', category: 'Creative', theme: 'mono',
    description: 'Full-picture slides for showing finished work or a photographic portfolio.',
    slides: [
      ['title', { title: 'Portfolio', subtitle: 'Selected work, 2024–2026' }],
      ['full-image', { caption: 'Project one — a short caption about this picture' }],
      ['full-image', { caption: 'Project two — what was made, where and when' }],
      ['image-text', { title: 'About the work', body: 'The approach behind the projects\nMaterials and techniques\nWho the work was for' }],
      ['full-image', { caption: 'Project three — a closing picture' }],
      ['conclusion', { title: 'Get in touch', body: 'Email: hello@example.com\nPhone: 01234 567890', caption: 'Thank you for looking' }],
    ],
  },
];

/** A new presentation from a template, in its own theme; the template itself is never changed. */
export function presentationFromTemplate(id: string, size: SlideSize, fit: (n: TextNode) => TextNode = (n) => n): Presentation | null {
  const tpl = PRESENTATION_TEMPLATES.find((t) => t.id === id);
  if (!tpl) return null;
  const base = newPresentation(tpl.name, size);
  const theme = THEMES.find((t) => t.id === tpl.theme) ?? THEMES[0];
  let p: Presentation = { ...base, theme, deck: { ...base.deck, artboards: [] }, slides: {} };
  const artboards = []; const slides: Presentation['slides'] = {};
  for (const [i, [layout, fill]] of tpl.slides.entries()) {
    const s = layoutSlide(p, layout, fill.name ?? (fill.title ?? `Slide ${i + 1}`).slice(0, 60));
    const roles = s.meta.roles ?? {};
    const children = s.artboard.children.map((n) => {
      const r = roles[n.id];
      if (!r || n.type !== 'text' || fill[r] === undefined) return n;
      return fit({ ...(n as TextNode), text: fill[r]! });
    });
    artboards.push({ ...s.artboard, id: newId(), children });
    slides[artboards[artboards.length - 1].id] = { ...s.meta, notes: fill.notes ?? '' };
  }
  p = { ...p, deck: { ...p.deck, artboards }, slides };
  return applyMaster(p);
}
