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
