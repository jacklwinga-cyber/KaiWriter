/**
 * KaiProofread Phase 15: KaiAcademy as a language and quality platform.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, beforeAll } from 'vitest';
import { FEATURES } from '../academy/featureRegistry';
import { LESSONS, lessonsOfCourse } from '../academy/courses';
import { TUTORIALS, stepDone, tutorialById, type Snapshot } from '../academy/tutorials';
import { answerWord, parseWordQuestion } from '../academy/wordHelp';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { WritingIssue } from '../writingAssist';
import { lookUp, setThesaurusLoader } from '../thesaurus';

const MISSING = /still to come|not available yet|not yet available|coming soon|later milestones?|not in kaiwriter yet|not in the app yet/i;

describe('15.1 feature information comes from the registry and is accurate', () => {
  it('no text says an available feature is missing', () => {
    const texts = [...FEATURES.flatMap((f) => [[f.id, f.limits ?? ''], [f.id, f.unavailable ?? ''], [f.id, f.summary]]), ...LESSONS.flatMap((l) => [l.explanation, ...l.troubleshooting, ...l.mistakes].map((t) => [l.id, t]))];
    const available = FEATURES.filter((f) => f.status === 'available');
    for (const [id, text] of texts) for (const sentence of text.split(/(?<=[.!?])\s+/)) {
      if (!MISSING.test(sentence)) continue;
      for (const f of available) expect(sentence.toLowerCase().includes(f.name.toLowerCase()), `${id}: “${sentence}” says “${f.name}” is missing, but it is available`).toBe(false);
    }
  });
  it('the learning centre, Help, learning paths and Ask Kai are listed as available, and no guide sends people to Settings for the language', () => {
    for (const id of ['kaiacademy', 'academy-help', 'academy-paths', 'academy-tutor']) expect(FEATURES.find((f) => f.id === id)?.status, id).toBe('available');
    expect(FEATURES.find((f) => f.id === 'english-variants')!.where).toMatch(/status bar/);
    for (const l of LESSONS) for (const t of [l.explanation, ...l.troubleshooting, ...l.steps.map((s) => s.text)]) expect(/language[^.]*in Settings|Settings ▸ language/i.test(t), `${l.id}: ${t}`).toBe(false);
  });
  it('the Language window says what it really does: it sets the language for every document', () => {
    const src = readFileSync('src/components/ui/LanguageModal.tsx', 'utf8');
    expect(src).not.toMatch(/Mark selected text as/);
    expect(src).toMatch(/applies to all your documents/);
  });
});

describe('15.2 language courses', () => {
  it('cover every topic the brief lists, with a lesson or an honest note', () => {
    const ids = lessonsOfCourse('proofreading').map((l) => l.id);
    for (const id of ['pr-spelling', 'pr-grammar', 'pr-british', 'pr-morphology', 'pr-meanings', 'pr-thesaurus', 'pr-context', 'pr-suggestions', 'pr-dictionary', 'pr-packs', 'pr-fix-all']) expect(ids, id).toContain(id);
    // Contextual prediction is planned, and the context lesson says so plainly.
    expect(FEATURES.find((f) => f.id === 'word-prediction')!.status).toBe('planned');
    expect(LESSONS.find((l) => l.id === 'pr-context')!.explanation).toMatch(/not switched on/);
  });
});

const snap = (o: Partial<Snapshot>): Snapshot => ({ tables: [], text: '', tab: null, visible: [], status: '', counts: {}, checked: [], values: {}, labels: {}, ...o });
describe('15.3 guided proofreading tutorials check the real result', () => {
  it('choosing British English needs the option selected and the status bar to show it with the window closed', () => {
    const t = tutorialById('tut-language')!;
    const [, choose, ok] = t.steps;
    expect(stepDone(choose.expect, snap({}), snap({ checked: ['language.option.en-GB'] }))).toBe(true);
    expect(stepDone(ok.expect, snap({}), snap({ labels: { 'editor.language': 'English (United Kingdom)' }, visible: ['language.dialog'] }))).toBe(false);
    expect(stepDone(ok.expect, snap({}), snap({ labels: { 'editor.language': 'English (United States)' } }))).toBe(false);
    expect(stepDone(ok.expect, snap({}), snap({ labels: { 'editor.language': 'English (United Kingdom)' } }))).toBe(true);
  });
  it('Fix All is done when the mistakes are gone, and Undo only when all three come back together', () => {
    const t = tutorialById('tut-fix-all')!;
    const [, fix, undo] = t.steps;
    const before = 'We could of left earlier. Please send the the report. The delay will effect the price.';
    const after = 'We could have left earlier. Please send the report. The delay will affect the price.';
    expect(stepDone(fix.expect, snap({ text: before }), snap({ text: after }))).toBe(true);
    expect(stepDone(undo.expect, snap({ text: after }), snap({ text: 'We could of left earlier. Please send the report. The delay will affect the price.' }))).toBe(false);
    expect(stepDone(undo.expect, snap({ text: after }), snap({ text: before }))).toBe(true);
    expect((t.practice as { lines: string[] }).lines.join(' ')).toBe(before);
  });
  it('the language tutorials belong to the language lessons', () => {
    expect(TUTORIALS.filter((t) => ['pr-british', 'pr-fix-all'].includes(t.lessonId)).map((t) => t.id).sort()).toEqual(['tut-fix-all', 'tut-language']);
  });
});

async function check(text: string, language: string): Promise<WritingIssue[]> {
  const out: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx: { language, prefs: DEFAULT_ADVANCED, addons: [], accepted: [], includeSuggestions: true } }, (r: LanguageReply) => { if ('issues' in r) out.push(...r.issues); });
  return out;
}
describe('15.4 Ask Kai answers word questions on this device', () => {
  beforeAll(() => setThesaurusLoader(async (k) => JSON.parse(readFileSync(`public/lexicon/thesaurus/${k}.json`, 'utf8'))));
  const tools = (language = 'en-GB') => ({ language, check, lookUp });
  it('recognises word questions and leaves other questions to KaiAcademy', () => {
    expect(parseWordQuestion('How do you spell accommodate?')).toEqual({ kind: 'spell', word: 'accommodate' });
    expect(parseWordQuestion('Is “recieve” spelt right?')).toEqual({ kind: 'spell', word: 'recieve' });
    expect(parseWordQuestion('What does “estimate” mean?')).toEqual({ kind: 'meaning', word: 'estimate' });
    expect(parseWordQuestion('another word for finish')).toEqual({ kind: 'synonyms', word: 'finish' });
    expect(parseWordQuestion('What is the British spelling of color?')).toEqual({ kind: 'variant', word: 'color', want: 'en-GB' });
    expect(parseWordQuestion('How do I insert a table?')).toBeNull();
    expect(parseWordQuestion('How do I make a gold gradient?')).toBeNull();
  });
  it('checks a spelling with the real dictionary and offers corrections', async () => {
    expect((await answerWord({ kind: 'spell', word: 'accommodate' }, tools())).lines[0]).toBe('“accommodate” is spelt correctly in British English.');
    const wrong = await answerWord({ kind: 'spell', word: 'recieve' }, tools());
    expect(wrong.lines[0]).toMatch(/not in KaiWriter’s British English dictionary/);
    expect(wrong.words[0]).toBe('receive');
    expect((await answerWord({ kind: 'spell', word: 'color' }, tools())).lines[0]).toBe('“color” is the American spelling. In British English it is “colour”.');
  }, 60000);
  it('gives meanings and other words from the thesaurus, and British or American spellings', async () => {
    const meaning = await answerWord({ kind: 'meaning', word: 'estimate' }, tools());
    expect(meaning.lines.length).toBeGreaterThan(0);
    expect(meaning.lines.some((l) => /^(noun|verb): /.test(l))).toBe(true);
    const other = await answerWord({ kind: 'synonyms', word: 'finish' }, tools());
    expect(other.words.length).toBeGreaterThan(2);
    expect((await answerWord({ kind: 'variant', word: 'colour', want: 'en-US' }, tools())).lines[0]).toBe('American English: “color”.');
    expect((await answerWord({ kind: 'meaning', word: 'qwertyuiop' }, tools())).lines[0]).toMatch(/no entry/);
  }, 60000);
  it('never needs an AI service: word help has no network or AI code', () => {
    const src = readFileSync('src/lib/academy/wordHelp.ts', 'utf8');
    expect(src).not.toMatch(/fetch\(|aiStructured|requestTutor|kaiAI/);
  });
});
