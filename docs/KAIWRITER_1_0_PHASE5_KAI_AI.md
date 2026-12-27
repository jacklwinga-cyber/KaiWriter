# KaiWriter 1.0, Phase 5: Kai AI routing, cost controls and on-device AI

Date: 27 December 2026.

## 1. Where text can leave the device (audit)

I searched the source for every network call that can carry the person's text:

| Feature | Goes to | When | Limit |
|---|---|---|---|
| Rewrite with AI (editor) | Anthropic or OpenAI, with the person's own key | Key added, box ticked, style button pressed | Shared daily limit (new) |
| Rewrite in KaiStudio text boxes | Same | Same | Shared daily limit (new) |
| KaiPresent slide help and outlines | Same | Same | Shared daily limit (was KaiPresent's own) |
| KaiStudio compositions, palettes, pictures | Same (pictures: OpenAI only) | Same | Shared daily limit (was KaiStudio's own); a picture counts 4 |
| Brand wording and logo ideas | Same | Same | Shared daily limit (new) |
| LanguageTool Premium proofreading | LanguageTool, with the person's own account | Account added, box ticked, check pressed | LanguageTool's own |

Not reachable in this build: the free LanguageTool and Kai server calls in `writingAssist.ts`. They only run when `LOCAL_ONLY` is false, and it is `true` (`src/lib/deploymentMode.ts`).

**Finding: there is no automatic or hidden switch to an online service.** Each path needs three things:
- a key, which is kept in memory for that tab only;
- a ticked consent box;
- a press of the button.

Typing-time proofreading always runs offline.

A browser test now checks that no request goes to Anthropic, OpenAI or LanguageTool while someone writes, proofreads and opens Settings.

## 2. Routing order (`src/lib/kaiAI/route.ts`)

Each kind of help uses the first of these that can do it:

1. KaiProofread rules (spelling, grammar, clarity and tone)
2. KaiLexicon word data (thesaurus)
3. The person's own words, kept on the device (word suggestions while typing)
4. An AI model on this device. None is offered yet (see section 4).
5. A Kai AI service run by Prowire.io. It doesn't exist: it would need hosting, so its cost has to be approved by the owner first.
6. The person's own Anthropic, OpenAI or LanguageTool account

Only 5 and 6 send text, and only with a key and consent for that request. Proofreading, synonyms and word suggestions stay on the device even when an AI key is added. The only exception is when the person turns on their own LanguageTool Premium account. The tests check every combination.

**Settings ▸ Where your text goes · Kai AI** shows a table with:
- each kind of help;
- what it runs on now;
- whether it can go online: "Never", "Only if you add a key" or "Only when you tick the box".

## 3. Cost controls

- **One daily limit for all AI requests on the device** (`src/lib/kaiAI/usage.ts`). Before this, KaiPresent and KaiStudio each had their own limit, and Rewrite and Brand had none.
- The default is 20 a day and the maximum is 200. Setting it to 0 switches every AI request off.
- Requests are at least 8 seconds apart.
- A request is counted before it is sent, because a provider may charge even if the reply fails.
- The old KaiPresent and KaiStudio counts are carried over once. The lower of the two limits is kept, and today's use from both is added together.
- KaiPresent's usage box and KaiStudio's limit now show the shared limit.
- Rewrite and Brand never reuse an earlier answer, so asking again gives a new wording. KaiPresent still reuses the answer to an identical request made within 30 minutes, at no cost.
- Token counts are estimates. The provider's own dashboard is the only record of what was charged.

## 4. On-device AI model

The best small open model from the earlier research was measured again today: Qwen3 0.6B (Apache-2.0 licence, 8-bit). This time it was run on the frozen held-out set, which was not used for tuning, and its peak memory was recorded. It ran on one CPU thread in this cloud machine.

| | KaiProofread rules | Qwen3 0.6B |
|---|---|---|
| Held-out mistakes corrected exactly (fresh set, 60) | 70% | 65% |
| Correct sentences changed (fresh set, of 90) | **0** | 15 (17%) |
| Correct sentences changed (older held-out set, of 88) | 0 | 5 |
| Correct news sentences changed (of 100) | 0 | 59 |
| Time per sentence | under 1 ms | 1.3 to 3.7 s |
| Peak memory | about 50 MB | **2.4 GB** |

**Result: it fails the quality bar** of changing at most 2% of correct sentences. No model is offered and nothing is downloaded.

**On an 8 GB Mac: not tested**, because no Mac was connected to this session.
- 2.4 GB should fit in 8 GB of memory alongside a browser, but that is an estimate.
- Speed on Apple silicon was not measured.
- Testing it on the Mac is only worth doing once a model passes the quality bar.

## 5. Deferred

- **Selling Kai AI as an API** is deferred, as the brief says.
- **A Prowire.io-hosted Kai AI service** needs hosting, so it needs the owner's approval of the cost.

## Checks

- 9 new unit tests in `kaiAIRouting.test.ts`, covering routing and the shared limit.
- 1 new browser test, covering:
  - the Settings table;
  - the limit surviving a reload;
  - nothing being sent to an AI service.
- Full unit suite: all pass.
