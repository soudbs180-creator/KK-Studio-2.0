# UI runtime lane verification

- Candidate SHA: `015ec0977e50a420d7ade9580398bf0af3eef768`
- `npm ci --ignore-scripts`: PASS; dependency audit reported 13 existing vulnerabilities (10 moderate, 3 high), not changed here.
- `npm run ui:check`: PASS — 339 files, 0 violations; Figma advisory inventory remains 262 items.
- `npm run tokens:check`: PASS — 0 regressions, 0 strict issues; legacy findings remain.
- `npm run typecheck`: PASS.
- `npm run lint`: PASS — downstream rules/version/governance/features/markdown/index/snapshot/doc-command/footgun checks passed; code-health is advisory.
- `npm run build`: PASS; Vite emitted existing chunk-size/dynamic-import warnings.
- `npx playwright test tests/browser/settings-latest-layout.spec.ts tests/browser/figma-483-ui.spec.ts tests/mobile-web/entry.spec.ts --reporter=line`: 23 tests, 19 PASS, 4 FAIL.

Failures retained:

1. `tests/browser/figma-483-ui.spec.ts:50`: expected composer 652x156, runtime 652x158. Current Figma evidence conflicts with the older 652x156 record; no assertion change made.
2. `tests/browser/figma-483-ui.spec.ts:117`: provider field resolves but is not visible after selecting `官方直连 API`.
3. `tests/browser/settings-latest-layout.spec.ts:211`: model field resolves but is not visible after selecting `官方直连 API`.
4. `tests/browser/settings-latest-layout.spec.ts:243`: expected tablist `5 大模型接入渠道` is absent.

No product code or test assertion was changed. Pixel baselines, Native/full-window, real Provider/OAuth, signing, clean-machine and physical-device evidence remain NOT_VERIFIED.

## 2026-11-27 现场验收补证

在 `9976efc480a336e9d9b44021adbe205155f43c97` 上复跑原三组规格：Edge 对应两组 23 项通过，Mobile Web 入口 22 项通过，零重试。Edge 运行 `93d1c2f5-3373-44cd-a17f-fbbfecb52be4`，报告 SHA-256 为 `a888d0b474f56f2ac7659faacf9336a77bb97b39c3b70855f5cb518526dfabd0`。移动报告 `bac355be-c2c6-49bd-ab1a-1026ec03372c` SHA-256 为 `56abf18a78c966ac4a3ca12241ed8f2c29a4f481e0e82b023809fc86f2331107`。原 19/23 结果及旧设计依据保留。Native、实体设备、真账户及签名仍需独立凭据。

[本轮场景与附件](acceptance/round-1.json)。
