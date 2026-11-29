import assert from "node:assert/strict";
import { test } from "node:test";
import { createHostAdapter } from "../../src/features/generation-server/provider.ts";

for (const [provider, baseUrl, path] of [
  ["APIMart", "https://api.apimart.ai/v1", "/images/generations"],
  ["12AI", "https://api.12ai.org/v1", "/task/submit"],
]) {
  test(provider + " submits one edit and polls the same task", async (t) => {
    const id = "task-123",
      url = "https://cdn.12ai.org/output.png",
      refs = ["data:image/png;base64,iVBORw0KGgo="];
    const twelve = provider === "12AI";
    let submissions = 0;
    t.mock.method(
      globalThis,
      "fetch",
      async (address: string, init: RequestInit) => {
        assert.equal(
          new Headers(init.headers).get("Authorization"),
          "Bearer test-only",
        );
        if (init.method === "POST") {
          submissions++;
          assert.equal(address, baseUrl + path);
          const body = JSON.parse(String(init.body));
          assert.deepEqual(twelve ? body.input.images : body.image_urls, refs);
          return Response.json(
            twelve ? { id, status: "queued" } : { data: [{ task_id: id }] },
          );
        }
        assert.equal(address, baseUrl + (twelve ? "/task/" : "/tasks/") + id);
        return Response.json(
          twelve
            ? { id, status: "completed", outputs: [url] }
            : {
                data: {
                  id,
                  status: "completed",
                  result: { images: [{ url: [url] }] },
                },
              },
        );
      },
    );
    const adapter = createHostAdapter(
      {
        id: provider,
        provider,
        baseUrl,
        credentialRef: "test",
        kind: "user_byok",
        displayName: provider,
        state: "active",
        concurrencyLimit: 1,
        capabilities: {
          modalities: ["image"],
          operations: ["edit"],
          async: true,
        },
      },
      async () => "test-only",
    );
    const job = await adapter.submit({
      model: "gemini-2.5-flash-image",
      prompt: "blue square",
      requestedOutputs: 1,
      idempotencyKey: "test-one",
      attachments: [
        {
          id: "reference",
          name: "source",
          mime: "image/png",
          size: 8,
          dataUrl: refs[0],
        },
      ],
      privacyMode: "byok_local",
      connectionId: provider,
    });
    assert.equal(job.providerJobId, id);
    assert.equal((await adapter.getStatus(id)).status, "succeeded");
    assert.deepEqual(await adapter.listResults(id), [
      { providerJobId: id, url, index: 0 },
    ]);
    assert.equal(submissions, 1);
  });
}
