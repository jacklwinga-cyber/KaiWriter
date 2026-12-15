# KaiWriter: what data goes where

_Describes the code deployed at kaiwriter.kainoter.com as of 15 December 2026 (version 0.3.0).
Use it to write or check the public privacy policy. It is not itself a legal policy._

## Summary

- **Device-only edition.** The deployed app is built with `LOCAL_ONLY = true`
  (`src/lib/deploymentMode.ts`). There are no KaiWriter accounts, no cloud sync and no
  KaiWriter server functions. Documents, designs, brand profiles and settings stay in the
  browser on the device.
- **Online services are optional and use the person's own account.** Online proofreading
  (LanguageTool Premium) and AI (Anthropic or OpenAI) work only after the person enters their
  own key and ticks a consent box. Only the text or description being processed is sent,
  straight from the browser to that provider. KaiWriter never sees it.
- **The browser enforces this.** The site's Content Security Policy only allows connections
  to KaiWriter's own host, `api.languagetoolplus.com`, `api.anthropic.com` and
  `api.openai.com`. Any other destination is blocked by the browser.
- **No analytics or tracking scripts** are loaded. Vercel Web Analytics and Speed Insights are
  registered on the project but their scripts are not in the app, so they collect nothing.

- **Word data is downloaded from KaiWriter's own site.** The thesaurus and subject word packs
  (KaiLexicon) are plain files fetched from kaiwriter.kainoter.com when first used; no word or
  document text is sent anywhere to look a word up.

## Data stored on the device

| Data | Where | Notes |
|---|---|---|
| Documents, folders, trash | IndexedDB | Per workspace (Guest or a PIN profile). Trash is kept until emptied |
| Version history | IndexedDB | History settings limit (default 50 per document) |
| Crash-recovery copies | localStorage; IndexedDB (`kaiwriter-recovery-spill`) for copies too large for localStorage | Removed once the document is saved |
| KaiStudio designs, versions, recovery drafts | IndexedDB / localStorage | Per workspace |
| Brand profiles, Logo Studio, Business Card and Print Studio drafts | localStorage, per workspace | Older device-wide drafts are copied into the first workspace that opens them |
| Personal dictionary, preferences, consent choices | localStorage, per workspace | |
| PIN | A salted hash, never the PIN itself | "Clear profile" removes it |
| AI usage count (requests per day, no text) | localStorage | Enforces the daily AI limit on this device |

**What clearing browser data does:** clearing site data, or using a private window that is
then closed, deletes everything above. There is no copy anywhere else. Workspace Health warns
when storage passes 80% and 95% of the browser's quota (Settings ▸ Workspace protection &
updates). An encrypted checkpoint from the same panel is the way to keep a copy.

## Data sent to other services

| When | What is sent | To | Notes |
|---|---|---|---|
| Online proofreading, after connecting a LanguageTool Premium account and giving consent | The document or selected text (≤ 60,000 characters), language, the person's LanguageTool username and API key | LanguageTool Premium (`api.languagetoolplus.com`) | The credentials are kept in memory for the tab, never saved |
| Rewrite with AI, after entering a key and giving consent | Only the selected text, the chosen style and the proofing language | Anthropic or OpenAI, with the person's key | Key kept in memory for the tab only. That account is charged |
| KaiStudio AI (composition, palette, image, marketing wording, logo ideas, text rewrite), after consent | Only what the panel lists before sending: the description, artboard size, brand colour codes, the text box's text | Anthropic or OpenAI, with the person's key | Daily limit on the device (default 20, 0 turns AI off) |
| Live checking, Spelling & Grammar offline, Kai Assist | Nothing | n/a | Runs on the device |
| KaiStudio trace, background removal, drawing, export, PDF, Word export | Nothing | n/a | Runs on the device |
| KaiBrand Kit | Nothing automatically | Only where the person saves and sends the file | See `docs/KAIHUB_INTEGRATION.md` |
| Pictures in pasted web pages | Nothing | n/a | Pictures from other sites are replaced with "[External image omitted]" |
| Fonts | Nothing | n/a | Bundled with the app and served from KaiWriter's own host |

AI and proofreading requests are never made with passwords or other form fields: they send
only document text or text typed into the AI panel.

## User controls

- **Online checks:** off by default. They need a LanguageTool Premium account connected in
  Proofreading settings & add-ons, then the box "Send the chosen document text or selection and
  my API account details to LanguageTool Premium when I press Check".
- **AI:** off until a key is entered and consent is ticked; "Remove my API key" forgets it; the daily limit can be lowered to 0.
- **Version history:** History settings (limit, age, automatic snapshots; delete one or all).
- **Encrypted backup and restore:** Settings ▸ Workspace protection & updates ▸ Export encrypted
  checkpoint, and Unlock and restore a copy.
- **Delete:** delete documents and designs, empty the trash, Clear profile, or clear the site's data in the browser.
- **Delete a whole workspace:** Settings ▸ Workspace protection ▸ *Delete this workspace from this device*
  (type DELETE to confirm). It removes that workspace's documents, versions, comments, folders, brand
  profiles, designs, printer profiles, crash-recovery copies, encrypted checkpoints, cached imports,
  signatures and writing settings, and nothing belonging to other workspaces. Cloud copies are not
  touched. Fonts you added stay, because they are shared by every workspace on the device.
- **Cached conversions** of imported files are kept per workspace for 24 hours, so one workspace
  never reuses another's.
- Not in this edition: a one-click "download all my data" file. Documents can be exported one by one, and the encrypted checkpoint holds everything.

## Cloud edition (present in the code, switched off)

The code also contains a cloud edition (Supabase accounts and sync, Stripe billing, KaiWriter
server functions for AI and online pictures). It is not deployed: `LOCAL_ONLY` is `true`, and
the Content Security Policy would block those connections. Before switching it on, this
document must be rewritten for it, and these gaps closed:

- `template-assist` (Kai Assist online) had no consent step or daily limit.
- Edge function CORS allowed any origin (a valid sign-in was still required).
- Consent and version history were per browser, not per account.
