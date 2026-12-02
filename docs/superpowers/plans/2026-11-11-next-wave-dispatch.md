> parent: TASK-GOV-V3-G4-MIGRATE-20261111 · owner: Codex · board: yes
# 2026-11-11 R2 Next-Wave Dispatch Prompts

> Base: `integration/TASK-INTEGRATION-CANDIDATE-R2-20261110 @ 025f69cc`
> All lanes use fresh worktrees. Never write R2 directly. Return a bounded commit or blocker.

## D — Format debt gate

Run `npm run format:check` and capture the exact 30 files. Apply Prettier only to those files, with no semantic edits, no import reordering beyond Prettier, no test assertion changes, and no unrelated cleanup. Run `npm run format:check`, `npm run typecheck`, `npm test`, `npm run rules:check`, `npm run governance:check`, and `npm run delivery:check`. If any file is outside the declared R2 scope, split it into a separate task instead of formatting it. Return a bounded formatting-only commit or a blocker list.

## E — Desktop/Native/Hosted closeout

Run against the exact R2 SHA: `npm run build`, `npm run client:check`, `npm run client:build`, `npm run agent:install`, `npm run client:taskhost:test`. Investigate the hidden Provider field failure without changing product UI unless current Figma evidence supports a minimal fix. Then attempt installer receipt, installed verify, signature, clean WebView2/clean machine and Hosted checks. Never reuse old receipts, touch the existing user install, or claim Hosted success from local evidence.

## F — Runtime provenance/security

Run storage/companion/migration/project-package/cost/externalBridge focused tests. Audit vendor manifest bytes/SHA/sourceHead, body-parser/qs versions, five advisories, fixed upstream SHA, and the dirty main runtime tree. Create only a deterministic source/runtime fingerprint or manifest correction; do not copy dirty main into R2 and do not run `npm audit fix --force`. Real Provider/billing remains BLOCKED without authorization.

## G — Figma pixels/six-state matrix

Read current Figma evidence and existing reports. Build a 04/05/Settings/Task/Conversation/Project matrix for 390/1099/1920 and default/hover/active/selected/disabled/focus. Register missing pixel baselines as BLOCKED; do not invent PNG/JSON baselines. Only update component mappings or UI code with current Figma readback. Run ui/tokens/type/build and focused browser checks. Return evidence-only commit unless a minimal Figma-backed fix is proven.

## Merge order

D → E → F → G. After every cherry-pick: governance, rules, delivery, focused tests. Full isolated-CODEX_HOME verify, Hosted, independent SHA review and main merge remain final gates.
