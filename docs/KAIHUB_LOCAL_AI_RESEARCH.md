# Local and self-hosted AI for KaiHub: research and decision (KaiHub brief, section 12)

**Decision: no open model is shipped yet.**
- KaiProofread rules stay the engine for spelling and grammar in every app.
- Six small, commercially usable open models have now been measured on the same data. None meets
  the quality bar: no more than 2% of correct sentences changed.
- Infrastructure for optional downloads and device detection is built, so a model that passes can
  be offered without further app work.
- On phones, the operating systems' own built-in models are the most promising route. They need no
  download and cost nothing to host, but must be tested on real devices.

## 1. What was measured

| | Licence | Download | Held-out mistakes fixed (58) | Correct held-out sentences changed (of 88) | News sentences rewritten | ms per short sentence (1 core) | Memory |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **KaiProofread 1.2 rules** | own | 0 MB | **86%** | **0** | 34% get a correction (of 1,000) | < 1 | negligible |
| T5 efficient tiny (grammar) | MIT | 33 MB (int8) | 45% | 27 | 54% (of 200) | 24 | not measured |
| T5 efficient mini (grammar) | MIT | 56 MB (int8) | 53% | 34 | 72% (of 200) | 45 | not measured |
| SmolLM2 360M Instruct | Apache-2.0 | 363 MB (int8) | 33% | 25 | 58% (of 100) | 817 | 1.45 GB |
| IBM Granite 4.0 350M | Apache-2.0 | 554 MB (q4) | 26% | 18 | 22% (of 100) | 733 | 1.43 GB |
| Qwen2.5 0.5B Instruct | Apache-2.0 | 512 MB (int8) | 7% | 80 | 98% (of 100) | 2,508 | 2.17 GB |
| **Qwen3 0.6B** (thinking off) | Apache-2.0 | 618 MB (int8) | 48% | **5** (5.7%) | 59% (of 100) | 1,620 | 2.36 GB |

**Data.** The data is the same as in `docs/KAIPROOFREAD_BENCHMARKS.md`:
- 68 development and 58 held-out grammar mistakes, each with a corrected twin;
- the first 100 sentences of the UD English PUD set (published news, so a change is almost always a
  false alarm).

The two T5 rows come from the earlier evaluation (`docs/KAIPROOFREAD_NEURAL_EVALUATION.md`), which
used 200 news sentences. Every other model, and KaiProofread itself, was tested here.

**How the models were run.**
- Transformers.js 4.3.2 on ONNX Runtime, on one CPU thread in a Linux container, with greedy
  decoding.
- The same instruction for every model: correct grammar and spelling, reply with the sentence only,
  leave a correct sentence unchanged.
- One answer-reading rule for every model: a preface line ending in ":" is skipped.
- Qwen3 was run with its thinking mode switched off, the way Qwen documents. A first run without
  that left many answers empty, which would have been unfair to it.
- The script is `packages/kaiproofread/bench/neural/eval-llm.mjs`. The raw results, including the
  example outputs, are in `bench/neural/results/`.

**What the models did wrong.**
- **Qwen3 0.6B (the best).** It still rewrote 59 of 100 published sentences, sometimes changing their
  meaning:
  - It removed "about curtailing immigration".
  - It dropped "the Consumer Technology Association" from a list.
  - It moved "H Street" to the wrong place.
- **Qwen2.5 0.5B.**
  - It changed the person in sentences ("My colleagues" → "Your colleagues").
  - It invented new content.
  - Once it answered in Chinese.
- **SmolLM2 and Granite.** They often left the mistake in place, or replied "The sentence is already
  correct" instead of the sentence.

## 2. Selection criteria (per the brief)

| Criterion | Finding |
| --- | --- |
| Grammar-correction quality | Best open model fixes 48% of held-out mistakes; the rules fix 86% |
| Meaning preservation | Every model changed correct sentences, including facts and meaning; the rules changed none |
| Contextual understanding | Better than rules on some sentences (e.g. Qwen3 fixed agreement the rules missed), but not reliably |
| Licence and redistribution | Apache-2.0 / MIT for all six measured. Excluded without testing: CoEdIT (CC BY-NC 4.0, non-commercial); vennify T5 (CC BY-NC-SA 4.0); Gemma (Gemma terms, gated); Llama 3.2 (Llama licence, gated); LiquidAI LFM2.5 (LFM 1.0 licence with commercial conditions) |
| Memory | 1.4–2.4 GB while running: too much for a keyboard extension (tens of MB) and heavy for phones |
| Download size | 360–620 MB for the LLMs; 33–56 MB for the T5 models |
| Latency | 0.7–2.5 s per short sentence on one CPU core; a page of text would take minutes |
| Battery | Not measured: it needs real phones. At these latencies it would be significant |
| Hardware compatibility | ONNX Runtime Web runs on any browser with WebAssembly SIMD, and faster with WebGPU (not measured here: no GPU in the container) |
| Hosting cost | On-device models cost nothing to serve. A self-hosted server model would need a machine with several GB of memory running all the time; the rules-based KaiWriting API (section 11) runs in about 85 MB |

## 3. Runtimes evaluated

| Runtime | Where | Status for KaiHub |
| --- | --- | --- |
| **ONNX Runtime (Web/Node)** via Transformers.js | KaiWriter web and desktop, server | Used for every measurement above. MIT licence. WebGPU and WASM backends. The download manager targets this |
| **llama.cpp** (GGUF) | Desktop, server, Android | Mature, MIT licence, fast int4 CPU inference. Not needed while no model passes; it would be the choice for a self-hosted server model |
| **Apple Foundation Models** (iOS/iPadOS/macOS 26+) | KaiKeys app, KaiNotes | Apple's on-device model, free, no download, private. Only on Apple Intelligence devices with it switched on, so availability must be checked each time. **Not yet confirmed to be callable from a keyboard extension**; the containing app can use it. Needs device testing ([framework](https://developer.apple.com/documentation/foundationmodels), [availability note](https://developer.apple.com/forums/thread/830161)) |
| **Core ML** (custom models) | iOS | Possible for a converted model, but the memory figures above rule it out inside a keyboard extension |
| **ML Kit GenAI Proofreading API** (Gemini Nano, AICore) | Android KaiKeys | Google's on-device proofreading API on supported phones (recent Pixel, Galaxy and others), free and private. Device list varies and must be checked at run time ([overview](https://developers.google.com/ml-kit/genai)) |
| **Chrome built-in Proofreader API** (Gemini Nano) | KaiWriter in Chrome desktop | In developer and origin trial (Chrome 141–145), subject to change, desktop only ([docs](https://developer.chrome.com/docs/ai/proofreader-api)). KaiWriter's device check now reports whether it is exposed |
| **WebGPU / WebAssembly** | Browsers | Detected by KaiWriter's device check. WASM SIMD is the minimum, and WebGPU makes models several times faster |

## 4. What was built

KaiWriter → Proofreading settings → **On-device AI models**:

- **Device check** (`src/lib/localAI/capabilities.ts`). It runs only when the person presses
  "Check this device", and reads only what the browser already exposes:
  - WebGPU and WebAssembly SIMD;
  - whether several threads can be used;
  - processor cores and approximate memory;
  - free storage for the site;
  - whether the device is a phone or tablet;
  - whether the browser has a built-in proofreader.

  Nothing is sent anywhere.
- **Model catalogue** (`src/lib/localAI/modelCatalog.ts`). Each measured model is listed with its
  licence, size and results. A model is offered only if all three hold:
  - it changes at most 2% of correct sentences;
  - its licence allows commercial use;
  - its files are published with SHA-256 checksums.

  Today none is offered, and the panel says so and why. For each model it also says whether this
  device could run it (graphics, storage, memory, phone size limit).
- **Optional downloads** (`src/lib/localAI/modelStore.ts`).
  - A download happens only on an explicit button press, only for an approved model.
  - It is checked file by file against its size and SHA-256.
  - It is stored in its own Cache Storage, so it can be removed completely.
  - A failed, mismatched or cancelled download keeps nothing.
- **Fallback** (`src/lib/localAI/engineChoice.ts`).
  - Spelling and grammar always use the KaiProofread rules, even when a model or online AI is
    available, because models change correct sentences.
  - Rewrites use, in order: an approved local model; then online AI, if the person switched it on
    and it is reachable; otherwise KaiProofread suggestions, with a note saying why.

Tests: `src/lib/__tests__/localAI.test.ts` (11).

## 5. Recommendations

1. **Phones: use the system models before shipping any of our own.**
   - On iOS, test Apple Foundation Models in the KaiKeys app first (not the keyboard), for an opt-in
     "Suggest a rewrite" preview.
   - On Android, test the ML Kit GenAI Proofreading API on a supported phone.
   - Measure them with the same script and data. Neither can be measured in this container.
2. **Web/desktop: try Qwen3 0.6B as a preview only.**
   - It is the only candidate close to the bar (5.7% against 2%).
   - It could be offered as an opt-in, side-by-side "Suggest a rewrite of this sentence", never as
     automatic correction.
   - That would need the bar to be set for previews by the owner. This change does not do that.
3. **Re-measure new models** as they appear, using `eval-llm.mjs`. Licence and the 2% bar decide;
   popularity does not.
4. **Self-hosted server models: not yet.** The rules-based KaiWriting API costs almost nothing to run.
   A server model would add an always-on machine with several GB of memory, for quality that is
   below the rules on this data.
