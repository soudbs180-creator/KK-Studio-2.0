> parent: TASK-GOV-V3-G4-MIGRATE-20261111 · owner: WorkBuddy · board: yes
# 2026-11-11 UI Blocker Dispatch Prompts

> Base: R2 current HEAD `475671a3`. Each lane uses a fresh worktree and returns a bounded commit or blocker.

## H — Project 390px trash hitbox

Inspect `tests/browser/project-lifecycle.spec.ts` and the current mobile/project UI. Reproduce the 390px trash hitbox failure. Only change product code if the interaction is genuinely broken under current Figma evidence; otherwise update stale test contract with evidence. Run focused Playwright, build, ui/tokens/typecheck. No broad responsive refactor.

## I — Canvas mobile recovery/pointer interception

Inspect `tests/browser/canvas-screen-composer.spec.ts`, recovery notice, pointer interception and mobile entry. Reproduce 390/320 failures. Fix the root interaction only if the recovery notice is stale or incorrectly blocks the current route; preserve recovery safety. Run focused mobile Playwright and build. Do not hide the notice or weaken the test.

## J — Task Workbench Provider/Plan contract

Inspect `tests/browser/task-workbench.spec.ts` and current Figma/settings evidence. Classify failures caused by old Provider visibility and Plan tab expectations. Update tests only when current contract evidence is explicit; update product code only when current Figma/runtime evidence proves a real regression. Run focused tests/build and preserve unsupported/blocked states.

Merge order: H → I → J. Each commit must pass governance/rules/delivery and bind evidence to R2.

## H/I/J wave

H/I 已合入 R2；J 保留为契约 blocker，等待显式 feature flag harness 和 Provider 决策。
