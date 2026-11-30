# KK Design — GitHub Copilot Entry

Read `RULES.md`, `AGENTS.md`, and `AI_RULES.md` first, then query slice context via `kk-dev-mcp` `kk_context_pack` (or `npm run dev:context -- <query>`) and read the target `MODULE.md`.
Canonical UI truth is strictly the single file `design/kk-design.pen` (never create extra `.pen` files or reference legacy Figma; verify with `npm run pen:check`).
Default to `FAST` slice mode: align Desktop UI + real working button logic together, pass `npm run verify:fast`, merge back into `main` on `D:/KK Design`, clean up temporary worktrees/branches immediately, and report concise Chinese results.
