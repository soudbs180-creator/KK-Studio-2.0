# Verification

- `npm run ui:check`: PASS — 339 files, 0 violations.
- `npm run tokens:check`: PASS — 0 regressions, 0 strict issues.
- `npm run typecheck`: PASS.
- `npm run build`: PASS.
- `npm run lint`: BLOCKED by three inherited missing output evidence reports; no UI lint error preceded governance check.
- Focused `canvas-screen-composer.spec.ts`: both 390 and 320 remain blocked after opening: project card interception is cleared, but the `自适应 · 1K · 最小` control is not present/visible. No test weakened.

## 2026-11-27 生产浏览器复验

本轮使用隔离项目和生产构建 `cc92ff9425e72618049793c17bf1f4e2f0b777cc`，候选 `9976efc480a336e9d9b44021adbe205155f43c97` 与构建的非文档文件相同。交互靶点、保全状态与实际截图见 [新复验轮次](acceptance/round-1.json)。原日期的验证记录继续保留。

独立浏览器复验运行 `a6873c04-66a7-4131-8613-14975b1bca6a`，4 项通过。浏览器 JSON 的 SHA-256 为 `d5baecc30d6f567f019cfd1f39bd3ad18c655d9d9fe85d43e6e07b8eae84cde8`。 画布触摸场景来自同一生产构建的全量运行 `5d2cb122-377c-4a5b-a1a7-998678fbdf42`，其中 320 和 390 两项均通过。 证据范围为浏览器。
