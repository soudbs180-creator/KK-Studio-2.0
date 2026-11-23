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
