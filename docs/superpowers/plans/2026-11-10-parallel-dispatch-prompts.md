> parent: TASK-GOV-V3-G4-MIGRATE-20261111 · owner: Codex · board: yes
# R2 Parallel Dispatch Prompt Pack

> Base candidate: `integration/TASK-INTEGRATION-CANDIDATE-R2-20261110 @ 8fb8a3f2`
> Every lane must start from the current R2 HEAD, use a fresh worktree, and return either a bounded commit or a blocker report. Never write R2 directly.

## Lane A — Format and Desktop delivery

**Prompt**

You own `PARALLEL-A-FORMAT-DESKTOP-20261110`.

Start from the exact R2 HEAD. Create two isolated worktrees or two sequential bounded commits:

1. **Format gate:** run `npm run format:check`, capture the exact 30-file list, and intersect it with the task's allowed change scope. If a file is part of the current R2 task scope, apply Prettier only to that file and run its focused checks. Do not format unrelated product, test, or historical files. If no file is safely in scope, return a blocker report only.
2. **Desktop delivery:** run `npm run build`, `npm run client:check`, `npm run client:build`, `npm run agent:install`, `npm run client:taskhost:test`, then attempt `npm run client:installer`, `npm run client:installer:receipt`, `npm run client:installer:verify`, and `npm run client:installed:verify` when prerequisites exist. Bind every receipt to the exact R2 SHA. Do not reuse old receipts, modify user installs, or claim Hosted/signing/clean-machine success without fresh evidence.

Allowed files: only the exact format files proven in scope, `docs/changes/<lane>/`, `docs/governance/task-ledger.json`, generated `TASK_LEDGER.md`, and `docs/PROGRESS.md`.

Success: bounded commit, clean worktree, focused checks, delivery/governance/rules checks. Failure: preserve raw receipt and return precise blocker.

## Lane B — Figma/UI/runtime evidence

**Prompt**

You own `PARALLEL-B-FIGMA-UI-20261110`.

Start from the exact R2 HEAD in a new worktree. Inspect current Figma evidence and existing UI reports before editing. Cover:

- 04/05 settings pages and current component mapping.
- Six-state interaction evidence at 390/1099/1920.
- Pixel-baseline inventory; never call missing baselines PASS.
- Current browser tests after the two contract fixes; retain failures for Provider/OAuth, Native, full-window and real-device gaps.
- `design/figma-component-map.json` only when a current Figma node and readback support the change.

Do not modify product UI or weaken assertions without current Figma evidence. Prefer evidence-only change packages. Run `npm run ui:check`, `npm run tokens:check`, `npm run typecheck`, `npm run lint`, focused Playwright, and build as applicable.

Success: bounded evidence commit, exact SHA, explicit PASS/PARTIAL/BLOCKED matrix, clean worktree. Failure: blocker report with the missing Figma/device/permission prerequisite.

## Lane C — Storage, security, provider and unregistered-task triage

**Prompt**

You own `PARALLEL-C-STORAGE-SECURITY-PROVIDER-20261110`.

Start from the exact R2 HEAD in a new worktree. Work in independent sublanes:

1. Storage/provenance: companion import, migration origins, project-package tests, vendor manifest byte/SHA/source checks.
2. Security/runtime: vendor and runtime package versions, lockfile integrity, five advisories, fixed upstream SHA, and whether the dirty main runtime tree can be represented by a bounded source fingerprint.
3. Provider/cost: task cost receipts, DPAPI/Tauri wiring, real-provider prerequisites. Do not make real billing calls without explicit external authorization; mark BLOCKED instead.
4. Unregistered task clusters: BP, PH1, PH2, RELEASE, DOCS, Figma, Storage and Integration worktrees. Map each to an existing canonical task, an independent task, or archival disposition. Preserve dirty state.

Allowed files: focused source/manifest files only when the root cause is deterministic, plus `docs/changes/<lane>/`, `docs/governance/task-ledger.json`, generated `TASK_LEDGER.md`, and evidence output. Never use `npm audit fix --force`, never copy dirty main code into R2, and never upgrade a fixture to REAL/DONE.

Success: bounded commit(s), focused tests, audit receipt, governance/rules/delivery checks. Failure: precise blocker and required external condition.

## Final merge protocol (root only)

- Review every lane diff against its task record.
- Cherry-pick only accepted commits into R2 in lane order: A → B → C.
- After each cherry-pick, run focused gate plus governance/rules/delivery.
- Run full verify with isolated `CODEX_HOME` only after lane commits are present.
- Hosted, independent SHA review, signing, clean-machine, real Provider and main merge remain separate gates.
