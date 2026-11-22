> parent: TASK-GOV-V3-G4-MIGRATE-20261111 · owner: Codex · board: yes
# 2026-11-10 Closeout Freeze and Integration Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Freeze concurrent writes, register every live unaccounted worktree, converge all accepted changes into one R2 integration candidate, and only then request mainline merge.

**Architecture:** Governance and evidence are recorded first. Independent validation lanes run against one immutable R2 SHA. Only reviewed commits are cherry-picked into R2; final verification and independent review gate the main merge.

**Tech Stack:** Git worktrees, Node 24, npm, repository governance scripts, local/Hosted verification, Desktop/Native checks.

**Spec:** `docs/changes/2026-11-10-closeout-freeze/spec.md`

## Global Constraints

- Preserve every dirty worktree; no reset, clean, deletion, force merge, or overwrite.
- `docs/governance/task-ledger.json` is the task source; `TASK_LEDGER.md` is generated.
- All UI changes remain Figma-first and token-gated.
- Local PASS, fixture PASS, and isolated evidence do not upgrade real Provider, Hosted, Desktop, signing, clean-machine, or product acceptance.
- R2 is the only integration target: `integration/TASK-INTEGRATION-CANDIDATE-R2-20261110 @ a45547e6`.

## Review Focus

- Dirty-file loss or accidental overwrite — verify every frozen tree and preserve status snapshots.
- Candidate ancestry drift — verify every accepted commit is based on or cherry-pickable onto R2.
- Scope leakage — verify each cherry-pick touches its registered task files only.
- False completion — verify Hosted, Native, real Provider, signing, clean-machine, Figma and pixel evidence separately.
- Governance drift — regenerate the ledger view and run rules/ledger checks after every registration batch.

### Task 1: Freeze and snapshot

**Files:**
- Create: `docs/changes/2026-11-10-closeout-freeze/intent.md`
- Create: `docs/changes/2026-11-10-closeout-freeze/spec.md`
- Create: `docs/changes/2026-11-10-closeout-freeze/verification.md`
- Create: `output/closeout-freeze-20261110/freeze-report.md`

- [x] Record the 55 worktrees, 50 dirty main paths, and 32 conflict warning.
- [x] Hard-freeze every dirty tree and every conflict participant.
- [ ] Re-run the snapshot immediately before each later merge batch.

### Task 2: Register every unaccounted worktree

**Files:**
- Create: `docs/governance/unregistered-worktrees-20261110.json`
- Modify: `docs/governance/task-ledger.json`
- Modify: `docs/governance/TASK_LEDGER.md` (generated)

- [x] Add one TODO/NOT_VERIFIED record per live worktree missing a task ID.
- [x] Preserve branch, path, HEAD prefix, dirty state, and classification.
- [ ] Resolve each TODO into an existing canonical task, an independent task, or explicit archival disposition.

### Task 3: Establish the unique candidate

**Files:**
- Worktree: `D:/kk-studio/.worktrees/TASK-INTEGRATION-CANDIDATE-R2-20261110`
- Branch: `integration/TASK-INTEGRATION-CANDIDATE-R2-20261110`

- [x] Create R2 from `a45547e6`.
- [x] Keep old `e2252bd3` candidate read-only as historical evidence.
- [ ] Keep R2 clean between accepted cherry-picks.
- [ ] Bind every evidence receipt to the exact R2 SHA.

### Task 4: Run independent validation lanes in parallel

- [ ] Governance lane: `npm run governance:check`, `npm run rules:check`, `npm run delivery:check`.
- [ ] UI/Figma lane: Figma readback, `npm run ui:check`, `npm run tokens:check`, current 04/05 state evidence.
- [ ] Storage/security/Agent lane: storage tests, source provenance, dependency advisory and host injection checks.
- [ ] Desktop/Native lane: build receipt, TaskHost, install lifecycle, signature, clean-machine and Hosted checks.

Each lane returns a bounded commit or a failure report; no lane may merge directly to main.

### Task 5: Sequentially integrate accepted commits

- [ ] Review each lane's diff against its registered task record.
- [ ] Cherry-pick only commits whose scope and evidence are independently accepted.
- [ ] Run the focused gate after each cherry-pick and record the new R2 SHA.
- [ ] Stop on any conflict or gate regression; preserve the failing receipt.

### Task 6: Final closeout gate

- [ ] Run full `npm run verify` on the final R2 SHA.
- [ ] Re-run Hosted verification against that exact SHA.
- [ ] Obtain independent SHA review with no P0/P1 findings.
- [ ] Update PROJECT_STATE, AI_HANDOFF, active-work, task ledger and evidence.
- [ ] Request approval to merge R2 into main; only after approval merge and reclaim eligible trees.

## 运行环境约束

- `test:agent` 与完整 `verify` 必须使用干净临时 `CODEX_HOME`，避免用户机器旧 `config.toml` 污染 Codex provider-config 测试。
- 发现旧用户配置错误时只能记录为环境污染，不能修改用户配置或把该结果算作产品回归。

## 当前阻断记录

- `output/r2-format-audit-20261110/report.md`：30 个格式失败全部属于产品/测试/非治理存量，治理证据范围交集为 0，未自动格式化。
- UI composer 652×158 已按当前证据修正测试断言；Provider 字段和渠道数量保持独立契约任务。

## UI 契约轨

- `TASK-UI-CONTRACT-FIX-R2-20261110`：composer 652×158。
- `TASK-UI-CONTRACT-R2-20261110`：Provider 高级字段展开、4 渠道、隐藏模型目录按钮。
- 两轨均只改测试契约，没有改产品 UI。
