# UI contract fix verification

- Base SHA: `dc9242b86ec1095a64a57dcd0ca945c092f0adbd`
- Changed file: `tests/browser/figma-483-ui.spec.ts` only (`156 → 158`).
- `npm run build`: PASS.
- `npx playwright test tests/browser/figma-483-ui.spec.ts --grep "Figma 483 首页输入保持紧凑尺寸" --reporter=line`: 1 passed.
- Provider fields and channel tablist failures were not changed; they require a separate current design/product contract decision.

## 2026-11-27 现场验收补证

在隔离树按原提交 `dc3e05efbd0d56a1ad38a81e91357dc2456d29fc` 构建历史版本。原有首页用例 1/1 通过，现场读回 652 × 158。新收据不用于声明当前 Pen 的首页几何，也不延伸原 Provider 跟进范围。原始回放日志 SHA-256 为 `8a96a1a06adba4bfceb24b190120d2d95a8e3479b40aaa330c7222a6b1654684`。

[本轮场景与附件](acceptance/round-1.json)。
