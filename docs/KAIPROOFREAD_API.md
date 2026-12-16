# KaiProofread API: design for an optional commercial service

**Status: design only.** Nothing here is deployed, and no paid service, database or account
has been created. Building it needs the owner's approval of the costs and terms below.

## Why it is cheap to run
The engine is plain TypeScript with no AI model and no dependencies. A check is CPU work
measured in milliseconds (`docs/KAIPROOFREAD_BENCHMARKS.md`: a 5,000-word document in well
under a second on one core). There is no per-request provider bill, unlike AI rewriting.

## Shape
| | |
| --- | --- |
| Endpoint | `POST /v1/proofread` with `{ text, language, tone?, checks? }` |
| Response | exactly the engine's `ProofreadResult` (`engine`, `language`, `findings`, `readability`, `tone`), so SDK users and API users get the same shape |
| Limits | 20,000 characters per request; longer text is rejected, not cut short |
| Auth | `Authorization: Bearer kp_live_…` keys, stored only as SHA-256 hashes; one key per app, revocable |
| Metering | count of requests and characters per key per day; no text stored or logged |
| Rate limits | per key, per minute and per day; free tier lower than paid |
| Versions | `/v1` follows the engine's semantic versioning; a major engine version is a new path |

## Hosting options
1. **Serverless function next to an existing app** (Vercel or Supabase Edge Functions).
   Smallest to build. Note that Vercel's Hobby plan is for non-commercial use, so a paid API
   would need a Pro (or higher) team plan.
2. **A small always-on container** (Fly.io, Railway, Cloud Run). Predictable monthly cost, and
   the dictionaries stay loaded in memory between requests.

Either way a database is needed only for keys and daily counters (the existing Supabase
project used by the KaiKeys writing service already has the pattern: hashed caller, daily
counter).

## Privacy rules (same as the apps)
- Text is processed in memory and never written to logs, analytics or storage.
- No AI provider is called. Online AI rewriting stays a separate, opt-in feature.
- The API must not be used to check passwords or other sensitive fields; the docs say so.

## Decisions needed before building
1. Hosting option and plan (and who pays for it).
2. Pricing: free tier size, paid tiers, and how customers pay.
3. Terms of service and a data-processing statement for business customers.
4. The package name and licence, if the SDK is also published to npm.
