# @kainoter/kaihub-language

The KaiHub language platform manifest and update client. See `docs/KAIHUB_LANGUAGE_PLATFORM.md`.

```ts
import { fetchManifest, planUpdate, applyUpdate } from '@kainoter/kaihub-language';

const manifest = await fetchManifest('https://kaiwriter.kainoter.com');
const plan = planUpdate({ manifest, installed: await store.installed(), platform: 'web', app: 'kainotes', appVersion: '2.3.0', policy: { automatic: true } });
if (plan.action === 'update') await applyUpdate(plan, { site: 'https://kaiwriter.kainoter.com', store });
```

`store` is the app's own `LanguageStore` (Cache Storage, IndexedDB or files). `commit` must switch
releases in one step. `createMemoryStore` is a reference implementation.
