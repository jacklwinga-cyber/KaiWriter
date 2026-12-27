/** What KaiWriter's optional AI requests have used on this device (one limit shared by every AI feature), and a history. */
import { useState } from 'react';
import { clearHistory, estimateTokens, MAX_DAILY_LIMIT, MIN_GAP_MS, readUsage, setDailyLimit } from '../../lib/present/aiUsage';

const when = (t: number) => new Date(t).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });

export function AiUsageBox({ tick = 0 }: { tick?: number }) {
  const [, setN] = useState(0);
  void tick;
  const u = readUsage();
  const sent = u.history.reduce((n, h) => n + h.sentChars, 0), got = u.history.reduce((n, h) => n + h.receivedChars, 0);
  return (
    <details className="kw-kp-usage">
      <summary>Usage and limits: {u.used} of {u.limit} today</summary>
      <p className="kw-ds-hint">
        Requests go only when you press a button, never while you type, move or resize. Each counts once, even if it fails, and requests are at least {MIN_GAP_MS / 1000} seconds apart.
        Asking the same thing again within half an hour reuses the first answer at no cost. There is no automatic switch to another service.
      </p>
      <label>Daily limit on this device<input type="number" min={0} max={MAX_DAILY_LIMIT} value={u.limit} onChange={(e) => { setDailyLimit(Number(e.target.value)); setN((x) => x + 1); }} /></label>
      <p className="kw-ds-hint">
        In the last {u.history.length} request{u.history.length === 1 ? '' : 's'}: about {estimateTokens(sent).toLocaleString('en-GB')} tokens sent and {estimateTokens(got).toLocaleString('en-GB')} received
        (an <b>estimate</b> from the length of the text). Your provider bills your account; its dashboard shows what you were actually charged.
      </p>
      {u.history.length > 0 && <>
        <table className="kw-kp-usage-table">
          <thead><tr><th>When</th><th>Request</th><th>Service</th><th>Result</th></tr></thead>
          <tbody>{u.history.slice(0, 10).map((h, i) => <tr key={i}><td>{when(h.at)}</td><td>{h.action}</td><td>{h.provider === 'openai' ? 'OpenAI' : 'Anthropic'}</td><td>{h.outcome === 'cached' ? 'Reused' : h.outcome === 'ok' ? 'Done' : h.outcome === 'cancelled' ? 'Cancelled' : 'Failed'}</td></tr>)}</tbody>
        </table>
        <button type="button" onClick={() => { clearHistory(); setN((x) => x + 1); }}>Clear history</button>
      </>}
    </details>
  );
}
