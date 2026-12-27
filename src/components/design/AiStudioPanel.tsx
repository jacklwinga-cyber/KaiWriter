/**
 * KaiStudio's AI tab. Manual tools on this tab (trace, background removal) run on this device
 * with no network. The optional AI helpers use the person's own key, need consent each time the
 * panel is used, count against a daily usage limit, and label what they produce for what it is.
 */
import { useState } from 'react';
import { findNode, makeImage, makeShape, updateArtboard, updateNodes, withGroupBounds, type DesignNode } from '../../lib/design/model';
import { guarded } from '../../lib/kaiAI/usage';
import { AI_COST, DEFAULT_IMAGE_MODEL, IMAGE_SIZES, MAX_DAILY_LIMIT, compositionFromReply, compositionMessage, readBudget, requestComposition, requestImage, requestPalette, setDailyLimit, type AiTask, type ImageSize } from '../../lib/design/aiStudio';
import { TRACE_DEFAULTS, removeBackground, traceToGroup } from '../../lib/design/trace';
import { AiAssist } from '../brand/AiAssist';
import { imagePixels, pixelsToPng } from './imagePixels';
import type { EditorApi } from './editorTypes';

/** Sends through KaiWriter's shared AI limit, gap and history (counted before sending: the provider may charge even when a reply fails). */
async function spend<T>(task: AiTask, provider: string, sent: string, send: () => Promise<T>): Promise<T> {
  return (await guarded({ action: `KaiStudio ${task}`, provider, sent }, send, { cache: false, units: AI_COST[task] })).reply;
}

export function AiStudioPanel({ api }: { api: EditorApi }) {
  const artboard = api.design.artboards.find((a) => a.id === api.activeArtboardId) ?? api.design.artboards[0];
  const sel = api.selection.length === 1 ? findNode(api.design, api.selection[0]) : null;
  const picture = sel?.node.type === 'image' ? sel : null;
  const [prompt, setPrompt] = useState('');
  const [mood, setMood] = useState('');
  const [imgPrompt, setImgPrompt] = useState('');
  const [size, setSize] = useState<ImageSize>('1024x1024');
  const [imgModel, setImgModel] = useState(DEFAULT_IMAGE_MODEL);
  const [palette, setPalette] = useState<Array<{ name: string; hex: string }>>([]);
  const [budget, setBudget] = useState(() => readBudget());
  const [colours, setColours] = useState(TRACE_DEFAULTS.colours);
  const [detail, setDetail] = useState(TRACE_DEFAULTS.detail);
  const [tolerance, setTolerance] = useState(18);
  const [busy, setBusy] = useState(false);
  const refresh = () => setBudget(readBudget());
  const brandColours = (api.brand?.colours ?? []).map((c) => c.hex).slice(0, 8);

  const trace = async () => {
    if (!picture || picture.node.type !== 'image') return;
    setBusy(true);
    try {
      const px = await imagePixels(picture.node.src, 800);
      const g = traceToGroup(px, { x: picture.node.x, y: picture.node.y, w: picture.node.w, h: picture.node.h }, { colours, detail }, picture.node.name);
      api.addToArtboard([g], picture.artboard.id);
      api.status(`Added a traced vector copy (${g.children.length} colour paths) on top of the picture. It’s an approximation of the picture; the original is unchanged. Ctrl+Z removes it.`);
    } catch (e) { api.status(e instanceof Error ? e.message : 'Could not trace this picture.'); }
    finally { setBusy(false); }
  };
  const clearBg = async () => {
    if (!picture || picture.node.type !== 'image') return;
    setBusy(true);
    try {
      const px = await imagePixels(picture.node.src);
      const { pixels, cleared } = removeBackground(px, tolerance);
      if (!cleared) { api.status('No plain background was found along the picture’s edges. Try a higher tolerance.'); return; }
      const src = pixelsToPng(pixels);
      api.commit((d) => updateNodes(d, [picture.node.id], (n) => (n.type === 'image' ? { ...n, src, naturalWidth: pixels.width, naturalHeight: pixels.height, name: n.name.endsWith('(background removed)') ? n.name : `${n.name} (background removed)` } : n)));
      api.status(`Removed the background (${Math.round((cleared / (pixels.width * pixels.height)) * 100)}% of the picture). Ctrl+Z puts it back.`);
    } catch (e) { api.status(e instanceof Error ? e.message : 'Could not change this picture.'); }
    finally { setBusy(false); }
  };
  const applySwatch = (hex: string) => {
    if (!api.selection.length) { void navigator.clipboard?.writeText(hex).catch(() => undefined); api.status(`${hex} copied. Select objects first to fill them with it.`); return; }
    api.commit((d) => updateNodes(d, api.selection, (n) => recolour(n, hex)));
    api.status(`Filled ${api.selection.length} object${api.selection.length === 1 ? '' : 's'} with ${hex}. Ctrl+Z undoes it.`);
  };
  const addPaletteRow = () => {
    if (!artboard || !palette.length) return;
    const s = Math.min(artboard.w, artboard.h) / 10;
    const kids = palette.map((c, i) => ({ ...makeShape('rect', { x: s * 0.5 + i * s * 1.1, y: s * 0.5, w: s, h: s }, c.hex, null), name: `${c.name} ${c.hex}` }));
    api.addToArtboard([withGroupBounds({ id: crypto.randomUUID(), type: 'group', name: 'AI palette', x: 0, y: 0, w: 0, h: 0, rotation: 0, opacity: 1, children: kids })], artboard.id);
  };

  return (
    <div className="kw-ks-ai">
      <section aria-labelledby="ks-ai-local">
        <h3 id="ks-ai-local">Picture tools <span className="kw-ks-badge">On this device</span></h3>
        {picture ? <>
          <p className="kw-ds-hint">Selected picture: {picture.node.name}. These work offline; nothing is sent anywhere.</p>
          <label>Colours<input type="number" min={2} max={16} value={colours} onChange={(e) => setColours(Math.max(2, Math.min(16, Number(e.target.value) || 2)))} /></label>
          <label>Detail<input type="range" min={0} max={1} step={0.05} value={detail} onChange={(e) => setDetail(Number(e.target.value))} aria-valuetext={`${Math.round(detail * 100)}%`} /></label>
          <button type="button" disabled={busy} onClick={() => void trace()}>Trace to vector</button>
          <label>Background tolerance<input type="range" min={2} max={60} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} aria-valuetext={`${tolerance}%`} /></label>
          <button type="button" disabled={busy} onClick={() => void clearBg()}>Remove background</button>
        </> : <p className="kw-ds-hint">Select a picture to trace it into editable vector paths or remove a plain background. Both run on this device.</p>}
      </section>

      <section aria-labelledby="ks-ai-budget">
        <h3 id="ks-ai-budget">Usage limit</h3>
        <p className="kw-ds-hint">Used today on this device: {budget.used} of {budget.limit}. This is the one daily limit for all AI features in KaiWriter. A composition or palette counts {AI_COST.composition}, an image {AI_COST.image}. Requests are at least 8 seconds apart.</p>
        <label>Daily limit<input type="number" min={0} max={MAX_DAILY_LIMIT} value={budget.limit} onChange={(e) => setBudget(setDailyLimit(Number(e.target.value)))} /></label>
      </section>

      <AiAssist
        summary="AI vector composition (editable)"
        intro="Describe artwork and Claude or OpenAI describes it as shapes, paths and text, which KaiStudio draws as separate editable objects grouped into layers. It is simple flat artwork, not a finished illustration."
        sent={[['Description', prompt], ['Artboard size', artboard ? `${Math.round(artboard.w)} × ${Math.round(artboard.h)} pt` : ''], ['Brand colours', brandColours.join(', ')]]}
        actionLabel={(a) => `Compose with ${a}`}
        blocked={!prompt.trim() ? 'Describe the artwork first.' : ''}
        run={async (provider, signal) => {
          if (!artboard) throw new Error('Add an artboard first.');
          const message = compositionMessage(prompt, artboard, brandColours);
          const raw = await spend('composition', provider, message, () => requestComposition(provider, message, { signal })).finally(refresh);
          const { title, background, layer } = compositionFromReply(raw, { x: 0, y: 0, w: artboard.w, h: artboard.h });
          if (background) api.commit((d) => updateArtboard(d, artboard.id, { background }));
          api.addToArtboard([layer], artboard.id);
          const count = layer.children.reduce((s, g) => s + (g.type === 'group' ? g.children.length : 1), 0);
          return `Added “${title}”: ${count} editable vector objects in ${layer.children.length} layers. Ctrl+Z removes it.`;
        }}
      >
        <label>Describe the artwork<textarea rows={3} maxLength={1500} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="A calm harbour at sunset with three sailing boats" /></label>
      </AiAssist>

      <AiAssist
        summary="AI colour palette"
        intro="Suggests 5–7 matching colours for a mood or subject."
        sent={[['Mood or subject', mood]]}
        actionLabel={(a) => `Suggest colours with ${a}`}
        blocked={!mood.trim() ? 'Describe the mood or subject first.' : ''}
        run={async (provider, signal) => {
          const p = await spend('palette', provider, mood, () => requestPalette(provider, mood, { signal })).finally(refresh);
          setPalette(p);
          return `${p.length} colours suggested. Click one to fill the selected objects.`;
        }}
      >
        <label>Mood or subject<input maxLength={300} value={mood} onChange={(e) => setMood(e.target.value)} placeholder="Warm, friendly bakery" /></label>
      </AiAssist>
      {palette.length > 0 && <div className="kw-ks-ai-palette" role="group" aria-label="Suggested colours">
        {palette.map((c) => <button key={c.hex + c.name} type="button" style={{ background: c.hex }} title={`${c.name} ${c.hex}`} aria-label={`${c.name} ${c.hex}`} onClick={() => applySwatch(c.hex)} />)}
        <button type="button" className="kw-ks-ai-addrow" onClick={addPaletteRow}>Add as swatches</button>
      </div>}

      <AiAssist
        summary="AI image (raster, OpenAI only)"
        intro="Makes a picture with OpenAI’s image model. The result is a flat raster image, not editable vector artwork; use Trace to vector for a traced copy. Anthropic’s models do not make images."
        sent={[['Picture description', imgPrompt], ['Size', size], ['Image model', imgModel]]}
        actionLabel={() => 'Make image'}
        blocked={!imgPrompt.trim() ? 'Describe the picture first.' : ''}
        run={async (provider, signal) => {
          if (provider !== 'openai') throw new Error('Choose OpenAI as the service: Anthropic’s models do not make images.');
          if (!artboard) throw new Error('Add an artboard first.');
          const src = await spend('image', provider, imgPrompt, () => requestImage(imgPrompt, size, imgModel.trim(), { signal })).finally(refresh);
          const [w, h] = size.split('x').map(Number);
          const k = Math.min(artboard.w / w, artboard.h / h, 1) * 0.8;
          const img = makeImage(src, { x: (artboard.w - w * k) / 2, y: (artboard.h - h * k) / 2, w: w * k, h: h * k }, w, h, `AI image (raster): ${imgPrompt.trim().slice(0, 40)}`);
          api.addToArtboard([img], artboard.id);
          return 'Added the AI image as a flat picture. Select it and use Trace to vector for an editable traced copy.';
        }}
      >
        <label>Describe the picture<textarea rows={2} maxLength={1500} value={imgPrompt} onChange={(e) => setImgPrompt(e.target.value)} /></label>
        <label>Size<select value={size} onChange={(e) => setSize(e.target.value as ImageSize)}>{IMAGE_SIZES.map((s) => <option key={s} value={s}>{s.replace('x', ' × ')}</option>)}</select></label>
        <label>Image model<input value={imgModel} onChange={(e) => setImgModel(e.target.value)} /></label>
      </AiAssist>
    </div>
  );
}

function recolour(n: DesignNode, hex: string): DesignNode {
  if (n.type === 'text') return { ...n, colour: hex, fillPaint: undefined };
  if (n.type === 'group') return { ...n, children: n.children.map((c) => recolour(c, hex)) };
  if (n.type === 'image') return n;
  if (n.type === 'line') return { ...n, stroke: hex, strokePaint: undefined };
  return { ...n, fill: hex, fillPaint: undefined };
}
