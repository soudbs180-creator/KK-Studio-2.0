import test from "node:test";
import assert from "node:assert/strict";
import { applySongSettings } from "../../src/features/comfyui/songWorkflow.ts";
import {
  workflowParameters,
  updateWorkflowParameter,
} from "../../src/features/comfyui/workflowParameters.ts";
import { buildGifWorkflow } from "../../src/features/comfyui/multiShotVideo.ts";
import { workflowOutputs } from "../../src/features/comfyui/workflowOutputs.ts";
test("the archived animation uses the frozen submitted graph after an editor change", () => {
  const graph = buildGifWorkflow("blue windmill", {
    size: "512x288",
    frames: 10,
    delayMs: 125,
  });
  assert.equal(graph.guide1.inputs?.prompt, "blue windmill");
  assert.equal(graph.audioVae, undefined);
  const file = { filename: "KK-loop_00001.mp4", subfolder: "", type: "output" };
  const history = {
    job: {
      prompt: [1, "job", graph, { client_id: "owned" }],
      outputs: { output: { images: [file] } },
    },
  };
  assert.deepEqual(workflowOutputs(history, ["owned"], true)[0].gif, {
    size: "512x288",
    frames: 10,
    delayMs: 130,
  });
  assert.deepEqual(workflowOutputs(history, ["other"], true), []);
  assert.throws(() =>
    buildGifWorkflow("a", { size: "768x768", frames: 16, delayMs: 100 }),
  );
});

test("local song controls update the submitted lyrics and audio length together", () => {
  const source = {
    guide1: {
      class_type: "MiniMaxH3ImageToVideo",
      inputs: { clip: ["clip", 0] },
    },
    audioTrim1: {
      class_type: "TrimAudioDuration",
      inputs: { audio: ["audio", 0] },
    },
    output: {
      class_type: "SaveAudioMP3",
      inputs: { audio: ["audioTrim1", 0] },
    },
  };
  const song = applySongSettings(source, {
    caption: "piano",
    lyrics: "",
    duration: 7,
  });
  assert.deepEqual(
    workflowParameters(song).map((p) => p.input),
    ["caption", "lyrics", "duration"],
  );
  const changed = updateWorkflowParameter(
    song,
    "output",
    "lyrics",
    "First line\nSecond line",
  );
  assert.match(
    String(changed.guide1.inputs?.prompt),
    /First line\nSecond line/,
  );
  const short = updateWorkflowParameter(changed, "output", "duration", 1.25);
  assert.equal(short.audioTrim1.inputs?.duration, 1.25);
  assert.deepEqual(short.guide1.inputs?.clip, ["clip", 0]);
  assert.throws(() => updateWorkflowParameter(song, "output", "duration", 11));
});
