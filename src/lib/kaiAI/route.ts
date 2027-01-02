/**
 * Kai AI routing: which engine handles each kind of writing help, in a fixed order of preference.
 *
 *   1. rules       KaiProofread's offline spelling, grammar and style rules
 *   2. linguistic  offline language data: KaiLexicon word lists and the thesaurus
 *   3. personal    the person's own words and phrases, kept on this device
 *   4. local model a small AI model running on this device
 *   5. first-party a Kai AI service run by Prowire.io
 *   6. external    Anthropic, OpenAI or LanguageTool, with the person's own key and consent
 *
 * The first tier that can do the task is used. Text only leaves the device at tiers 5 and 6, and
 * only after the person has added a key and ticked the box for that request: there is never an
 * automatic switch to an online service. This module decides and explains; it sends nothing.
 */

export type Tier = 'rules' | 'linguistic' | 'personal' | 'local-model' | 'first-party' | 'external';
export type AiTask = 'spelling' | 'grammar' | 'style' | 'synonyms' | 'prediction' | 'rewrite' | 'local-rewrite' | 'slides' | 'brand-wording' | 'design' | 'image';

export const TIER_ORDER: Tier[] = ['rules', 'linguistic', 'personal', 'local-model', 'first-party', 'external'];
export const TIER_LABEL: Record<Tier, string> = {
  rules: 'KaiProofread rules on this device',
  linguistic: 'KaiLexicon word data on this device',
  personal: 'Your own words, kept on this device',
  'local-model': 'An AI model on this device',
  'first-party': 'Kai AI online service',
  external: 'Your own AI or LanguageTool account',
};
export const TASK_LABEL: Record<AiTask, string> = {
  spelling: 'Spelling', grammar: 'Grammar and punctuation', style: 'Clarity and tone', synonyms: 'Synonyms (thesaurus)',
  prediction: 'Word suggestions while typing', rewrite: 'Optional AI rewrite', 'local-rewrite': 'Local phrase rewrite', slides: 'KaiPresent slide help and outlines',
  'brand-wording': 'Brand wording and logo ideas', design: 'KaiStudio compositions and palettes', image: 'KaiStudio pictures',
};

/** Which tiers can do each task, best first. */
const CAPABLE: Record<AiTask, Tier[]> = {
  spelling: ['rules', 'personal', 'external'],
  grammar: ['rules', 'external'],
  style: ['rules'],
  synonyms: ['linguistic'],
  prediction: ['personal', 'linguistic'],
  'local-rewrite': ['rules'],
  rewrite: ['local-model', 'first-party', 'external'],
  slides: ['rules', 'local-model', 'first-party', 'external'],
  'brand-wording': ['local-model', 'first-party', 'external'],
  design: ['local-model', 'first-party', 'external'],
  image: ['first-party', 'external'],
};
/** Tasks whose offline tier is a full answer: an online service is only an optional extra. */
const OFFLINE_COMPLETE = new Set<AiTask>(['spelling', 'grammar', 'style', 'synonyms', 'prediction', 'local-rewrite']);

export interface RouteState {
  /** An on-device model that has passed KaiWriter's quality bar is installed. */
  localModel: boolean;
  /** A Prowire.io Kai AI service is running and the person has signed up to it. */
  firstParty: boolean;
  /** The person has added their own key (Anthropic/OpenAI, or LanguageTool Premium for proofreading). */
  externalKey: boolean;
  /** The person has ticked the box to send this request. */
  consent: boolean;
}
export interface Route {
  task: AiTask;
  tier: Tier | null;
  /** Whether the chosen tier sends text off this device. */
  sendsText: boolean;
  /** Plain-English reason, shown to the person. */
  reason: string;
}

export const sendsText = (t: Tier) => t === 'first-party' || t === 'external';

function available(t: Tier, s: RouteState): boolean {
  if (t === 'local-model') return s.localModel;
  if (t === 'first-party') return s.firstParty && s.consent;
  if (t === 'external') return s.externalKey && s.consent;
  return true;
}

export function route(task: AiTask, s: RouteState): Route {
  const tiers = CAPABLE[task];
  // Proofreading stays on the device unless the person has asked for their own online account.
  const offline = OFFLINE_COMPLETE.has(task) && !(s.externalKey && s.consent);
  const tier = tiers.find((t) => (offline ? !sendsText(t) : true) && available(t, s)) ?? null;
  if (tier) {
    const online = sendsText(tier);
    return { task, tier, sendsText: online, reason: online ? `${TIER_LABEL[tier]}: sent only because you added a key and agreed for this request.` : `${TIER_LABEL[tier]}. Nothing leaves this device.` };
  }
  const needs = tiers.filter(sendsText);
  const reason = !needs.length ? 'Not available.'
    : !s.externalKey ? 'Needs your own Anthropic or OpenAI key. Nothing is sent until you add one and agree.'
    : 'Tick the box to agree to send this request. Nothing has been sent.';
  return { task, tier: null, sendsText: false, reason };
}

export const ALL_TASKS = Object.keys(CAPABLE) as AiTask[];
/** Whether a task could ever send text off the device, with any settings. */
export const canGoOnline = (task: AiTask) => CAPABLE[task].some(sendsText);
