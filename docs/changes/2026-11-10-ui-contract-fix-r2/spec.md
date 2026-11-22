# UI contract fix scope

- Current Figma evidence: `output/ui-spec-20261109/spec-summary.md` records composer `652×158`.
- Existing local task mapping: `output/ui-spec-20261109/local-tasks.md` records `.start-composer` `652×158` and `--kk-composer-frame-h 158`.
- Change: `tests/browser/figma-483-ui.spec.ts` one assertion `156 → 158`.
- Provider advanced fields remain collapsed for official presets; OAuth is hidden by default, so the channel count is four. Those expectations remain separate follow-up work.
