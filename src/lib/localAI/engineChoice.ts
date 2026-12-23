/**
 * Which engine handles a writing task in KaiWriter: the KaiProofread rules (always available),
 * an approved on-device model the user downloaded, or the online service the user switched on.
 * Falls back to the rules whenever the others are unavailable, so checking never stops working.
 */
export type Engine = 'rules' | 'local-model' | 'online';
export type Task = 'proofread' | 'spelling' | 'grammar' | 'rewrite' | 'summarise';

export interface EngineInputs {
  task: Task;
  /** An approved model is installed and this device can run it. */
  localModelReady: boolean;
  /** The user switched online AI on. */
  onlineAllowed: boolean;
  /** The online service answered recently. */
  onlineReachable: boolean;
}

export interface EngineChoice { engine: Engine; sendsText: boolean; note?: string }

const generative = new Set<Task>(['rewrite', 'summarise']);

export function chooseEngine({ task, localModelReady, onlineAllowed, onlineReachable }: EngineInputs): EngineChoice {
  if (!generative.has(task)) {
    // Spelling and grammar stay on the rules engine; models are offered only for rewrites (a model
    // that changes correct sentences must never correct automatically).
    return { engine: 'rules', sendsText: false };
  }
  if (localModelReady) return { engine: 'local-model', sendsText: false };
  if (onlineAllowed && onlineReachable) return { engine: 'online', sendsText: true };
  return { engine: 'rules', sendsText: false, note: onlineAllowed ? 'The online service is unavailable, so KaiProofread suggestions are shown instead.' : 'Rewrites need online AI, which is off. KaiProofread suggestions are shown instead.' };
}
