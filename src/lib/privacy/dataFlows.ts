/**
 * Every place KaiWriter can send data, in one list. Settings shows it under
 * "Where your data goes", and a unit test fails if the code or the site's
 * Content-Security-Policy can reach a host that is not listed here.
 *
 * Wording rule: say what actually happens, including the optional online parts.
 * No "never leaves your device" promise while optional online services exist.
 */
export type FlowKind = 'local' | 'online' | 'sync' | 'ai';

export const FLOW_KIND_LABEL: Record<FlowKind, string> = {
  local: 'On this device',
  online: 'Optional online processing',
  sync: 'Cloud synchronisation',
  ai: 'External AI services',
};

export interface DataFlow {
  id: string;
  kind: FlowKind;
  name: string;
  /** Hosts the browser contacts for this. Empty for work done on the device. */
  hosts: string[];
  /** What is sent, in plain words. */
  sends: string;
  /** When it happens. */
  when: string;
  /** Available in this edition of KaiWriter. */
  available: boolean;
}

export const DATA_FLOWS: DataFlow[] = [
  { id: 'documents', kind: 'local', name: 'Documents, presentations, designs, calendar and settings', hosts: [], available: true,
    sends: 'Nothing. They are kept in this browser’s storage for this workspace.', when: 'Always.' },
  { id: 'proofread', kind: 'local', name: 'KaiProofread spelling, grammar and style checks, KaiLexicon and the thesaurus', hosts: [], available: true,
    sends: 'Nothing. The word lists are downloaded from KaiWriter’s own site once and then work offline.', when: 'Always.' },
  { id: 'files', kind: 'local', name: 'Opening, converting, OCR and exporting files (Word, PDF, PowerPoint, pictures)', hosts: [], available: true,
    sends: 'Nothing. Files are read and made in the browser.', when: 'Always.' },
  { id: 'app', kind: 'online', name: 'Loading and updating the app', hosts: ['kaiwriter.kainoter.com'], available: true,
    sends: 'Normal web requests for the app’s own files and the list of releases. Like any website, the hosting service sees your IP address and browser. No document content is sent.', when: 'When the app loads or checks for an update.' },
  { id: 'languagetool-premium', kind: 'online', name: 'LanguageTool Premium proofreading', hosts: ['api.languagetoolplus.com'], available: true,
    sends: 'The text being checked, with your LanguageTool account details.', when: 'Only after you sign in to your own LanguageTool account in Settings and ask for a check.' },
  { id: 'anthropic', kind: 'ai', name: 'Kai AI with your own Anthropic (Claude) key', hosts: ['api.anthropic.com'], available: true,
    sends: 'The text or description you asked for help with, and your key.', when: 'Only after you add your own key and agree for that request. The key is kept in this tab and forgotten on reload.' },
  { id: 'openai', kind: 'ai', name: 'Kai AI with your own OpenAI key', hosts: ['api.openai.com'], available: true,
    sends: 'The text or description you asked for help with, and your key.', when: 'Only after you add your own key and agree for that request. The key is kept in this tab and forgotten on reload.' },
  { id: 'share', kind: 'local', name: 'Send and share', hosts: [], available: true,
    sends: 'KaiWriter prepares the files. Your email app or the device’s share menu sends them, only when you choose to.', when: 'When you press Send or Share.' },
  { id: 'sync', kind: 'sync', name: 'Sign-in and cloud sync between devices', hosts: [], available: false,
    sends: 'Not available in this edition. Move work between devices with a workspace backup file.', when: 'Never in this edition.' },
];

/** Hosts the app may contact, from the list above. */
export const ALLOWED_HOSTS = [...new Set(DATA_FLOWS.flatMap((f) => (f.available ? f.hosts : [])))];
