# Evaluation script only: runs a downloaded ONNX grammar model over the KaiProofread benchmark sets.
# Not part of the app. Usage: python -I eval.py <model dir> <bench/data dir> <result.json>
import sys, json, time, numpy as np, onnxruntime as ort
from tokenizers import Tokenizer
model_dir, data_dir, out = sys.argv[1], sys.argv[2], sys.argv[3]
tok = Tokenizer.from_file(f'{model_dir}/tokenizer.json')
so = ort.SessionOptions(); so.intra_op_num_threads = 1
enc = ort.InferenceSession(f'{model_dir}/encoder_model.onnx', so)
dec = ort.InferenceSession(f'{model_dir}/decoder_model.onnx', so)
cfg = json.load(open(f'{model_dir}/config.json'))
start_id, eos = cfg.get('decoder_start_token_id', 0), cfg.get('eos_token_id', 1)
init = ort.InferenceSession(f'{model_dir}/init_decoder_model.onnx', so)
pkv_names = [i.name for i in dec.get_inputs() if i.name.startswith('pkv_')]
def correct(text):
    ids = np.array([tok.encode(text).ids], dtype=np.int64); mask = np.ones_like(ids)
    h = enc.run(None, {'input_ids': ids, 'attention_mask': mask})[0]
    out = init.run(None, {'input_ids': np.array([[start_id]], dtype=np.int64), 'encoder_attention_mask': mask, 'encoder_hidden_states': h})
    result = []
    for _ in range(int(ids.shape[1] * 1.5) + 10):
        nxt = int(out[0][0, -1].argmax())
        if nxt == eos: break
        result.append(nxt)
        feed = {'input_ids': np.array([[nxt]], dtype=np.int64), 'encoder_attention_mask': mask, 'encoder_hidden_states': h}
        feed.update({n: out[1 + k] for k, n in enumerate(pkv_names)})
        out = dec.run(None, feed)
    return tok.decode(result, skip_special_tokens=True).strip()
import re
def norm(s):
    s = s.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"')
    s = re.sub(r'\s+([,.;:!?)"\'])', r'\1', s); s = re.sub(r'(["(])\s+', r'\1', s)
    return re.sub(r'[\s"]+', ' ', s).strip().lower()
res = {}
for name in ['grammar-cases', 'grammar-heldout']:
    cases = json.load(open(f'{data_dir}/{name}.json'))['cases']
    fixed = changed_right = n = 0; times = []
    for c in cases:
        if c['original']:
            n += 1; t = time.perf_counter(); o = correct(c['wrong']); times.append(time.perf_counter() - t)
            fixed += norm(o) == norm(c['right'])
        o2 = correct(c['right']); changed_right += norm(o2) != norm(c['right'])
    res[name] = {'errors': n, 'exactFix': round(fixed / n, 3), 'correctSentencesChanged': changed_right, 'sentences': len(cases), 'msPerSentence': round(1000 * sum(times) / len(times), 1)}
pud = json.load(open(f'{data_dir}/pud.json'))['sentences'][:200]
ch = 0; ex = []; times = []
for s in pud:
    t = time.perf_counter(); o = correct(s['text']); times.append(time.perf_counter() - t)
    if norm(o) != norm(s['text']):
        ch += 1
        ex.append([s['text'], o])
res['pud200'] = {'sentencesChanged': ch, 'of': len(pud), 'msPerSentence': round(1000 * sum(times) / len(times), 1), 'examples': ex}
json.dump(res, open(out, 'w'), indent=1)
print(json.dumps({k: {kk: vv for kk, vv in v.items() if kk != 'examples'} for k, v in res.items()}))
