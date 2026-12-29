# Evaluation only (not part of the app): run a local GGUF model as a grammar corrector over the
# KaiProofread benchmark sets and save every output, for scoring by src/lib/__tests__/llmEvalScore.test.ts.
# Usage: python -I llm_eval.py <model.gguf> <bench/data> <out-NAME.json> [fresh]
#   default: grammar-cases, grammar-heldout and news sentences 1-200
#   fresh:   news sentences 201-600 only (correct text not used while building the correction guard)
# Needs: pip install llama-cpp-python (CPU build).
import sys, json, time, resource
from llama_cpp import Llama
model, data, out = sys.argv[1], sys.argv[2], sys.argv[3]
fresh = len(sys.argv) > 4 and sys.argv[4] == 'fresh'
t0 = time.perf_counter()
llm = Llama(model_path=model, n_ctx=1024, n_threads=4, verbose=False, seed=0)
load_s = time.perf_counter() - t0
SYSTEM = ("You are a proofreader for British English. Correct only grammar, spelling and punctuation mistakes in the "
          "sentence. Do not rephrase, do not change meaning, names, numbers or style. If the sentence is already correct, "
          "return it unchanged. Reply with the sentence only.")
def fix(text):
    r = llm.create_chat_completion(messages=[{"role": "system", "content": SYSTEM}, {"role": "user", "content": text}],
                                   temperature=0, max_tokens=max(48, len(text) // 2), seed=0)
    o = r["choices"][0]["message"]["content"].strip()
    return o.splitlines()[0].strip().strip('"') if o else ''
rows = []
def run(kind, text, want=None, isError=False):
    t = time.perf_counter(); o = fix(text)
    rows.append({"set": kind, "input": text, "want": want, "error": isError, "output": o, "ms": round(1000 * (time.perf_counter() - t))})
for name in ([] if fresh else ["grammar-cases", "grammar-heldout"]):
    for c in json.load(open(f"{data}/{name}.json"))["cases"]:
        if c.get("original"): run(name, c["wrong"], c["right"], True)
        run(name, c["right"], c["right"], False)
for s in json.load(open(f"{data}/pud.json"))["sentences"][200:600] if fresh else json.load(open(f"{data}/pud.json"))["sentences"][:200]:
    run("pud-fresh" if fresh else "pud200", s["text"], s["text"], False)
json.dump({"model": model.split("/")[-1], "loadSeconds": round(load_s, 1), "peakRssMB": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024, "rows": rows}, open(out, "w"), indent=0)
print(model.split("/")[-1], len(rows), "rows", "peakMB", resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024)
