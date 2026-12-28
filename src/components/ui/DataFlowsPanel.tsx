/** Settings: every place KaiWriter can send data, grouped as on-device, optional online, sync and AI. */
import { DATA_FLOWS, FLOW_KIND_LABEL, type FlowKind } from '../../lib/privacy/dataFlows';

const ORDER: FlowKind[] = ['local', 'online', 'ai', 'sync'];

export function DataFlowsPanel() {
  return (
    <details>
      <summary>Where your data goes</summary>
      <p style={{ fontSize: 12, lineHeight: 1.6 }}>
        Writing, proofreading, editing and managing documents work on this device, offline once the app has loaded.
        A few optional services go online, and only when you set them up and ask. This is the complete list.
      </p>
      {ORDER.map((kind) => (
        <section key={kind} aria-label={FLOW_KIND_LABEL[kind]}>
          <h4 style={{ margin: '10px 0 4px', fontSize: 13 }}>{FLOW_KIND_LABEL[kind]}</h4>
          <ul style={{ fontSize: 12, lineHeight: 1.6, margin: 0, paddingLeft: 18 }}>
            {DATA_FLOWS.filter((f) => f.kind === kind).map((f) => (
              <li key={f.id}>
                <strong>{f.name}</strong>{f.available ? '' : ' (not available)'}. {f.sends} <em>{f.when}</em>
                {f.hosts.length > 0 && <> Goes to: {f.hosts.join(', ')}.</>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </details>
  );
}
