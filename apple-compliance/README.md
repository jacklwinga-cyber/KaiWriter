# KaiWriter Apple release gates

Priority 3. Writing and document editing.

App Store snapshot on 14 October 2026: No matching listing verified. Confirm bundle identity/platform before a release decision.

Next action: Separate Stripe web billing from native digital purchases; audit Anthropic sharing, retention, local/offline editing and sandbox packaging.

Run `sh apple-compliance/check-release.sh` from the repository root before an owner submission. This returns a nonzero exit while evidence is missing or stale. Use `--candidate PATH` for separate platform/channel candidates. Policy and validator are self-contained in this folder; the portfolio root `AppleCompliance/README.md` contains the shared legal checklist.

The check never uploads or submits. Existing publishing scripts have not been rewritten to impose App Store gates on direct macOS/web distribution. Use this gate as a required step in your App Store release procedure.
