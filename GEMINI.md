# KK Design — Gemini / Antigravity Entry

Read `RULES.md` (L0), `AGENTS.md`, and `AI_RULES.md` first, then call `kk-dev-mcp` `kk_context_pack` (or run `npm run dev:context -- <query>`) and read the target `MODULE.md`.
Single-track only: work serially on `main` (max 1 active `IN_PROGRESS` task, Desktop first before Web/Mobile). Never spawn parallel agents or extra temporary ports.
Canonical UI truth is `design/kk-design.pen` (`01-05` user-owned, AI read-only; sync index via `npm run pen:index`, verify via `npm run pen:check`).
Version track is strictly Release (`Vn`) <-> Dev (`V(n+1)`): deliver current `开发版` cleanly to `main` after `npm run verify:fast` and report concise Chinese results without dumping commands.
