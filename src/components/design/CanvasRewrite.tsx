import { useMemo, useState } from 'react';
import { guarded } from '../../lib/kaiAI/usage';
import { REWRITE_STYLES, REWRITE_STYLE_LABELS, type RewriteStyle } from '../../lib/aiRewrite';
import { getLocaleById, loadEditorPreferences } from '../../lib/editorPreferences';
import { layoutText } from '../../lib/design/render';
import { updateNode, type TextNode } from '../../lib/design/model';
import { AiAssist } from '../brand/AiAssist';
import type { EditorApi } from './editorTypes';
import { fitText } from './fitText';
import { fromRewriteText, toRewriteText } from '../../lib/design/rewriteText';
import '../brand/brand.css';


/**
 * Rewrite one text box with the person's own Anthropic or OpenAI key. Only this box's text is
 * sent, after consent; the result is previewed and replaces the text only when asked (undoable).
 */
export function CanvasRewrite({ n, api }: { n: TextNode; api: EditorApi }) {
  const [style, setStyle] = useState<RewriteStyle>('concise');
  const [result, setResult] = useState<{ from: string; text: string } | null>(null);
  const language = getLocaleById(loadEditorPreferences().localeId).languageTool;
  const lineCount = (text: string) => layoutText({ ...n, text }, api.measure).lines.length;
  const before = useMemo(() => (result ? lineCount(result.from) : 0), [result]); // eslint-disable-line react-hooks/exhaustive-deps
  const after = useMemo(() => (result ? lineCount(result.text) : 0), [result]); // eslint-disable-line react-hooks/exhaustive-deps
  const stale = result !== null && result.from !== n.text;
  const replace = () => {
    if (!result || stale) return;
    api.commit((d) => updateNode(d, n.id, (m) => (m.type === 'text' ? fitText({ ...m, text: result.text, runs: undefined, name: result.text.split('\n')[0].slice(0, 30) || 'Text' }, api.measure) : m)));
    setResult(null);
  };
  return (
    <div className="kw-ds-rewrite">
      <AiAssist
        summary="Rewrite with AI (optional, uses your own API key)"
        intro="Rewrites the text in this box with Claude or OpenAI. You see the result before anything changes, and Undo puts the old text back."
        sent={[['This text box', n.text]]}
        actionLabel={(a) => `Rewrite with ${a}`}
        blocked={n.text.trim() ? '' : 'This text box is empty.'}
        run={async (provider, signal) => {
          const { requestRewrite } = await import('../../lib/aiRewrite');
          const { requestOpenAIRewrite } = await import('../../lib/aiRewriteOpenAI');
          const from = n.text;
          const sent = toRewriteText(from);
          const { reply: r } = await guarded({ action: `Rewrite (${style})`, provider, sent }, () => provider === 'anthropic' ? requestRewrite(sent, style, { language, signal }) : requestOpenAIRewrite(sent, style, { language, signal }), { cache: false });
          if (r.unchanged) { setResult(null); return 'The AI suggested no changes.'; }
          setResult({ from, text: fromRewriteText(r.rewrite) });
          return 'Suggestion ready below.';
        }}
      >
        <label>Style<select value={style} onChange={(e) => setStyle(e.target.value as RewriteStyle)}>{REWRITE_STYLES.map((s) => <option key={s} value={s}>{REWRITE_STYLE_LABELS[s]}</option>)}</select></label>
      </AiAssist>
      {result && <div className="kw-ds-rewrite-result" aria-label="AI suggestion">
        <b>Suggestion</b>
        <p>{result.text.split('\n').map((l, i) => <span key={i}>{l}<br /></span>)}</p>
        <p className="kw-ds-hint">{stale ? 'The text box has changed since this was suggested, so it can’t be applied. Ask again.' : after > before ? `This takes ${after} lines instead of ${before}: check it still fits the design.` : `${after} ${after === 1 ? 'line' : 'lines'} (was ${before}).`}</p>
        <div className="kw-ds-row">
          <button type="button" className="kw-ds-primary" disabled={stale} onClick={replace}>Replace text</button>
          <button type="button" onClick={() => setResult(null)}>Discard</button>
        </div>
      </div>}
    </div>
  );
}
