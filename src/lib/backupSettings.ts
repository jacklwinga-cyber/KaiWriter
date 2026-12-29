/**
 * Personal writing settings in the workspace backup: the personal dictionary, dictionary
 * add-ons, AutoCorrect entries, writing preferences, remembered corrections, the proofing
 * language the person chose, saved signatures and KaiAcademy progress.
 *
 * Restoring never removes or replaces what is already on this device. Lists are merged
 * (missing entries are added) and a preference is only filled in when this device has none.
 * Each part is checked with the same rules the app uses when it reads the setting.
 */
import { storageKey, getStorageOwner } from './idb';
import { loadWritingPreferences, saveWritingPreferences } from './writingPreferences';
import { loadDictionaryAddons, parseDictionaryAddon, saveDictionaryAddons, PACK_LIMITS, type DictionaryAddon } from './advancedWriting';
import { listSignatures, saveSignature } from './signatureStore';
import { readScoped } from './scopedLocal';
import { cleanLearner, learnerKey, mergeLearner } from './academy/learner';
import { cleanCorrectionMemory, loadCorrectionMemory, mergeCorrectionMemory } from './correctionMemory';
import { loadEditorPreferences, saveEditorPreferences, PROOFING_LOCALES } from './editorPreferences';
import { getAutoCorrectEntries, isValidCorrectionKey, setCorrection } from '../components/editor/autoformat/autoCorrectList';

const ADVANCED = 'kaiwriter-advanced-writing-v1';
const AUTOCORRECT = 'kaiwriter-autocorrect';
const academyKey = (scope: string) => `kaiwriter-academy-progress:${scope}`;
const SIGNATURE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i;

export interface SettingsBackup {
  personalWords: string[];
  dictionaryAddons: DictionaryAddon[];
  autoCorrect: Record<string, string>;
  advancedWriting: unknown;
  signatures: { name: string; dataUrl: string }[];
  academyProgress: Record<string, unknown>;
  /** KaiAcademy bookmarks, learning history and learning preferences. */
  academyLearner?: unknown;
  /** Corrections the person chose and words they kept (see correctionMemory.ts). */
  correctionMemory?: unknown;
  /** The proofing language, only when the person chose it (for example British or American English). */
  proofingLanguage?: string;
}

const json = (text: string | null): unknown => { try { return text === null ? null : JSON.parse(text); } catch { return null; } };

export function exportSettingsBackup(scope = getStorageOwner()): SettingsBackup {
  let signatures: SettingsBackup['signatures'] = [];
  try { signatures = listSignatures().map((s) => ({ name: s.name, dataUrl: s.dataUrl })); } catch { /* unreadable: reported as 0 */ }
  const ac = json(readScoped(AUTOCORRECT, scope)) as { added?: Record<string, string> } | null;
  const academy = json(localStorage.getItem(academyKey(scope)));
  return {
    personalWords: loadWritingPreferences().words,
    dictionaryAddons: loadDictionaryAddons(),
    autoCorrect: ac && typeof ac.added === 'object' && ac.added ? ac.added : {},
    advancedWriting: json(localStorage.getItem(storageKey(ADVANCED, scope))),
    signatures,
    academyProgress: academy && typeof academy === 'object' && !Array.isArray(academy) ? academy as Record<string, unknown> : {},
    academyLearner: cleanLearner(json(localStorage.getItem(learnerKey(scope)))),
    correctionMemory: loadCorrectionMemory(),
    ...(() => { const p = loadEditorPreferences(); return p.localeChosen ? { proofingLanguage: p.localeId } : {}; })(),
  };
}

export interface SettingsRestore { apply: () => string[]; counts: { personalWords: number; dictionaryAddons: number; autoCorrect: number; signatures: number } }

/** Checks the settings part of a backup. Throws on damaged data before anything is written. */
export function prepareSettingsRestore(value: unknown, scope = getStorageOwner()): SettingsRestore {
  const none: SettingsRestore = { apply: () => [], counts: { personalWords: 0, dictionaryAddons: 0, autoCorrect: 0, signatures: 0 } };
  if (value === undefined || value === null) return none;
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid writing settings in backup.');
  const v = value as Partial<Record<keyof SettingsBackup, unknown>>;
  const words = v.personalWords ?? [];
  if (!Array.isArray(words) || words.length > 2000 || !words.every((w) => typeof w === 'string' && /^[\p{L}'’-]{1,60}$/u.test(w))) throw new Error('Invalid personal dictionary in backup.');
  const rawAddons = v.dictionaryAddons ?? [];
  if (!Array.isArray(rawAddons) || rawAddons.length > 10) throw new Error('Invalid dictionary add-ons in backup.');
  const addons = rawAddons.map((p) => {
    const id = p && typeof p === 'object' && typeof (p as { id?: unknown }).id === 'string' ? (p as { id: string }).id : '';
    return { ...parseDictionaryAddon(JSON.stringify({ ...(p as object), format: 'kaiwriter-dictionary', version: 1 }), undefined, id.startsWith('kailexicon-') ? PACK_LIMITS : undefined), id: id || crypto.randomUUID(), enabled: (p as { enabled?: unknown }).enabled !== false };
  });
  const ac = v.autoCorrect ?? {};
  if (!ac || typeof ac !== 'object' || Array.isArray(ac) || Object.keys(ac).length > 1000) throw new Error('Invalid AutoCorrect list in backup.');
  const corrections = Object.entries(ac as Record<string, unknown>).filter((e): e is [string, string] => isValidCorrectionKey(e[0]) && typeof e[1] === 'string' && Boolean(e[1].trim()) && e[1].length <= 200);
  const sigs = v.signatures ?? [];
  if (!Array.isArray(sigs) || sigs.length > 50 || !sigs.every((s) => s && typeof s.name === 'string' && typeof s.dataUrl === 'string' && s.dataUrl.length < 3_000_000 && SIGNATURE.test(s.dataUrl))) throw new Error('Invalid saved signatures in backup.');
  const progress = v.academyProgress ?? {};
  if (!progress || typeof progress !== 'object' || Array.isArray(progress) || Object.keys(progress).length > 2000) throw new Error('Invalid KaiAcademy progress in backup.');
  const learner = v.academyLearner;
  if (learner !== undefined && (!learner || typeof learner !== 'object' || Array.isArray(learner))) throw new Error('Invalid KaiAcademy bookmarks and history in backup.');
  const memory = v.correctionMemory;
  if (memory !== undefined && (!memory || typeof memory !== 'object' || Array.isArray(memory))) throw new Error('Invalid remembered corrections in backup.');
  const advanced = v.advancedWriting;
  const proofing = v.proofingLanguage;
  if (proofing !== undefined && (typeof proofing !== 'string' || !PROOFING_LOCALES.some((l) => l.id === proofing))) throw new Error('Invalid proofing language in backup.');
  return {
    counts: { personalWords: words.length, dictionaryAddons: addons.length, autoCorrect: corrections.length, signatures: sigs.length },
    apply: () => {
      const problems: string[] = [];
      const step = (label: string, fn: () => void) => { try { fn(); } catch (e) { problems.push(`${label}: ${e instanceof Error ? e.message : String(e)}`); } };
      step('Personal dictionary', () => { const p = loadWritingPreferences(); saveWritingPreferences({ ...p, words: [...p.words, ...(words as string[])] }); });
      step('Dictionary add-ons', () => {
        const current = loadDictionaryAddons();
        const have = new Set(current.map((a) => `${a.name}|${a.language}`));
        const add = addons.filter((a) => !have.has(`${a.name}|${a.language}`));
        if (!add.length) return;
        if (current.length + add.length > 10) throw new Error(`only ${Math.max(0, 10 - current.length)} of ${add.length} fit (10 at most).`);
        saveDictionaryAddons([...current, ...add]);
      });
      step('AutoCorrect', () => {
        const existing = getAutoCorrectEntries();
        for (const [from, to] of corrections) if (!(from.toLowerCase() in existing)) { const err = setCorrection(from, to); if (err) throw new Error(err); }
      });
      step('Writing preferences', () => { const k = storageKey(ADVANCED, scope); if (advanced && typeof advanced === 'object' && localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(advanced)); });
      // Filled in only when this device has no language chosen: a restore never changes someone's choice.
      step('Proofing language', () => { const p = loadEditorPreferences(); if (typeof proofing === 'string' && !p.localeChosen) saveEditorPreferences({ ...p, localeId: proofing, localeChosen: true }); });
      step('Remembered corrections', () => { if (memory !== undefined) mergeCorrectionMemory(cleanCorrectionMemory(memory)); });
      step('Saved signatures', () => { for (const s of sigs as SettingsBackup['signatures']) saveSignature(s.name, s.dataUrl); });
      step('KaiAcademy progress', () => {
        const k = academyKey(scope);
        const mine = (json(localStorage.getItem(k)) ?? {}) as Record<string, unknown>;
        localStorage.setItem(k, JSON.stringify({ ...(progress as Record<string, unknown>), ...mine }));
      });
      if (learner !== undefined) step('KaiAcademy bookmarks and history', () => {
        const k = learnerKey(scope);
        localStorage.setItem(k, JSON.stringify(mergeLearner(json(localStorage.getItem(k)), learner)));
      });
      return problems;
    },
  };
}
