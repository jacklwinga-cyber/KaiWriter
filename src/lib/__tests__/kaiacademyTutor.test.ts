import { beforeEach, describe, expect, it } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import {
  DEFAULT_TUTOR, TUTOR_GOALS, TUTOR_MODES, checkTutorReply, cleanTutor, coachDesign, deleteConversation, explainWriting, knownCourse, knowledgeFor, localAnswer,
  pathsForGoals, readTutor, recordTurn, requestTutor, saveTutor, summariseDesign, tutorCourseIds, tutorMessage,
} from '../academy/tutor';
import { lessonById } from '../academy/courses';
import { tutorialById } from '../academy/tutorials';
import { readUsage } from '../kaiAI/usage';
import type { Design } from '../design/model';

beforeEach(() => localStorage.clear());

describe('KaiAcademy 2.0 milestone 6: the Kai tutor on this device', () => {
  it('starts with the AI part off and KaiAcademy only; settings are checked when read', () => {
    expect(readTutor()).toEqual(DEFAULT_TUTOR);
    expect(DEFAULT_TUTOR).toMatchObject({ aiEnabled: false, localOnly: true });
    expect(cleanTutor({ aiEnabled: 'yes', localOnly: 0, goals: ['design', 'design', 'nope'], level: 'expert', history: [{ at: 1, mode: 'bad', question: 'q', answer: 'a' }] }))
      .toEqual({ ...DEFAULT_TUTOR, goals: ['design'] }); // only an explicit false turns KaiAcademy-only off
  });

  it('answers from KaiAcademy: steps from the real guide, links to guides that exist, and a guided tutorial when there is one', () => {
    const a = localAnswer('how do I delete a table', 'personal');
    expect(a.source).toBe('kaiacademy');
    expect(a.uncertain).toBe(false);
    expect(a.steps.length).toBeGreaterThan(0);
    expect(a.lessons).toContain('qg-delete-table');
    for (const l of a.lessons) expect(lessonById(l)).toBeTruthy();
    if (a.tutorial) expect(tutorialById(a.tutorial)).toBeTruthy();
    const g = localAnswer('make a gold gradient', 'creative');
    expect(g.lessons).toContain('ks-gradients');
    expect(g.tutorial).toBe('tut-gradient');
  });

  it('a confident user gets just the steps; a beginner also gets the explanation', () => {
    const b = localAnswer('add up a column with a formula', 'personal', 'beginner');
    const c = localAnswer('add up a column with a formula', 'personal', 'confident');
    expect(b.answer.length).toBeGreaterThan(c.answer.length);
    expect(c.steps).toEqual(b.steps);
  });

  it('says when it is not sure, and never presents a planned feature as available', () => {
    const u = localAnswer('zxqv wibble frobnicate', 'personal');
    expect(u.uncertain).toBe(true);
    expect(u.steps).toEqual([]);
    expect(u.answer.join(' ')).toMatch(/no guide that clearly answers/);
    const p = localAnswer('real-time collaboration on presentations', 'presentation');
    expect(p.notAvailable.join(' ')).toMatch(/Real-time collaboration/);
    expect(p.answer.join(' ')).toMatch(/Not in KaiWriter yet|planned/);
  });

  it('suggests learning paths only from goals the person ticked; every mode and goal points at real courses', () => {
    expect(pathsForGoals([])).toEqual([]);
    expect(pathsForGoals(['design', 'presentations'])).toEqual(['path-creative', 'path-presentation']);
    expect(TUTOR_MODES).toHaveLength(6);
    expect(TUTOR_GOALS).toHaveLength(7);
    for (const c of tutorCourseIds()) expect(knownCourse(c), c).toBe(true);
  });

  it('keeps a history only while history is on, and deletes it on request', () => {
    recordTurn({ mode: 'personal', question: 'q1', answer: 'a1', source: 'kaiacademy' }, 1);
    recordTurn({ mode: 'writing', question: 'q2', answer: 'a2', source: 'ai', provider: 'anthropic' }, 2);
    expect(readTutor().history.map((t) => t.question)).toEqual(['q2', 'q1']);
    expect(deleteConversation().history).toEqual([]);
    recordTurn({ mode: 'personal', question: 'q3', answer: 'a3', source: 'kaiacademy' }, 3);
    expect(saveTutor({ keepHistory: false }).history).toEqual([]);
    recordTurn({ mode: 'personal', question: 'q4', answer: 'a4', source: 'kaiacademy' }, 4);
    expect(readTutor().history).toEqual([]);
  });

  it('writing coach: explains a sentence with KaiProofread’s own findings and rule explanations', async () => {
    const e = await explainWriting('We has checked the the measurements.');
    expect(e.length).toBeGreaterThan(0);
    for (const x of e) { expect(x.rule.length).toBeGreaterThan(0); expect(lessonById(x.lesson)).toBeTruthy(); }
  });

  it('creative coach: reads how a design is built and gives suggestions that follow from it', () => {
    const shape = (name: string, fill: string, extra: object = {}) => ({ id: name, name, type: 'rect', fill, ...extra });
    const d = { artboards: [{ children: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777'].map((c, i) => shape(`Rectangle ${i}`, c)) }] } as unknown as Design;
    const s = summariseDesign(d);
    expect(s).toMatchObject({ objects: 7, named: 0, groups: 0, texts: 0, gradients: 0 });
    const tips = coachDesign(s).map((t) => t.lesson);
    expect(tips).toEqual(expect.arrayContaining(['ks-colour', 'ks-arrange', 'ks-illustration', 'ks-gradients', 'ks-typography']));
  });
});

describe('KaiAcademy 2.0 milestone 6: the optional AI request', () => {
  it('sends the question with matching KaiAcademy content; context and own text only when given', () => {
    const m = tutorMessage({ question: 'how do I make a gold gradient', mode: 'creative', level: 'beginner' });
    expect(m).toMatch(/Question: how do I make a gold gradient/);
    expect(m).toMatch(/\[guide ks-gradients\]/);
    expect(m).toMatch(/\[not in KaiWriter yet\]/);
    expect(m).not.toMatch(/Learning context|Text the person pasted/);
    const w = tutorMessage({ question: 'q', mode: 'writing', level: 'confident', context: 'last guide opened: x', ownText: 'Their is' });
    expect(w).toMatch(/Learning context: last guide opened: x/);
    expect(w).toMatch(/Text the person pasted in:\nTheir is/);
    expect(knowledgeFor('delete a table', 'personal').lessons).toContain('qg-delete-table');
  });

  it('checks the reply: invented guides and tutorials are dropped, planned features are flagged, markup is removed', () => {
    const a = checkTutorReply(JSON.stringify({ answer: '<b>Use</b> **Real-time collaboration on presentations** to share.', steps: ['Open KaiStudio'], lessons: ['ks-gradients', 'made-up'], tutorial: 'tut-nope', uncertain: false }), 'share');
    expect(a.answer[0]).toBe('Use Real-time collaboration on presentations to share.');
    expect(a.lessons).toEqual(['ks-gradients']);
    expect(a.tutorial).toBeNull();
    expect(a.warnings.join(' ')).toMatch(/guides that do not exist[\s\S]*tutorial that does not exist[\s\S]*not in KaiWriter yet/);
    expect(() => checkTutorReply('not json', 'q')).toThrow(/couldn’t be read/);
  });

  it('goes through the shared usage controls: counted once, reused from the cache, and refused when the limit is 0', async () => {
    let calls = 0; let sent = '';
    const client = { beta: { messages: { create: async (body: { messages: { content: string }[] }) => {
      calls++; sent = body.messages[0].content;
      return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ answer: 'Choose Linear under Fill paint.', steps: ['Select the shape', 'Choose Linear'], lessons: ['ks-gradients'], tutorial: 'tut-gradient', uncertain: false }) }] };
    } } } } as unknown as Anthropic;
    const req = { question: 'how do I make a gold gradient', mode: 'creative' as const, level: 'beginner' as const };
    const a = await requestTutor('anthropic', req, { client });
    expect(a).toMatchObject({ source: 'ai', tutorial: 'tut-gradient', lessons: ['ks-gradients'], fromCache: false });
    expect(sent).toBe(tutorMessage(req));
    expect(readUsage().used).toBe(1);
    const again = await requestTutor('anthropic', req, { client });
    expect(again.fromCache).toBe(true);
    expect(calls).toBe(1);
    localStorage.setItem(Object.keys(localStorage).find((k) => k.startsWith('kaiwriter-ai-usage'))!, JSON.stringify({ ...readUsage(), limit: 0 }));
    await expect(requestTutor('anthropic', { ...req, question: 'another question' }, { client })).rejects.toThrow(/turned off/);
    expect(calls).toBe(1);
  });
});
