/** Settings: where each kind of writing help runs, and the one daily limit for AI requests. */
import { useEffect, useState } from 'react';
import { AI_KEY_EVENT, anthropicKeyConnected } from '../../lib/aiRewrite';
import { openAIKeyConnected } from '../../lib/aiRewriteOpenAI';
import { premiumConnected } from '../../lib/languageToolPremium';
import { ALL_TASKS, TASK_LABEL, TIER_LABEL, canGoOnline, route, type AiTask } from '../../lib/kaiAI/route';
import { MAX_DAILY_LIMIT, readUsage, setDailyLimit } from '../../lib/kaiAI/usage';

const PROOF = new Set<AiTask>(['spelling', 'grammar']);

export function KaiAIRoutingPanel() {
  const [, bump] = useState(0);
  useEffect(() => {
    const sync = () => bump((n) => n + 1);
    window.addEventListener(AI_KEY_EVENT, sync);
    window.addEventListener('kaiwriter-premium-changed', sync);
    return () => { window.removeEventListener(AI_KEY_EVENT, sync); window.removeEventListener('kaiwriter-premium-changed', sync); };
  }, []);
  const aiKey = anthropicKeyConnected() || openAIKeyConnected();
  const u = readUsage();
  return (
    <details>
      <summary>Where your text goes · Kai AI</summary>
      <p style={{ fontSize: 12, lineHeight: 1.6 }}>
        Each kind of help uses the first engine in this order that can do it: KaiProofread rules, KaiLexicon word data, your own words,
        an AI model on this device, then an online service. Text is sent online only when you have added your own key and ticked the box for that request.
        There is no automatic switch to an online service.
      </p>
      <table style={{ fontSize: 12, borderCollapse: 'collapse', width: '100%' }} aria-label="Where each kind of help runs">
        <thead><tr><th style={{ textAlign: 'left' }}>Help</th><th style={{ textAlign: 'left' }}>Runs on</th><th style={{ textAlign: 'left' }}>Online?</th></tr></thead>
        <tbody>
          {ALL_TASKS.map((task) => {
            const key = PROOF.has(task) ? premiumConnected() : aiKey;
            const now = route(task, { localModel: false, firstParty: false, externalKey: key, consent: false });
            const online = canGoOnline(task);
            return (
              <tr key={task}>
                <td>{TASK_LABEL[task]}</td>
                <td>{now.tier ? TIER_LABEL[now.tier] : 'Your own AI account, when you choose'}</td>
                <td>{!online ? 'Never' : key ? 'Only when you tick the box' : 'Only if you add a key'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p style={{ fontSize: 12, lineHeight: 1.6 }}>
        No on-device AI model is offered yet: the small models tested so far changed too many correct sentences. Your keys stay in this tab and are forgotten when you reload.
      </p>
      <label style={{ fontSize: 12 }}>
        Daily limit for all AI requests on this device (used today: {u.used})
        <input type="number" min={0} max={MAX_DAILY_LIMIT} value={u.limit} style={{ width: 70, marginLeft: 8 }} onChange={(e) => { setDailyLimit(Number(e.target.value)); bump((n) => n + 1); }} />
      </label>
      <p style={{ fontSize: 12 }}>Set it to 0 to switch AI requests off. Your provider’s own dashboard shows what you were actually charged.</p>
    </details>
  );
}
