> parent: TASK-DESIGN-COMPOSER-20261110

# Open-Pencil Headless Rendering Spike Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Validate a pinned Open-Pencil checkout as an isolated code-driven layout and export engine before any KK Studio dependency or canvas integration is attempted.

**Architecture:** Keep the Open-Pencil source under the container `references/` quadrant and the spike harness/output under `.tmp/` and `output/`. The spike exercises two input paths—native design JSX scene creation and HTML/CSS import—then exports PNG/SVG and records font, asset, size, and runtime evidence. No KK Studio product module imports Open-Pencil during this spike.

**Tech Stack:** Open-Pencil commit `cabbffd06c192ecfaaab3951994fb2424f3bc326`; Bun version required by its manifest; `@open-pencil/scene-graph`, `@open-pencil/core/design-jsx`, `@open-pencil/design-jsx`; Open-Pencil CLI; CanvasKit/Yoga/WASM as provided by the pinned checkout; PowerShell evidence scripts.

**Spec:** `docs/changes/2026-11-10-design-composer/spec.md` and `docs/changes/2026-11-10-design-composer/roadmap.md`

## Global Constraints

- Do not modify KK Studio product code, dependency manifests, lockfiles, Figma mappings, or `ProjectCanvas`.
- Pin and record Open-Pencil commit `cabbffd06c192ecfaaab3951994fb2424f3bc326`; do not use an unpinned branch or latest package.
- Keep external source in `D:/kk-studio/references/`; keep temporary harnesses in `D:/kk-studio/.tmp/`; keep evidence in `D:/kk-studio/output/open-pencil-spike-20261110/`.
- Use Open-Pencil's own Bun workspace and scripts; do not change KK Studio's npm-only toolchain.
- Preserve Figma as KK Studio's UI authority; this spike validates a headless rendering candidate only.
- Treat all outputs as research evidence; do not call the spike a production integration.

## Review Focus

- Chinese and long text: expected behavior is measurable text layout and an explicit overflow result; test with a two-line Chinese title and an overlong title.
- Missing fonts: expected behavior is a recorded warning or strict failure; run the export with `--font-policy strict` and `--font-policy warn`.
- Missing image asset: expected behavior is a deterministic failed import/export with a useful error; test one invalid asset URL/path.
- Output determinism: expected behavior is stable dimensions and a repeatable file hash for the same fixture and pinned source; export each fixture twice.
- Runtime/size boundary: expected behavior is a recorded cold start, install size and WASM footprint, with no changes to the KK production bundle.

---

### Task 1: Pin and prepare the external Open-Pencil source

**Files:**
- Create: `D:/kk-studio/references/open-pencil-spike-20261110/` (shallow clone at the pinned commit)
- Create: `D:/kk-studio/output/open-pencil-spike-20261110/source-receipt.json`
- Create: `D:/kk-studio/.tmp/open-pencil-spike-20261110/README.md`

**Interfaces:**
- Consumes: Open-Pencil repository `https://github.com/open-pencil/open-pencil`
- Produces: a reproducible source path, commit receipt, package-manager version, and source/license inventory for later tasks.

- [ ] **Step 1: Clone the source without touching the KK checkout**

Run:

```powershell
git clone --filter=blob:none --no-checkout https://github.com/open-pencil/open-pencil D:/kk-studio/references/open-pencil-spike-20261110
git -C D:/kk-studio/references/open-pencil-spike-20261110 checkout cabbffd06c192ecfaaab3951994fb2424f3bc326
```

Expected: `git -C ... rev-parse HEAD` prints the pinned commit exactly.

- [ ] **Step 2: Install only inside the reference checkout**

Run:

```powershell
bun --cwd D:/kk-studio/references/open-pencil-spike-20261110 install --frozen-lockfile
```

Expected: Bun completes without changing `D:/kk-studio/KK-Studio-2.0/package-lock.json` or any KK Studio manifest.

- [ ] **Step 3: Record source and license evidence**

Write `source-receipt.json` with the commit, `package.json` version/package manager, lockfile hash, root license, `REUSE.toml` hash, and package names used by the spike (`scene-graph`, `core`, `design-jsx`, `html-engine`, `cli`).

Run:

```powershell
git -C D:/kk-studio/references/open-pencil-spike-20261110 status --short
git -C D:/kk-studio/references/open-pencil-spike-20261110 rev-parse HEAD
```

Expected: clean reference checkout at the pinned commit and a receipt under `output/open-pencil-spike-20261110/`.

### Task 2: Prove native design JSX creates a scene tree

**Files:**
- Create: `D:/kk-studio/.tmp/open-pencil-spike-20261110/src/design-jsx-spike.ts`
- Create: `D:/kk-studio/.tmp/open-pencil-spike-20261110/fixtures/design-jsx-input.tsx`
- Create: `D:/kk-studio/.tmp/open-pencil-spike-20261110/results/design-jsx-tree.json`

**Interfaces:**
- Consumes: `SceneGraph` from `@open-pencil/scene-graph`, `renderJSX` from `@open-pencil/core/design-jsx`, and authoring elements from `@open-pencil/design-jsx`.
- Produces: a machine-readable scene-tree result containing a fixed 1080×1350 frame, an image slot, a text slot, and a deterministic node count.

- [ ] **Step 1: Write the fixture and assertions**

The fixture must contain:

- a 1080×1350 root frame;
- an image rectangle named `hero-slot` with no text content;
- a text node named `title-slot` with bounded width and two-line limit;
- a product rectangle named `product-slot`;
- one explicit design token for the background role.

The script must call `renderJSX(graph, source)` and write JSON containing root bounds, node names/types, and the count of image/text/shape nodes. It must exit nonzero if any required node or bound is missing.

- [ ] **Step 2: Run the scene-tree spike**

Run:

```powershell
bun run D:/kk-studio/.tmp/open-pencil-spike-20261110/src/design-jsx-spike.ts
```

Expected: `design-jsx-tree.json` exists, root bounds are `1080×1350`, and the required slot names are present.

- [ ] **Step 3: Record the native API result**

Append the command, duration, Bun version, package versions and result hash to `output/open-pencil-spike-20261110/verification.md`.

### Task 3: Prove code-driven HTML/CSS layout imports and exports

**Files:**
- Create: `D:/kk-studio/.tmp/open-pencil-spike-20261110/fixtures/base.html`
- Create: `D:/kk-studio/.tmp/open-pencil-spike-20261110/fixtures/base.css`
- Create: `D:/kk-studio/.tmp/open-pencil-spike-20261110/fixtures/final.html`
- Create: `D:/kk-studio/.tmp/open-pencil-spike-20261110/fixtures/final.css`
- Create: `D:/kk-studio/output/open-pencil-spike-20261110/base.fig`
- Create: `D:/kk-studio/output/open-pencil-spike-20261110/final.fig`
- Create: `D:/kk-studio/output/open-pencil-spike-20261110/base.png`
- Create: `D:/kk-studio/output/open-pencil-spike-20261110/final.png`
- Create: `D:/kk-studio/output/open-pencil-spike-20261110/final.svg`

**Interfaces:**
- Consumes: Open-Pencil CLI `import`, `info`, `tree`, `fonts`, `lint`, and `export` commands.
- Produces: editable `.fig` fixtures, PNG/SVG exports, tree/info JSON, lint output, font-policy output, and repeatable hashes.

- [ ] **Step 1: Write the no-copy base fixture**

`base.html`/`base.css` must define a fixed 1080×1350 composition with an empty hero image area, product area, safe-area guides, and empty text slot containers. It must contain no visible copy.

- [ ] **Step 2: Write the filled-copy fixture**

`final.html`/`final.css` must use the same structure and include one short Chinese title, one overlong Chinese title variant in a second fixture block, and one subtitle. The layout must expose whether overflow is visible rather than silently truncating it.

- [ ] **Step 3: Import both fixtures**

Run:

```powershell
Set-Location D:/kk-studio/references/open-pencil-spike-20261110
bun packages/cli/src/index.ts import D:/kk-studio/.tmp/open-pencil-spike-20261110/fixtures/base.html --css D:/kk-studio/.tmp/open-pencil-spike-20261110/fixtures/base.css -o D:/kk-studio/output/open-pencil-spike-20261110/base.fig --json
bun packages/cli/src/index.ts import D:/kk-studio/.tmp/open-pencil-spike-20261110/fixtures/final.html --css D:/kk-studio/.tmp/open-pencil-spike-20261110/fixtures/final.css -o D:/kk-studio/output/open-pencil-spike-20261110/final.fig --json
```

Expected: both `.fig` files are created and the JSON summaries report the expected page and node counts.

- [ ] **Step 4: Inspect and export**

Run:

```powershell
bun packages/cli/src/index.ts info D:/kk-studio/output/open-pencil-spike-20261110/final.fig --json
bun packages/cli/src/index.ts tree D:/kk-studio/output/open-pencil-spike-20261110/final.fig --json
bun packages/cli/src/index.ts lint D:/kk-studio/output/open-pencil-spike-20261110/final.fig --json
bun packages/cli/src/index.ts export D:/kk-studio/output/open-pencil-spike-20261110/base.fig -f png -o D:/kk-studio/output/open-pencil-spike-20261110/base.png
bun packages/cli/src/index.ts export D:/kk-studio/output/open-pencil-spike-20261110/final.fig -f png -o D:/kk-studio/output/open-pencil-spike-20261110/final.png
bun packages/cli/src/index.ts export D:/kk-studio/output/open-pencil-spike-20261110/final.fig -f svg -o D:/kk-studio/output/open-pencil-spike-20261110/final.svg
```

Expected: PNG dimensions are 1080×1350, SVG exists, the tree includes image/text slot nodes, and lint output is captured without suppressing findings.

- [ ] **Step 5: Exercise font and asset failure boundaries**

Run `fonts` and exports with `--font-policy strict` and `--font-policy warn`. Repeat once with an invalid image path in a copy of the fixture. Record exit codes and errors; do not turn failures into successful artifacts.

### Task 4: Measure determinism and decide the integration boundary

**Files:**
- Create: `D:/kk-studio/output/open-pencil-spike-20261110/verification.md`
- Create: `D:/kk-studio/output/open-pencil-spike-20261110/decision.json`
- Create: `D:/kk-studio/output/open-pencil-spike-20261110/hashes.json`

**Interfaces:**
- Consumes: Task 1 source receipt, Task 2 scene-tree result, Task 3 import/export artifacts.
- Produces: a decision of `ADAPTER_CANDIDATE`, `REFERENCE_ONLY`, or `BLOCKED`, with evidence and follow-up files.

- [ ] **Step 1: Repeat exports and hash outputs**

Export base and final fixtures twice with the same pinned source. Record file size, dimensions, SHA-256, command duration, and any nondeterministic metadata.

- [ ] **Step 2: Measure runtime boundaries**

Record `bun --version`, install size, `.wasm` sizes, cold-start time for the first CLI render, warm-start time for the second render, and whether any network fetch occurs after installation.

- [ ] **Step 3: Write the decision**

Set `decision.json.result` as:

- `ADAPTER_CANDIDATE` only if the scene/HTML path renders the required dimensions, text behavior and export formats, deterministic hashes are explainable, and no blocking license/runtime issue is found;
- `REFERENCE_ONLY` if the model is useful but runtime coupling or output fidelity requires a KK-native adapter;
- `BLOCKED` if the pinned source cannot complete the fixture or violates a project boundary.

Include the exact next task: `DESIGN-COMPOSER-CONTRACT` or a documented stop reason.

- [ ] **Step 4: Run repository-safe verification**

Run:

```powershell
npm run governance:check
git -C D:/kk-studio/KK-Studio-2.0 status --short
```

Expected: governance remains green, KK product files and lockfiles are unchanged by the spike, and all evidence lives under the allowed references/.tmp/output quadrants.

## Handoff

The spike is complete only when `decision.json` exists and the result is recorded in the task ledger and `docs/governance/ai-memory/memlog.md`. A positive result authorizes a separate `DESIGN-COMPOSER-CONTRACT` task; it does not authorize replacing the canvas or adding Open-Pencil dependencies to the main package.

