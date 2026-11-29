# Wave H Project Trash Hitbox Verification

- Product fix: narrow project menu z-index uses the popover token.
- Focused project lifecycle: 3/3 and full project lifecycle: 8/8.
- Build/typecheck/ui/tokens/Prettier passed in the lane.
- No recovery notice behavior was removed.
- Desktop/Hosted/installer gates remain separate.

## 2026-11-27 生产浏览器复验

本轮使用隔离项目和生产构建 `cc92ff9425e72618049793c17bf1f4e2f0b777cc`，候选 `9976efc480a336e9d9b44021adbe205155f43c97` 与构建的非文档文件相同。交互靶点、保全状态与实际截图见 [新复验轮次](acceptance/round-1.json)。原日期的验证记录继续保留。

独立浏览器复验运行 `a6873c04-66a7-4131-8613-14975b1bca6a`，4 项通过。浏览器 JSON 的 SHA-256 为 `d5baecc30d6f567f019cfd1f39bd3ad18c655d9d9fe85d43e6e07b8eae84cde8`。 证据范围为浏览器。
