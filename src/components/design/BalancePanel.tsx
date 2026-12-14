import { useMemo } from 'react';
import { analyseBalance } from '../../lib/design/balance';
import type { Artboard } from '../../lib/design/model';

const LEVEL = { problem: 'Problem', warning: 'Check', info: 'Note' } as const;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Visual balance and text contrast for the current artboard, updating as you edit. */
export function BalancePanel({ artboard, onSelect, onClose }: { artboard: Artboard; onSelect: (nodeId: string) => void; onClose: () => void }) {
  const r = useMemo(() => analyseBalance(artboard), [artboard]);
  const ratio = artboard.w / artboard.h;
  const W = 140; const H = Math.round(Math.min(180, Math.max(60, W / ratio)));
  return (
    <div className="kw-ds-export kw-ds-print kw-ds-balance" role="dialog" aria-label="Balance and contrast" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <h3>Balance and contrast · {artboard.name}</h3>
      <div className="kw-ds-row kw-ds-balance-top">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Visual weight centre at ${pct(r.centroid.x)} across and ${pct(r.centroid.y)} down`}>
          <rect x="0.5" y="0.5" width={W - 1} height={H - 1} fill={artboard.background ?? '#FFFFFF'} stroke="#9ca3af" />
          {r.quadrants.map((q, i) => <rect key={i} x={(i % 2) * W / 2 + 1} y={Math.floor(i / 2) * H / 2 + 1} width={W / 2 - 2} height={H / 2 - 2} fill="#2563eb" opacity={Math.min(0.55, q * 0.9)} />)}
          <path d={`M${W / 2} 0V${H}M0 ${H / 2}H${W}`} stroke="#9ca3af" strokeDasharray="3 3" />
          <circle cx={r.centroid.x * W} cy={r.centroid.y * H} r="6" fill="#d97706" stroke="#fff" strokeWidth="2" />
        </svg>
        <div>
          <p className="kw-ds-balance-score"><b>{r.score}</b>/100</p>
          <p className="kw-ds-hint">{r.verdict}</p>
          <p className="kw-ds-hint">Weight: top {pct(r.quadrants[0] + r.quadrants[1])}, bottom {pct(r.quadrants[2] + r.quadrants[3])}, left {pct(r.quadrants[0] + r.quadrants[2])}, right {pct(r.quadrants[1] + r.quadrants[3])}. Empty space: {pct(r.whitespace)}.</p>
        </div>
      </div>
      <div className="kw-ds-preflight" aria-label="Text contrast">
        <div className="kw-ds-row"><strong>Text contrast (WCAG)</strong></div>
        <ul>{r.texts.map((t) => (
          <li key={t.nodeId} className={t.ratio === null ? 'is-info' : t.ratio < t.needed ? 'is-error' : ''}>
            <button type="button" onClick={() => onSelect(t.nodeId)}><b>{t.ratio === null ? 'Check' : `${t.ratio.toFixed(1)}:1`}</b> “{t.text}” on {t.against}{t.ratio !== null && (t.ratio >= t.needed ? ' · passes' : ` · needs ${t.needed}:1`)}</button>
          </li>))}</ul>
        {!r.texts.length && <p className="kw-ds-hint">No text on this artboard.</p>}
      </div>
      {r.issues.length > 0 && <div className="kw-ds-preflight" aria-label="Suggestions">
        <div className="kw-ds-row"><strong>Suggestions</strong></div>
        <ul>{r.issues.map((i, k) => <li key={k} className={i.level === 'problem' ? 'is-error' : i.level === 'warning' ? 'is-warning' : ''}><button type="button" disabled={!i.nodeId} onClick={() => i.nodeId && onSelect(i.nodeId)}><b>{LEVEL[i.level]}</b> {i.message}</button></li>)}</ul>
      </div>}
      <div className="kw-ds-row"><button type="button" onClick={onClose} autoFocus>Close</button></div>
    </div>
  );
}
