/**
 * Candidate on-device language models, with the results measured on KaiProofread's benchmark sets
 * (docs/KAIHUB_LOCAL_AI_RESEARCH.md). A model is offered for download only if it passes the quality
 * bar below and its licence allows commercial redistribution. Popularity is not a criterion.
 */
import type { DeviceCapabilities } from './capabilities';

export interface ModelFile { path: string; bytes: number; sha256: string }

export interface ModelCandidate {
  id: string;
  name: string;
  /** Hugging Face repository the files come from. */
  source: string;
  licence: string;
  /** False for licences with commercial or field-of-use restrictions (they are listed, never offered). */
  commercialUseAllowed: boolean;
  runtime: 'onnx-wasm' | 'onnx-webgpu';
  downloadMB: number;
  /** Peak process memory measured while running it (MB); null where it was not measured. */
  memoryMB: number | null;
  measured: {
    /** Share of the 58 held-out mistakes fixed exactly. */
    heldOutFixed: number;
    /** Correct held-out sentences it changed, of 88. */
    correctChanged: number;
    correctSentences: number;
    /** Milliseconds per short sentence, one processor core. */
    msPerSentence: number;
  };
  /** Files and checksums; empty until a model is approved (nothing is fetched without them). */
  files: ModelFile[];
}

/** The bar from docs/KAIPROOFREAD_NEURAL_EVALUATION.md: at most 2% of correct sentences changed. */
export const MAX_CORRECT_CHANGED = 0.02;

export function meetsQualityBar(m: ModelCandidate): boolean {
  return m.measured.correctSentences > 0 && m.measured.correctChanged / m.measured.correctSentences <= MAX_CORRECT_CHANGED;
}

/** True when the model may be offered: quality bar, licence, and published checksums. */
export function isApproved(m: ModelCandidate): boolean {
  return m.commercialUseAllowed && meetsQualityBar(m) && m.files.length > 0 && m.files.every((f) => /^[0-9a-f]{64}$/.test(f.sha256));
}

export function whyNotApproved(m: ModelCandidate): string[] {
  const reasons: string[] = [];
  if (!m.commercialUseAllowed) reasons.push(`its licence (${m.licence}) restricts commercial use`);
  if (!meetsQualityBar(m)) reasons.push(`it changed ${m.measured.correctChanged} of ${m.measured.correctSentences} correct sentences (the limit is ${Math.floor(MAX_CORRECT_CHANGED * m.measured.correctSentences)})`);
  if (m.files.length === 0 && reasons.length === 0) reasons.push('its files have not been published with checksums');
  return reasons;
}

export interface Fitness { canRun: boolean; reasons: string[] }

/** Whether this device can run the model, and why not. */
export function assessFitness(m: ModelCandidate, c: DeviceCapabilities): Fitness {
  const reasons: string[] = [];
  if (!c.wasmSimd) reasons.push('this browser cannot run local models (no WebAssembly SIMD)');
  if (m.runtime === 'onnx-webgpu' && !c.webgpu) reasons.push('it needs graphics acceleration (WebGPU), which is not available');
  if (c.storageFreeMB !== null && c.storageFreeMB < m.downloadMB * 1.5) reasons.push(`it needs about ${Math.ceil(m.downloadMB * 1.5)} MB of free storage; ${c.storageFreeMB} MB is available`);
  if (c.memoryGB !== null && m.memoryMB !== null && c.memoryGB * 1024 < m.memoryMB * 1.5) reasons.push(`it needs about ${Math.ceil(m.memoryMB * 1.5 / 1024)} GB of memory`);
  if (c.mobile && m.downloadMB > 300) reasons.push('it is too large to download on a phone or tablet');
  return { canRun: reasons.length === 0, reasons };
}

// Only measured models are listed; licence-restricted ones (CoEdIT, LFM, Gemma, Llama) are in the
// research document. Measured on 23 December 2026 (Linux, Node 22, ONNX Runtime via Transformers.js 4.3.2, one CPU
// thread, greedy decoding). Script: packages/kaiproofread/bench/neural/eval-llm.mjs.
export const MODEL_CANDIDATES: readonly ModelCandidate[] = [
  { id: 't5-efficient-tiny-grammar', name: 'T5 efficient tiny (grammar)', source: 'see KAIPROOFREAD_NEURAL_EVALUATION.md', licence: 'MIT', commercialUseAllowed: true, runtime: 'onnx-wasm', downloadMB: 33, memoryMB: null,
    measured: { heldOutFixed: 0.45, correctChanged: 27, correctSentences: 88, msPerSentence: 24 }, files: [] },
  { id: 't5-efficient-mini-grammar', name: 'T5 efficient mini (grammar)', source: 'see KAIPROOFREAD_NEURAL_EVALUATION.md', licence: 'MIT', commercialUseAllowed: true, runtime: 'onnx-wasm', downloadMB: 56, memoryMB: null,
    measured: { heldOutFixed: 0.53, correctChanged: 34, correctSentences: 88, msPerSentence: 45 }, files: [] },
  { id: 'smollm2-360m-instruct', name: 'SmolLM2 360M Instruct', source: 'onnx-community/SmolLM2-360M-Instruct-ONNX', licence: 'Apache-2.0', commercialUseAllowed: true, runtime: 'onnx-wasm', downloadMB: 363, memoryMB: 1453,
    measured: { heldOutFixed: 0.328, correctChanged: 25, correctSentences: 88, msPerSentence: 817 }, files: [] },
  { id: 'granite-4.0-350m', name: 'IBM Granite 4.0 350M', source: 'onnx-community/granite-4.0-350m-ONNX-web', licence: 'Apache-2.0', commercialUseAllowed: true, runtime: 'onnx-wasm', downloadMB: 554, memoryMB: 1434,
    measured: { heldOutFixed: 0.259, correctChanged: 18, correctSentences: 88, msPerSentence: 733 }, files: [] },
  { id: 'qwen2.5-0.5b-instruct', name: 'Qwen2.5 0.5B Instruct', source: 'onnx-community/Qwen2.5-0.5B-Instruct', licence: 'Apache-2.0', commercialUseAllowed: true, runtime: 'onnx-wasm', downloadMB: 512, memoryMB: 2169,
    measured: { heldOutFixed: 0.069, correctChanged: 80, correctSentences: 88, msPerSentence: 2508 }, files: [] },
  { id: 'qwen3-0.6b', name: 'Qwen3 0.6B (thinking off)', source: 'onnx-community/Qwen3-0.6B-ONNX', licence: 'Apache-2.0', commercialUseAllowed: true, runtime: 'onnx-wasm', downloadMB: 618, memoryMB: 2357,
    measured: { heldOutFixed: 0.483, correctChanged: 5, correctSentences: 88, msPerSentence: 1620 }, files: [] },
];
