// Evaluation only (not app code): a small instruction model as a grammar corrector, on the
// KaiProofread benchmark sets, with the same metrics as eval.py. Needs @huggingface/transformers
// installed in a separate folder (TJS_DIR), never in the app.
// Usage: TJS_DIR=<folder> TJS_CACHE=<model cache> node eval-llm.mjs <model id> <dtype> <bench/data dir> <out.json> [pudCount]
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(process.env.TJS_DIR + '/package.json');
const { pipeline, env } = await import(require.resolve('@huggingface/transformers'));
env.cacheDir = process.env.TJS_CACHE;
const [modelId, dtype, dataDir, out, pudCount = '200'] = process.argv.slice(2);
const t0 = performance.now();
const generate = await pipeline('text-generation', modelId, { dtype, device: 'cpu', session_options: { intraOpNumThreads: 1 } });
const loadMs = performance.now() - t0;
const system = 'You correct grammar and spelling. Reply with only the corrected sentence. If the sentence is already correct, reply with it unchanged. Do not rephrase, explain or add anything.';
// Qwen3 is a reasoning model: its chat template is applied by hand with an empty thinking block,
// which is how Qwen documents switching thinking off. Answers that start with a preface line ending in
// ":" ("Here is the corrected sentence:") are read from the next line. Both apply to every model.
async function correct(text) {
  const tokens = Math.ceil(text.length / 2.5) + 24;
  let o;
  if (modelId.includes('Qwen3')) {
    const prompt = `<|im_start|>system\n${system}<|im_end|>\n<|im_start|>user\n${text}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n`;
    const res = await generate(prompt, { max_new_tokens: tokens, do_sample: false, return_full_text: false });
    o = res[0].generated_text;
  } else {
    const res = await generate([{ role: 'system', content: system }, { role: 'user', content: text }], { max_new_tokens: tokens, do_sample: false });
    o = res[0].generated_text.at(-1).content;
  }
  const lines = o.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  let answer = lines[0] ?? '';
  if (/:$/.test(answer) && lines[1]) answer = lines[1];
  return answer.replace(/^"(.*)"$/, '$1');
}
const norm = s => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+([,.;:!?)"'])/g, '$1').replace(/(["(])\s+/g, '$1').replace(/[\s"]+/g, ' ').trim().toLowerCase();
const res = { model: modelId, dtype, loadMs: Math.round(loadMs) };
for (const name of ['grammar-cases', 'grammar-heldout']) {
  const cases = JSON.parse(readFileSync(`${dataDir}/${name}.json`, 'utf8')).cases;
  let fixed = 0, changedRight = 0, n = 0; const times = []; const misses = [];
  for (const c of cases) {
    if (c.original) {
      n++; const t = performance.now(); const o = await correct(c.wrong); times.push(performance.now() - t);
      if (norm(o) === norm(c.right)) fixed++; else if (misses.length < 6) misses.push([c.wrong, o]);
    }
    const o2 = await correct(c.right);
    if (norm(o2) !== norm(c.right)) changedRight++;
  }
  res[name] = { errors: n, exactFix: +(fixed / n).toFixed(3), correctSentencesChanged: changedRight, sentences: cases.length, msPerSentence: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(1), misses };
}
const pud = JSON.parse(readFileSync(`${dataDir}/pud.json`, 'utf8')).sentences.slice(0, +pudCount);
let ch = 0; const ex = []; const times = [];
for (const s of pud) {
  const t = performance.now(); const o = await correct(s.text); times.push(performance.now() - t);
  if (norm(o) !== norm(s.text)) { ch++; if (ex.length < 12) ex.push([s.text, o]); }
}
res.pud = { sentencesChanged: ch, of: pud.length, msPerSentence: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(1), examples: ex };
res.rssMB = Math.round(process.memoryUsage().rss / 1e6);
writeFileSync(out, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ...res, 'grammar-cases': { ...res['grammar-cases'], misses: undefined }, 'grammar-heldout': { ...res['grammar-heldout'], misses: undefined }, pud: { ...res.pud, examples: undefined } }));
