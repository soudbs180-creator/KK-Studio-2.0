# KK Design — GitHub Copilot Entry

Read `RULES.md`, `AGENTS.md`, and `AI_RULES.md` first, then query slice context via `kk-dev-mcp` `kk_context_pack` (or `npm run dev:context -- <query>`) and read the target `MODULE.md`.
Single-track only: work serially on `main` at `D:/KK Design` (max 1 active `IN_PROGRESS` task, Desktop first).
Canonical UI truth is `design/kk-design.pen` (`01-05` user-owned, AI read-only; run `npm run pen:index && npm run pen:check`).
Version track is strictly Release (`Vn`) <-> Dev (`V(n+1)`): pass `npm run verify:fast`, merge into `main`, refresh `开发版`, and report concise Chinese results.
