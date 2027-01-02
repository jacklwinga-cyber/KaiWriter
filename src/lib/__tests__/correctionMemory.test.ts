import { beforeEach, describe, expect, it } from 'vitest';
import { clearCorrectionMemory, forgetChoice, loadCorrectionMemory, noteKept, rememberChoice, setLearning, timesKept, withRememberedFirst } from '../correctionMemory';

describe('correction memory (Phase 8.2)', () => {
  beforeEach(() => localStorage.clear());
  it('offers the word the person chose last time first', () => {
    expect(withRememberedFirst('teh', ['ten', 'the', 'tea'])).toEqual(['ten', 'the', 'tea']);
    rememberChoice('teh', 'the');
    expect(withRememberedFirst('teh', ['ten', 'the', 'tea'])).toEqual(['the', 'ten', 'tea']);
    expect(withRememberedFirst('Teh', ['Ten', 'The', 'Tea'])).toEqual(['The', 'Ten', 'Tea']);
  });
  it('lets the most recent choice win and counts repeats', () => {
    rememberChoice('form', 'from', 1); rememberChoice('form', 'from', 2); rememberChoice('form', 'forum', 3);
    expect(withRememberedFirst('form', ['from', 'forum', 'foam'])).toEqual(['forum', 'from', 'foam']);
    expect(loadCorrectionMemory().choices.find((c) => c.word === 'from')?.times).toBe(2);
  });
  it('abstains: a past choice that is not offered now changes nothing, and other words are untouched', () => {
    rememberChoice('teh', 'the');
    expect(withRememberedFirst('teh', ['ten', 'tea'])).toEqual(['ten', 'tea']);
    expect(withRememberedFirst('recieve', ['relieve', 'receive'])).toEqual(['relieve', 'receive']);
  });
  it('keeps only words, never sentences or anything else', () => {
    rememberChoice('a sentence with spaces', 'x');
    rememberChoice('pass1234', 'password');
    expect(loadCorrectionMemory().choices).toEqual([]);
  });
  it('counts words kept as written, and learns nothing when switched off', () => {
    expect(noteKept('Kainoter')).toBe(1);
    expect(noteKept('kainoter')).toBe(2);
    expect(timesKept('Kainoter')).toBe(2);
    setLearning(false);
    rememberChoice('teh', 'the');
    expect(noteKept('Kainoter')).toBe(0);
    expect(withRememberedFirst('teh', ['ten', 'the'])).toEqual(['ten', 'the']);
    expect(timesKept('Kainoter')).toBe(0);
    setLearning(true);
    expect(timesKept('Kainoter')).toBe(2);
  });
  it('forgets one choice or everything, keeping the learning setting', () => {
    rememberChoice('teh', 'the'); rememberChoice('adn', 'and'); noteKept('noggin');
    forgetChoice('teh', 'the');
    expect(loadCorrectionMemory().choices.map((c) => c.typo)).toEqual(['adn']);
    setLearning(false); clearCorrectionMemory();
    expect(loadCorrectionMemory()).toEqual({ learn: false, choices: [], kept: {} });
  });
  it('holds at most 500 choices, dropping the oldest', () => {
    const letters = (n: number) => n.toString(26).replace(/\d/g, (d) => 'qrstuvwxyz'[Number(d)]);
    for (let i = 0; i < 510; i += 1) rememberChoice(`zz${letters(i)}`, 'the', i);
    const m = loadCorrectionMemory();
    expect(m.choices).toHaveLength(500);
    expect(m.choices[0].typo).toBe(`zz${letters(509)}`);
  });
});

describe('remembered corrections in the workspace backup', () => {
  beforeEach(() => localStorage.clear());
  it('are exported, and restoring adds them without replacing this device’s own or its setting', async () => {
    const { exportSettingsBackup, prepareSettingsRestore } = await import('../backupSettings');
    rememberChoice('teh', 'the', 5); noteKept('noggin'); noteKept('noggin');
    const backup = exportSettingsBackup();
    expect(backup.correctionMemory).toMatchObject({ choices: [{ typo: 'teh', word: 'the', times: 1 }], kept: { noggin: 2 } });
    localStorage.clear();
    rememberChoice('adn', 'and', 9); noteKept('noggin'); setLearning(false);
    expect(prepareSettingsRestore(backup).apply()).toEqual([]);
    const m = loadCorrectionMemory();
    expect(m.learn).toBe(false);
    expect(m.choices.map((c) => c.typo)).toEqual(['adn', 'teh']);
    expect(m.kept).toEqual({ noggin: 2 });
  });
  it('a damaged memory in a backup is refused before anything is written', async () => {
    const { prepareSettingsRestore } = await import('../backupSettings');
    expect(() => prepareSettingsRestore({ correctionMemory: ['x'] })).toThrow('Invalid remembered corrections in backup.');
  });
});

describe('explicit word completion learning',()=>{
  beforeEach(()=>localStorage.clear());
  it('retains only chosen words, allows forgetting and respects opt-out and backups',async()=>{
    const {rememberCompletion, learnedCompletions, forgetCompletion,mergeCorrectionMemory}=await import('../correctionMemory');
    rememberCompletion('sweetener',1);rememberCompletion('sweetener',2);rememberCompletion('sweeteners',3);
    rememberCompletion('a private sentence',4);
    expect(learnedCompletions('sweeten')).toEqual(['sweetener','sweeteners']);
    expect(loadCorrectionMemory().completions).toEqual([{word:'sweeteners',times:1,last:3},{word:'sweetener',times:2,last:2}]);
    const saved=loadCorrectionMemory();
    forgetCompletion('sweeteners');expect(learnedCompletions('sweeten')).toEqual(['sweetener']);
    setLearning(false);rememberCompletion('sweetening',4);expect(learnedCompletions('sweeten')).toEqual([]);
    mergeCorrectionMemory(saved);expect(loadCorrectionMemory().learn).toBe(false);
    expect(loadCorrectionMemory().completions?.map(c=>c.word)).toEqual(['sweeteners','sweetener']);
    clearCorrectionMemory();expect(loadCorrectionMemory().completions).toBeUndefined();
  });
});

it('learns a successfully selected correction as a completion in the same saved memory',async()=>{
  localStorage.clear();
  const {learnedCompletions,forgetCompletion}=await import('../correctionMemory');
  rememberChoice('sweetner','sweetener',1);
  expect(learnedCompletions('sweeten')).toEqual(['sweetener']);
  expect(loadCorrectionMemory().choices).toHaveLength(1);
  forgetCompletion('sweetener');
  expect(learnedCompletions('sweeten')).toEqual([]);
  expect(loadCorrectionMemory().choices).toHaveLength(1);
  setLearning(false);
  rememberChoice('sweetner','sweetener',2);
  setLearning(true);
  expect(learnedCompletions('sweeten')).toEqual([]);
});
