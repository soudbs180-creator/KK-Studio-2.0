# UI runtime lane plan

1. Run base UI/token/type/lint gates.
2. Build the Web bundle required by Playwright preview.
3. Run current 04/05 desktop and phone browser specs.
4. Classify failures as implementation defect, stale contract, or external prerequisite.
5. Only apply a minimal Figma-backed fix; otherwise preserve a bounded failure report.
