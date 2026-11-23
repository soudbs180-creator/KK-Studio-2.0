import test from "node:test";
import assert from "node:assert/strict";
import { createProject, createTask } from "../../src/domain/creationModel.ts";
import { taskStatusPage } from "../../src/domain/taskStatusPage.ts";
import { generationStatusInput } from "../../src/domain/nativeAgentTools.ts";

test("task pages keep ties stable when tasks arrive or the cursor task is removed", () => {
  const project = createProject({
    prompt: "blue",
    model: "local",
    kind: "audio",
    attachments: [],
  });
  const task = createTask(project);
  const create = (id: string) => ({
    ...task,
    id,
    createdAt: 123,
    originChatId: "chat",
    status: "succeeded" as const,
    providerCredentialRef: "private-ref",
    attachments: [
      {
        id: "a",
        assetId: "asset-a",
        name: "source",
        mime: "audio/wav",
        size: 8,
        dataUrl: "private-bytes",
      },
    ],
  });
  project.tasks = ["b", "d", "a", "e", "c"].map(create);
  const query = generationStatusInput.parse({
    scope: "audio",
    limit: 2,
    status: "succeeded",
    sessionId: "chat",
    resourceId: "asset-a",
    createdFrom: 122,
    createdTo: 123,
  });
  const one = taskStatusPage(project, query);
  assert.deepEqual(
    one.tasks.map((t) => t.id),
    ["e", "d"],
  );
  project.tasks = project.tasks
    .filter((t) => t.id !== "d")
    .concat({ ...create("new"), createdAt: 124 });
  const two = taskStatusPage(project, { ...query, cursor: one.nextCursor });
  assert.deepEqual(
    two.tasks.map((t) => t.id),
    ["c", "b"],
  );
  const three = taskStatusPage(project, { ...query, cursor: two.nextCursor });
  assert.deepEqual(
    three.tasks.map((t) => t.id),
    ["a"],
  );
  assert.equal(three.nextCursor, undefined);
  assert.throws(() =>
    taskStatusPage({ ...project, id: "other" }, { cursor: one.nextCursor }),
  );
  const details = taskStatusPage(project, { taskId: "a" });
  assert.equal(details.tasks[0].input?.attachments[0].assetId, "asset-a");
  assert.doesNotMatch(JSON.stringify(details), /private-ref|private-bytes/);
});
