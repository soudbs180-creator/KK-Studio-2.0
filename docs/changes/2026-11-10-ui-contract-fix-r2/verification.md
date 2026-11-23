# UI contract fix verification

- Base SHA: `dc9242b86ec1095a64a57dcd0ca945c092f0adbd`
- Changed file: `tests/browser/figma-483-ui.spec.ts` only (`156 → 158`).
- `npm run build`: PASS.
- `npx playwright test tests/browser/figma-483-ui.spec.ts --grep "Figma 483 首页输入保持紧凑尺寸" --reporter=line`: 1 passed.
- Provider fields and channel tablist failures were not changed; they require a separate current design/product contract decision.
