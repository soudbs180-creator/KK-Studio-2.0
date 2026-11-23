import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  canonicalJson,
  collectReferencedAssetIds,
  createProjectPackageManifest,
  manifestChecksum,
  preflightProjectPackage,
  type ProjectPackageInput,
} from "../../src/features/projects/projectPackage.ts";
import {
  createProject,
  createTask,
  emptySnapshot,
  serializeCreationSnapshot,
  type CreationSnapshot,
} from "../../src/features/creation/model.ts";
import { mergeLayerSplit } from "../../src/features/canvas/mergeLayerSplit.ts";
import { createStagePlan } from "../../src/domain/stagePlan.ts";
import { applyProjectLifecycle } from "../../src/features/projects/projectLifecycle.ts";

const sha256 =
  "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81";
const assetId = `asset-${sha256.slice(0, 24)}`;
const bytes = new Uint8Array([1, 2, 3]);
const preview = "data:image/png;base64,AQID";

function fixture() {
  const project = createProject({
    prompt: "package fixture",
    model: "image-test",
    kind: "image",
    attachments: [],
  });
  const attachment = {
    id: "attachment-1",
    assetId,
    name: "input.png",
    mime: "image/png",
    size: bytes.byteLength,
    dataUrl: preview,
  };
  project.attachments = [attachment];
  project.composerDraft.attachments = [attachment];
  project.items[0].assetId = assetId;
  project.items[0].parentAssetId = assetId;
  project.items[0].preview = preview;
  project.items[0].result = {
    id: "result-1",
    kind: "image",
    title: "result",
    description: "",
    source: "provider",
    src: preview,
  };
  const task = createTask(project);
  task.sourceItemId = project.items[0].id;
  task.attachments = [attachment];
  task.outputs = [
    {
      index: 0,
      status: "succeeded",
      assetId,
      model: "image-test",
      createdAt: 1,
    },
  ];
  project.tasks = [task];
  const snapshot = {
    ...emptySnapshot(),
    revision: 4,
    activeProjectId: project.id,
    projects: [project],
  };
  const asset = {
    assetId,
    sha256,
    preview,
    mime: "image/png",
    tags: ["AI生成"],
    source: "provider" as const,
    isAiGenerated: true,
    provenance: {
      provider: "test",
      model: "image-test",
      generatedAt: "2026-09-18T00:00:00.000Z",
    },
  };
  return { snapshot, asset };
}

async function validPackage(): Promise<{
  input: ProjectPackageInput;
  source: ReturnType<typeof fixture>;
}> {
  const source = fixture();
  const built = await createProjectPackageManifest(
    source.snapshot,
    async (id) => (id === assetId ? source.asset : null),
  );
  return { input: built, source };
}

test("packages retain an attachment's distinct original even when no other field references it", async () => {
  const { snapshot, asset } = fixture();
  const originalBytes = new Uint8Array([9, 8, 7]);
  const originalSha = createHash("sha256").update(originalBytes).digest("hex");
  const originalId = `asset-${originalSha.slice(0, 24)}`;
  const original = {
    ...asset,
    assetId: originalId,
    sha256: originalSha,
    preview: `data:image/png;base64,${Buffer.from(originalBytes).toString("base64")}`,
  };
  snapshot.homeDraft.attachments = [
    {
      id: "only-original-reference",
      assetId,
      originalAssetId: originalId,
      name: "original.png",
      mime: "image/png",
      size: 3,
    },
  ];
  assert.deepEqual(
    collectReferencedAssetIds(snapshot),
    [assetId, originalId].sort(),
  );
  const input = await createProjectPackageManifest(snapshot, async (id) =>
    id === assetId ? asset : id === originalId ? original : null,
  );
  const restored = await preflightProjectPackage(input);
  assert.deepEqual(restored.assets.get(originalId)?.bytes, originalBytes);
  assert.equal(
    restored.snapshot.homeDraft.attachments[0].originalAssetId,
    originalId,
  );
  const missing = structuredClone(input);
  missing.manifest.assets = missing.manifest.assets.filter(
    (a) => a.assetId !== originalId,
  );
  missing.entries = missing.entries.filter(
    (entry) => !entry.path.includes(originalSha),
  );
  missing.manifest.checksum = await manifestChecksum(missing.manifest);
  await assert.rejects(preflightProjectPackage(missing));
  snapshot.homeDraft.attachments[0].originalAssetId = "invalid";
  assert.throws(() => collectReferencedAssetIds(snapshot));
});

for (const version of [2, 3] as const) {
  test(`v${version} packages retain sidebar preferences with trash and deleted group pins`, async () => {
    const source = fixture();
    const project = source.snapshot.projects[0];
    project.chats!["chat-default"].draft = { ...project.composerDraft };
    const snapshot: CreationSnapshot = {
      ...source.snapshot,
      version,
      activeProjectId: null,
      projectGroups: [{ id: "g", name: "Deleted group", deletedAt: 10 }],
      projects: [{ ...project, trashedAt: 10 }],
      sidebarPreferences: {
        sortMode: "recent",
        pinnedProjectIds: [project.id],
        pinnedGroupIds: ["g"],
      },
    };
    const original = JSON.stringify(snapshot);
    const built = await createProjectPackageManifest(
      snapshot,
      async () => source.asset,
    );
    const checked = await preflightProjectPackage(built);
    assert.deepEqual(
      checked.snapshot.sidebarPreferences,
      snapshot.sidebarPreferences,
    );
    assert.equal(checked.snapshot.projects[0].id, project.id);
    assert.equal(checked.snapshot.projects[0].trashedAt, 10);
    assert.deepEqual(checked.snapshot.projectGroups, snapshot.projectGroups);
    assert.equal(JSON.stringify(snapshot), original);
    for (const pinnedProjectIds of [[project.id, project.id], ["missing"]]) {
      const invalid = {
        ...snapshot,
        sidebarPreferences: {
          ...snapshot.sidebarPreferences!,
          pinnedProjectIds,
        },
      };
      await assert.rejects(
        createProjectPackageManifest(invalid, async () => source.asset),
      );
    }
  });
}

test("v3 packages include inactive chat-only draft and message assets without root authority", async () => {
  const source = fixture();
  const bytes2 = new Uint8Array([4, 5, 6]);
  const hash2 = createHash("sha256").update(bytes2).digest("hex");
  const id2 = `asset-${hash2.slice(0, 24)}`;
  const asset2 = {
    ...source.asset,
    assetId: id2,
    sha256: hash2,
    preview: "data:image/png;base64,BAUG",
  };
  const project = source.snapshot.projects[0];
  project.chats!["chat-default"].draft = { ...project.composerDraft };
  project.chats!.inactive = {
    id: "inactive",
    name: "Inactive",
    createdAt: 1,
    updatedAt: 1,
    mainAgent: "codex",
    modelAllowlist: [],
    draft: {
      attachments: [
        {
          id: "chat-only",
          assetId: id2,
          name: "chat.png",
          mime: "image/png",
          size: 3,
          dataUrl: asset2.preview,
        },
      ],
    },
    messages: [
      {
        id: "assistant",
        role: "assistant",
        content: "result",
        assetIds: [id2],
        attachments: [
          {
            id: "message-only",
            assetId: id2,
            name: "result.png",
            mime: "image/png",
            size: 3,
            dataUrl: asset2.preview,
          },
        ],
      },
    ],
  };
  const snapshot = { ...source.snapshot, version: 3 as const };
  const built = await createProjectPackageManifest(snapshot, async (id) =>
    id === id2 ? asset2 : source.asset,
  );
  assert.equal(built.entries.length, 2);
  assert.equal(
    Object.hasOwn(built.manifest.snapshot.projects[0], "composerDraft"),
    false,
  );
  assert.equal(
    built.manifest.snapshot.projects[0].chats!.inactive.draft.attachments![0]
      .dataUrl,
    `kk-asset:${id2}`,
  );
  const restored = await preflightProjectPackage(built);
  assert.deepEqual(
    serializeCreationSnapshot(restored.snapshot),
    built.manifest.snapshot,
  );
  await assert.rejects(
    createProjectPackageManifest(snapshot, async (id) =>
      id === id2 ? null : source.asset,
    ),
    /缺失|缺少|未归档/,
  );
});

test("raw v3 package conflicts reject before erasing roots or reading any asset", async () => {
  const source = fixture();
  const raw = { ...source.snapshot, version: 3 as const };
  raw.projects[0].composerDraft.prompt = "root";
  raw.projects[0].chats!["chat-default"].draft = {
    ...raw.projects[0].composerDraft,
    prompt: "chat",
  };
  raw.projects[0].messages = [
    { id: "root-only", role: "user", content: "root", createdAt: 1 },
  ];
  raw.projects[0].chats!["chat-default"].messages = [
    { id: "chat-only", role: "user", content: "chat", createdAt: 1 },
  ];
  const before = JSON.stringify(raw);
  let reads = 0;
  await assert.rejects(
    createProjectPackageManifest(raw, async () => {
      reads++;
      return source.asset;
    }),
    /权威|迁移/,
  );
  assert.equal(reads, 0);
  const manifest = {
    kind: "kk-studio-project" as const,
    version: 1 as const,
    exportedAt: "2026-10-17T00:00:00.000Z",
    snapshot: raw,
    assets: [],
    checksum: "",
  };
  manifest.checksum = await manifestChecksum(manifest);
  await assert.rejects(
    preflightProjectPackage({ manifest, entries: [] }),
    (error) => (error as { code?: string }).code === "corrupt",
  );
  assert.equal(JSON.stringify(raw), before);
});

test("垃圾箱项目完整打包恢复，保留手动名称、分组、任务、草稿和原件", async () => {
  const source = fixture();
  const project = source.snapshot.projects[0];
  project.tasks[0].status = "succeeded";
  project.tasks[0].submissionState = "terminal";
  let snapshot = applyProjectLifecycle(source.snapshot, {
    type: "create-group",
    id: "g",
    name: "客户",
    projectId: project.id,
  });
  snapshot = applyProjectLifecycle(snapshot, {
    type: "rename-project",
    id: project.id,
    name: "手动标题",
  });
  snapshot = applyProjectLifecycle(
    snapshot,
    { type: "trash-project", id: project.id },
    25,
  );
  const built = await createProjectPackageManifest(
    snapshot,
    async () => source.asset,
  );
  const restored = await preflightProjectPackage(built);
  assert.equal(restored.snapshot.projects[0].trashedAt, 25);
  assert.equal(restored.snapshot.projects[0].nameSource, "manual");
  assert.equal(restored.snapshot.projects[0].name, "手动标题");
  assert.equal(restored.snapshot.projects[0].groupId, "g");
  assert.deepEqual(restored.snapshot.projectGroups, snapshot.projectGroups);
  assert.deepEqual(collectReferencedAssetIds(restored.snapshot), [assetId]);
  assert.ok(restored.assets.has(assetId));
  assert.deepEqual(
    restored.snapshot.projects[0].tasks,
    built.manifest.snapshot.projects[0].tasks,
  );
});

test("Web package export and preflight both reject unknown nested editing fields", async () => {
  const source = fixture();
  source.snapshot.projects[0].items[0].imageEditDraft = {
    width: 8,
    height: 8,
    regions: [{ id: "area", runs: [[3, 3, 5]] }],
  };
  const valid = await createProjectPackageManifest(
    source.snapshot,
    async () => source.asset,
  );
  const bad = structuredClone(source.snapshot);
  Object.assign(bad.projects[0].items[0].imageEditDraft!, {
    futureField: true,
  });
  await assert.rejects(
    createProjectPackageManifest(bad, async () => source.asset),
  );
  const manifest = structuredClone(valid.manifest);
  Object.assign(manifest.snapshot.projects[0].items[0].imageEditDraft!, {
    futureField: true,
  });
  manifest.checksum = await manifestChecksum(manifest);
  await assert.rejects(preflightProjectPackage({ ...valid, manifest }));
});

test("canonical JSON sorts object keys while preserving array order", () => {
  assert.equal(
    canonicalJson({ z: 1, a: { y: 2, x: 3 }, list: [{ b: 1, a: 2 }] }),
    '{"a":{"x":3,"y":2},"list":[{"a":2,"b":1}],"z":1}',
  );
});

test("image edit packages retain masks and references that exist only in editing history", async () => {
  const { snapshot, asset } = fixture(),
    project = snapshot.projects[0],
    task = project.tasks[0];
  const extras = [
    [4, 5, 6],
    [7, 8, 9],
  ].map((values) => {
    const sha256 = createHash("sha256")
      .update(new Uint8Array(values))
      .digest("hex");
    return {
      ...asset,
      assetId: `asset-${sha256.slice(0, 24)}`,
      sha256,
      preview: `data:image/png;base64,${Buffer.from(values).toString("base64")}`,
    };
  });
  const document = {
    width: 20,
    height: 20,
    regions: [{ id: "area", runs: [[3, 2, 8] as [number, number, number]] }],
    colorCounters: { 红色: 2 },
  };
  project.items[0].imageEditDraft = document;
  project.items[0].imageEditPrompt = "保留构图";
  task.imageEdit = {
    sourceAssetId: assetId,
    maskAssetId: extras[0].assetId,
    groupId: "group-a",
    document,
    crop: { x: 1, y: 1, width: 8, height: 8, regionIds: ["area"] },
    nativeMask: true,
  };
  task.imageEditContext = {
    originalPrompt: "原始约束",
    originalAssetId: assetId,
    referenceAssetIds: [extras[1].assetId],
    lastInstruction: "修改区域",
  };
  const assets = [asset, ...extras];
  assert.deepEqual(
    new Set(collectReferencedAssetIds(snapshot)),
    new Set(assets.map((a) => a.assetId)),
  );
  const built = await createProjectPackageManifest(
    snapshot,
    async (id) => assets.find((a) => a.assetId === id) ?? null,
  );
  const checked = await preflightProjectPackage(built);
  assert.equal(checked.assets.size, 3);
  assert.deepEqual(
    checked.snapshot.projects[0].tasks[0].imageEdit,
    task.imageEdit,
  );
  assert.deepEqual(
    checked.snapshot.projects[0].tasks[0].imageEditContext,
    task.imageEditContext,
  );
  assert.deepEqual(
    checked.snapshot.projects[0].items[0].imageEditDraft,
    document,
  );
  await assert.rejects(
    createProjectPackageManifest(snapshot, async (id) =>
      id === extras[0].assetId
        ? null
        : (assets.find((a) => a.assetId === id) ?? null),
    ),
    (error: unknown) => (error as { code?: string }).code === "missing-asset",
  );
});

test("canonical JSON matches native fixture for numeric, escaped and astral keys", () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL("../fixtures/project-package/canonical.json", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(canonicalJson(fixture.input), fixture.canonical);
});

test("portable packages reject unarchived media and preserve user text", async () => {
  const { snapshot, asset } = fixture();
  snapshot.homeDraft.prompt = "kk-asset:plain user text";
  snapshot.projects[0].items[0].assetId = undefined;
  await assert.rejects(
    createProjectPackageManifest(snapshot, async () => asset),
    /归档/,
  );
  snapshot.projects[0].items[0].assetId = assetId;
  const built = await createProjectPackageManifest(snapshot, async () => asset);
  assert.equal(
    (await preflightProjectPackage(built)).snapshot.homeDraft.prompt,
    snapshot.homeDraft.prompt,
  );
});

test("package creation collects graph, attachment and task output references", async () => {
  const { input, source } = await validPackage();
  assert.deepEqual(collectReferencedAssetIds(source.snapshot), [assetId]);
  assert.equal(input.manifest.assets.length, 1);
  assert.equal(input.manifest.assets[0].size, bytes.byteLength);
  assert.equal(input.entries[0].path, `assets/${sha256}.bin`);
  assert.deepEqual([...input.entries[0].bytes], [...bytes]);
  assert.equal(source.snapshot.projects[0].items[0].preview, preview);
  assert.equal(
    input.manifest.snapshot.projects[0].items[0].preview,
    `kk-asset:${assetId}`,
  );
});

test("package creation includes an asset referenced only by a stage work item", async () => {
  const { asset } = fixture();
  const project = createProject({
    prompt: "stage-only asset",
    model: "image-test",
    kind: "image",
    attachments: [],
  });
  project.stagePlans = [
    createStagePlan({
      id: "plan-1",
      title: "阶段素材",
      projectId: project.id,
      createdBy: "agent",
      stages: [
        {
          name: "生成",
          goal: "保留原件",
          workItems: [
            {
              id: "work-1",
              kind: "image",
              prompt: "蓝色球体",
              dependencies: [],
              status: "succeeded",
              assetId,
              createdAt: 1,
              updatedAt: 1,
            },
          ],
        },
      ],
    }),
  ];
  project.stagePlans[0].stages[0].approvalGate = "plan";
  project.stagePlans[0].stages[0].planApprovedAt = 1;
  project.stagePlans[0].stages[0].workItems[0].reworkPrompt = "蓝色玻璃球体";
  const snapshot = {
    ...emptySnapshot(),
    activeProjectId: project.id,
    projects: [project],
  };
  assert.deepEqual(collectReferencedAssetIds(snapshot), [assetId]);
  const packageInput = await createProjectPackageManifest(
    snapshot,
    async (id) => (id === assetId ? asset : null),
  );
  assert.equal(packageInput.manifest.assets.length, 1);
  assert.deepEqual(
    (await preflightProjectPackage(packageInput)).snapshot.projects[0]
      .stagePlans,
    project.stagePlans,
  );
});

test("Web package export rejects duplicate stage indexes and plan IDs", async () => {
  const { snapshot, asset } = fixture();
  const plan = createStagePlan({
    id: "plan-1",
    title: "计划",
    projectId: snapshot.projects[0].id,
    createdBy: "agent",
    stages: [
      { name: "规划", goal: "先规划", workItems: [] },
      { name: "执行", goal: "再执行", workItems: [] },
    ],
  });
  const project = snapshot.projects[0];
  for (const plans of [
    [
      {
        ...plan,
        stages: plan.stages.map((stage, index) =>
          index === 1 ? { ...stage, index: 0 } : stage,
        ),
      },
    ],
    [plan, { ...plan, title: "重复计划" }],
  ]) {
    project.stagePlans = plans;
    await assert.rejects(
      createProjectPackageManifest(snapshot, async (id) =>
        id === assetId ? asset : null,
      ),
      (error: unknown) => (error as { code?: string }).code === "corrupt",
    );
  }
});

test("Web package export rejects a plan owned by another project", async () => {
  const { snapshot, asset } = fixture();
  snapshot.projects[0].stagePlans = [
    createStagePlan({
      id: "foreign-plan",
      title: "错误归属",
      projectId: "another-project",
      createdBy: "agent",
      stages: [{ name: "执行", goal: "执行", workItems: [] }],
    }),
  ];
  await assert.rejects(
    createProjectPackageManifest(snapshot, async (id) =>
      id === assetId ? asset : null,
    ),
    (error: unknown) => (error as { code?: string }).code === "corrupt",
  );
});

test("valid package preflight verifies checksum, references and original bytes", async () => {
  const { input } = await validPackage();
  const checked = await preflightProjectPackage(input);
  assert.equal(checked.checksum, input.manifest.checksum);
  assert.equal(
    checked.snapshot.projects[0].items[0].preview,
    `kk-asset:${assetId}`,
  );
  assert.deepEqual([...checked.assets.get(assetId)!.bytes], [1, 2, 3]);
  assert.equal(
    checked.snapshot.projects[0].tasks[0].sourceItemId,
    checked.snapshot.projects[0].items[0].id,
  );
});

test("preflight rejects malformed paths, duplicates and unreferenced entries", async () => {
  const { input } = await validPackage();
  await assert.rejects(
    preflightProjectPackage({
      ...input,
      entries: [
        ...input.entries,
        { path: "../escape", bytes: new Uint8Array() },
      ],
    }),
    (error: unknown) => (error as { code?: string }).code === "path-traversal",
  );
  await assert.rejects(
    preflightProjectPackage({
      ...input,
      entries: [...input.entries, { ...input.entries[0] }],
    }),
    (error: unknown) => (error as { code?: string }).code === "duplicate-entry",
  );
  await assert.rejects(
    preflightProjectPackage({
      ...input,
      entries: [
        ...input.entries,
        {
          path: `assets/${"f".repeat(64)}.bin`,
          bytes: new Uint8Array([9]),
        },
      ],
    }),
    (error: unknown) =>
      (error as { code?: string }).code === "unreferenced-asset",
  );
});

test("preflight rejects missing, wrong-hash and checksum-tampered packages", async () => {
  const { input } = await validPackage();
  await assert.rejects(
    preflightProjectPackage({ ...input, entries: [] }),
    (error: unknown) => (error as { code?: string }).code === "missing-asset",
  );
  await assert.rejects(
    preflightProjectPackage({
      ...input,
      entries: [
        { path: input.entries[0].path, bytes: new Uint8Array([3, 2, 1]) },
      ],
    }),
    (error: unknown) =>
      (error as { code?: string }).code === "asset-hash-mismatch",
  );
  await assert.rejects(
    preflightProjectPackage({
      ...input,
      manifest: { ...input.manifest, checksum: "0".repeat(64) },
    }),
    (error: unknown) =>
      (error as { code?: string }).code === "checksum-mismatch",
  );
});

test("preflight rejects secrets, unknown manifest fields and duplicate metadata", async () => {
  const { input } = await validPackage();
  await assert.rejects(
    preflightProjectPackage({
      ...input,
      manifest: { ...input.manifest, apiKey: "synthetic-secret" },
    }),
    (error: unknown) => (error as { code?: string }).code === "secret-present",
  );
  await assert.rejects(
    preflightProjectPackage({
      ...input,
      manifest: { ...input.manifest, futureField: true },
    }),
    (error: unknown) => (error as { code?: string }).code === "corrupt",
  );
  const duplicates = {
    ...input.manifest,
    assets: [...input.manifest.assets, input.manifest.assets[0]],
  };
  duplicates.checksum = await manifestChecksum(duplicates);
  await assert.rejects(
    preflightProjectPackage({ ...input, manifest: duplicates }),
    (error: unknown) => (error as { code?: string }).code === "duplicate-entry",
  );
  const mismatch = structuredClone(input.manifest) as {
    snapshot: { projects: Array<{ items: Array<{ preview?: string }> }> };
    checksum: string;
  };
  mismatch.snapshot.projects[0].items[0].preview =
    "kk-asset:asset-ffffffffffffffffffffffff";
  mismatch.checksum = await manifestChecksum(mismatch as typeof input.manifest);
  await assert.rejects(
    preflightProjectPackage({ ...input, manifest: mismatch }),
    (error: unknown) => (error as { code?: string }).code === "corrupt",
  );
});

test("package creation rejects normalization loss, invalid output status and bad metadata", async () => {
  const source = fixture();
  const extension = structuredClone(
    source.snapshot,
  ) as typeof source.snapshot & {
    projects: Array<{ futureField?: string }>;
  };
  extension.projects[0].futureField = "must-preserve";
  await assert.rejects(
    createProjectPackageManifest(extension, async () => source.asset),
    (error: unknown) => (error as { code?: string }).code === "corrupt",
  );

  const invalidStatus = structuredClone(
    source.snapshot,
  ) as typeof source.snapshot;
  const task = createTask(invalidStatus.projects[0]);
  task.outputs![0].status = "bogus" as never;
  invalidStatus.projects[0].tasks = [task];
  await assert.rejects(
    createProjectPackageManifest(invalidStatus, async () => source.asset),
    (error: unknown) => (error as { code?: string }).code === "corrupt",
  );

  const invalidMetadata = {
    ...source.asset,
    mime: "image/svg+xml",
    preview: "data:image/svg+xml;base64,AQID",
  };
  const metadataSnapshot = structuredClone(source.snapshot);
  for (const project of metadataSnapshot.projects) {
    for (const attachment of [
      ...project.attachments,
      ...project.composerDraft.attachments,
      ...project.tasks.flatMap((task) => task.attachments),
    ])
      attachment.dataUrl = undefined;
    for (const item of project.items) {
      item.preview = undefined;
      if (item.result) item.result.src = undefined;
    }
  }
  await assert.rejects(
    createProjectPackageManifest(metadataSnapshot, async () => invalidMetadata),
    (error: unknown) => (error as { code?: string }).code === "corrupt",
  );
});

test("preflight rejects secret-shaped fields, zero-byte assets and UTC offsets, and clones bytes", async () => {
  const { input } = await validPackage();
  const withSecret = structuredClone(input.manifest) as typeof input.manifest;
  (
    withSecret.snapshot.homeDraft as typeof withSecret.snapshot.homeDraft & {
      providerApiKey?: string;
    }
  ).providerApiKey = "synthetic-secret";
  withSecret.checksum = await manifestChecksum(withSecret);
  await assert.rejects(
    preflightProjectPackage({ ...input, manifest: withSecret }),
    (error: unknown) => (error as { code?: string }).code === "secret-present",
  );

  const zero = structuredClone(input.manifest) as typeof input.manifest;
  zero.assets[0].size = 0;
  zero.checksum = await manifestChecksum(zero);
  await assert.rejects(
    preflightProjectPackage({
      ...input,
      manifest: zero,
      entries: [{ ...input.entries[0], bytes: new Uint8Array() }],
    }),
    (error: unknown) => (error as { code?: string }).code === "corrupt",
  );

  const offset = structuredClone(input.manifest) as typeof input.manifest;
  offset.exportedAt = "2026-09-18T08:00:00+08:00";
  offset.checksum = await manifestChecksum(offset);
  await assert.rejects(
    preflightProjectPackage({ ...input, manifest: offset }),
    (error: unknown) => (error as { code?: string }).code === "corrupt",
  );

  const checked = await preflightProjectPackage(input);
  checked.assets.get(assetId)!.bytes[0] = 99;
  assert.deepEqual([...input.entries[0].bytes], [1, 2, 3]);
});

test("packages keep the foreground and background of a layered image without task history", async () => {
  const { snapshot } = fixture();
  const [project] = snapshot.projects;
  const [item] = project.items;
  const foreground = "asset-000000000000000000000001";
  const background = "asset-000000000000000000000002";
  project.tasks = [];
  item.layeredImage = mergeLayerSplit(undefined, {
    taskId: "archived-split",
    source: assetId,
    foreground,
    background,
    width: 96,
    height: 64,
  });
  const portable = serializeCreationSnapshot(snapshot);
  assert.deepEqual(
    portable.projects[0].items[0].layeredImage,
    item.layeredImage,
  );
  assert.deepEqual(
    new Set(collectReferencedAssetIds(portable)),
    new Set([assetId, foreground, background]),
  );
});
