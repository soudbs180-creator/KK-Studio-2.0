# UI contract fix review

- The one-line assertion change is supported by current Figma evidence and the existing token/local task mapping.
- No product code was changed.
- Provider fields are intentionally inside a collapsed `<details>` for official presets; Figma settings-first evidence hides advanced connection fields from the first view.
- The implementation filters OAuth out by default and renders a four-channel tablist; the old test expecting five channels is stale against the current Figma pass.
