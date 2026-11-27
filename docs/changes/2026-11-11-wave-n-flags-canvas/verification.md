# Wave N 验证

## PASS

- `npm run typecheck`：PASS。
- `node --import ./tests/support/public-entry-loader.mjs --test tests/unit/featureFlags.test.ts tests/unit/taskWorkbenchFlags.test.ts`：10/10 PASS，默认 Planner/Export 仍关闭，显式 `KK_FF_*` 语义保持。
- `npm run ui:check`：339 文件、0 违规；`tokens:check`：0 regressions、0 strict issues。
- `npm run test:ui:task-workbench -- --workers=1 --retries=0 --grep "阶段计划"`：1/1 PASS，证明显式 Vite harness 能让 Planner 旧契约运行。

## PARTIAL / BLOCKED

- 同一 harness 下 `--grep "阶段计划|审批阻断"`：Planner 1/1 PASS；Export 场景仍在 `tests/browser/task-workbench.spec.ts:37` 的 Provider `接口地址` 可见性断言阻塞。该 Provider 契约没有本轮 Figma 支持，未修改。
- `node node_modules/@playwright/test/cli.js test tests/browser/canvas-screen-composer.spec.ts --workers=1 --retries=0 --timeout=10000`：390/320 均失败，`getByTestId("image-composer").getByRole("button", { name: "自适应 · 1K · 最小" })` 不存在/不可见。
- 当前 Figma session `6d3bd688-9c33-458d-b204-cc078931ec81`，文件 `ZiadpErDoFweCjG3uHjkM3`，页面 `05 · 手机页面与交互`（`91:11`）明确写明“手机与小平板不提供画布入口”。该读回不支持补 mobile Canvas 控件；Canvas 继续 BLOCKED，未改产品或测试。

## 2026-11-27 生产浏览器复验

生产构建源为 `cc92ff9425e72618049793c17bf1f4e2f0b777cc`。默认工作台开关断言通过，显式工作台构建 25 项通过。旧 Provider 入口阻塞所对应的审批与导出用例已按现行入口通过。当前 Pen 的 cmpf_2h 为窄版画布输入，生产浏览器的 320 和 390 两种宽度均完成触摸、参数与回焦场景。原 Figma 时期的失败与限制保留在上文。

运行回执为 `5d2cb122-377c-4a5b-a1a7-998678fbdf42`（SHA-256 `84c61e3b4739c614e25410135e121241256973959c70d1d02ae07956dbbd2914`），`f66b281f-b87b-4f3e-8d4b-ec3734fb9f93`（SHA-256 `7d91ffae63a90baeb8b1d4d11e3dfe7b3ba0f1cb3f4678374933e4e93b8802b7`）。[截图与本轮验收](acceptance/round-1.json)
