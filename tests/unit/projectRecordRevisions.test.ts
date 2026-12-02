import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { emptyProjectRecords } from "../../src/domain/projectRecords.ts";
import {
  writeDocument,
  patchDocument,
  adoptDocument,
} from "../../src/features/projects/documentRevisions.ts";
import {
  compositionEditInput,
  editCompositions,
  readComposition,
  searchCompositions,
} from "../../src/features/projects/compositionRevisions.ts";
import {
  buildMultiShot,
  readVideoShots,
} from "../../src/features/comfyui/multiShotVideo.ts";

test("document writes preserve prior sources, retry identity, candidate versions and stale write protection", () => {
  const creating = {
    mode: "create" as const,
    requestId: "one",
    name: "脚本",
    content: "A B A",
  };
  const first = writeDocument(emptyProjectRecords(), creating, "a".repeat(64));
  assert.equal(
    writeDocument(first.state, creating, "a".repeat(64)).state,
    first.state,
  );
  assert.throws(
    () => writeDocument(first.state, creating, "b".repeat(64)),
    /requestId/,
  );
  const {
    resourceId,
    versionId: baseVersionId,
    contentRevision: baseRevision,
  } = first.result;
  const patch = {
    mode: "patch" as const,
    requestId: "two",
    resourceId,
    baseVersionId,
    baseRevision,
    disposition: "candidate" as const,
    edits: [{ exact: "A", occurrence: 1, replacement: "C" }],
  };
  const second = writeDocument(first.state, patch, "b".repeat(64));
  assert.equal(second.result.currentVersionId, baseVersionId);
  assert.deepEqual(
    second.state.documents[0].versions.map((v) => v.content),
    ["A B A", "A B C"],
  );
  assert.throws(
    () =>
      writeDocument(
        second.state,
        { ...patch, requestId: "three" },
        "c".repeat(64),
      ),
    /修订冲突/,
  );
  const adopted = adoptDocument(second.state, {
    resourceId,
    versionId: second.result.versionId,
    expectedRevision: 2,
  });
  assert.equal(adopted.result.contentRevision, 3);
  const historical = writeDocument(
    adopted.state,
    {
      ...patch,
      requestId: "four",
      baseVersionId: second.result.versionId,
      baseRevision: 3,
      sourceVersionId: baseVersionId,
      disposition: "adopted",
      edits: [{ exact: "B", replacement: "Z" }],
    },
    "d".repeat(64),
  );
  assert.equal(historical.state.documents[0].versions.at(-1)?.content, "A Z A");
  assert.throws(
    () => patchDocument("AA", [{ exact: "A", replacement: "X" }]),
    /重复/,
  );
  assert.throws(
    () =>
      patchDocument("ABCD", [
        { exact: "ABC", replacement: "x" },
        { exact: "BC", replacement: "y" },
      ]),
    /重叠/,
  );
});
test("composition edits keep roles, order, history and reject an entire stale batch", () => {
  const schema = z.toJSONSchema(compositionEditInput, { io: "input" });
  assert.equal(schema.type, "object");
  const resources = new Set(["x", "y"]);
  const versions = new Map([
    [
      "x",
      new Map([
        ["v1", "初稿"],
        ["v2", "定稿"],
      ]),
    ],
  ]);
  const pinned = (versionId: string) => ({
    action: "add_member" as const,
    clientMemberKey: versionId,
    role: "稿件",
    resourceId: "x",
    versionId,
  });
  const command = {
    action: "ensure" as const,
    name: "版本交付",
    typeId: "分镜",
    operations: [pinned("v1"), pinned("v2")],
  };
  const blank = emptyProjectRecords();
  assert.throws(() =>
    editCompositions(
      blank,
      { ...command, operations: [pinned("v1"), pinned("foreign")] },
      resources,
      versions,
    ),
  );
  assert.equal(blank.compositions.length, 0);
  const delivered = editCompositions(blank, command, resources, versions);
  assert.deepEqual(
    delivered.state.compositions[0].versions[0].members.map((m) => m.versionId),
    ["v1", "v2"],
  );
  const first = editCompositions(
    emptyProjectRecords(),
    {
      action: "ensure",
      name: "场景",
      typeId: "剧情",
      operations: [
        {
          action: "add_member",
          resourceId: "x",
          clientMemberKey: "x",
          role: "前景",
        },
        {
          action: "add_member",
          resourceId: "y",
          clientMemberKey: "y",
          role: "背景",
        },
      ],
    },
    resources,
  );
  const c = first.state.compositions[0],
    member = c.versions[0].members[1];
  const moved = editCompositions(
    first.state,
    {
      action: "update",
      expectedRevision: 1,
      compositionId: c.id,
      operations: [{ action: "move_member", memberId: member.id, position: 0 }],
    },
    resources,
  );
  const d = readComposition(moved.state, { compositionId: c.id, revision: 1 });
  assert.ok("members" in d && d.members[0].resourceId === "x");
  assert.equal(
    moved.state.compositions[0].versions[1].members[0].resourceId,
    "y",
  );
  assert.throws(
    () =>
      editCompositions(
        moved.state,
        {
          action: "batch",
          commands: [
            {
              action: "rename",
              name: "new",
              compositionId: c.id,
              expectedRevision: 2,
            },
            {
              action: "rename",
              name: "stale",
              compositionId: c.id,
              expectedRevision: 2,
            },
          ],
        },
        resources,
      ),
    /冲突/,
  );
  assert.equal(moved.state.compositions[0].versions.length, 2);
  assert.equal(
    searchCompositions(moved.state, { text: "相机" }, new Map([["x", "相机"]]))
      .items.length,
    1,
  );
});
test("multi-shot frames and audio follow edited shot order and lengths", () => {
  const shots = [
    { prompt: "first", seconds: 2 },
    { prompt: "second", seconds: 3 },
  ];
  const graph = buildMultiShot(shots);
  assert.deepEqual(readVideoShots(graph), shots);
  assert.equal(graph.trim2.inputs?.length, 72);
  assert.equal(graph.audioTrim1.inputs?.duration, 2);
  assert.deepEqual(graph.frames2.inputs?.image1, ["trim1", 0]);
  assert.deepEqual(graph.sound2.inputs?.audio2, ["audioTrim2", 0]);
  assert.throws(() => buildMultiShot([{ prompt: "", seconds: 1 }]));
});
