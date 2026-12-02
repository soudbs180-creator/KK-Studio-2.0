import test from "node:test";
import assert from "node:assert/strict";
import {
  workflowParameters,
  updateWorkflowParameter,
} from "../../src/features/comfyui/workflowParameters.ts";

const workflow = {
  model: {
    class_type: "CheckpointLoaderSimple",
    inputs: { ckpt_name: "sd15.safetensors" },
  },
  pos: { class_type: "CLIPTextEncode", inputs: { text: "cat" } },
  neg: { class_type: "CLIPTextEncode", inputs: { text: "blur" } },
  latent: {
    class_type: "EmptyLatentImage",
    inputs: { width: 512, height: 768 },
  },
  sampler: {
    class_type: "KSampler",
    inputs: {
      positive: ["pos", 0],
      negative: ["neg", 0],
      seed: 12,
      steps: 20,
      sampler_name: "euler",
    },
  },
};

test("extracts conditioning roles from graph links, not node order or prompt content", () => {
  const parameters = workflowParameters(workflow);
  assert.equal(parameters.find((p) => p.nodeId === "pos")?.label, "正向提示词");
  assert.equal(parameters.find((p) => p.nodeId === "neg")?.label, "反向提示词");
  assert.deepEqual(parameters.map((p) => p.input).sort(), [
    "ckpt_name",
    "height",
    "sampler_name",
    "seed",
    "steps",
    "text",
    "text",
    "width",
  ]);
});

test("updates one scalar immutably and preserves links and unknown custom nodes", () => {
  const graph = {
    ...workflow,
    custom: { class_type: "CustomNode", inputs: { setting: { keep: true } } },
  };
  const changed = updateWorkflowParameter(graph, "latent", "width", 1024);
  assert.equal(changed.latent.inputs?.width, 1024);
  assert.equal(graph.latent.inputs.width, 512);
  assert.deepEqual(changed.custom, graph.custom);
  assert.deepEqual(changed.sampler.inputs?.negative, ["neg", 0]);
  assert.throws(() => updateWorkflowParameter(graph, "latent", "width", -8));
  assert.throws(() =>
    updateWorkflowParameter(
      graph,
      "sampler",
      "seed",
      Number.MAX_SAFE_INTEGER + 1,
    ),
  );
  assert.throws(() =>
    updateWorkflowParameter(graph, "sampler", "negative", "overwrite-link"),
  );
});

test("ignores linked widget values and survives conditioning cycles", () => {
  const graph = {
    ...workflow,
    pos: { class_type: "CLIPTextEncode", inputs: { text: ["loop", 0] } },
    loop: {
      class_type: "ConditioningCombine",
      inputs: { conditioning_1: ["loop", 0] },
    },
  };
  assert.ok(!workflowParameters(graph).some((p) => p.nodeId === "pos"));
});

test("music and motion expose only the scalar inputs supported by their own nodes", () => {
  const graph = {
    song: {
      class_type: "MiniMaxMusic3TextEncode",
      inputs: { lyrics: "", caption: "piano", max_duration: 12 },
    },
    ace: {
      class_type: "TextEncodeAceStepAudio15",
      inputs: { lyrics: ["other", 0], duration: 3 },
    },
    trim: { class_type: "TrimAudioDuration", inputs: { duration: 1 } },
    clip: {
      class_type: "MiniMaxH3ImageToVideo",
      inputs: { prompt: "blue", length: 100 },
    },
    unrelated: { class_type: "Other", inputs: { length: 3, lyrics: "keep" } },
  };
  const parameters = workflowParameters(graph);
  assert.ok(
    !parameters.some(
      (p) =>
        p.nodeId === "unrelated" ||
        (p.nodeId === "ace" && p.input === "lyrics"),
    ),
  );
  assert.equal(parameters.find((p) => p.input === "lyrics")?.multiline, true);
  const lyric = "[Verse]\n雨落在窗前\n[Chorus]\n沿着灯光走";
  assert.equal(
    updateWorkflowParameter(graph, "song", "lyrics", lyric).song.inputs?.lyrics,
    lyric,
  );
  assert.equal(
    updateWorkflowParameter(graph, "song", "max_duration", 12.04).song.inputs
      ?.max_duration,
    12.04,
  );
  assert.throws(() =>
    updateWorkflowParameter(graph, "song", "max_duration", 12.01),
  );
  assert.equal(
    updateWorkflowParameter(graph, "trim", "duration", 1.25).trim.inputs
      ?.duration,
    1.25,
  );
  for (const n of [0, NaN, Infinity, 1.001])
    assert.throws(() => updateWorkflowParameter(graph, "trim", "duration", n));
  assert.throws(() => updateWorkflowParameter(graph, "clip", "length", 5.5));
});

test("SDXL dual text inputs retain positive and negative conditioning roles", () => {
  const graph = {
    ...workflow,
    pos: {
      class_type: "CLIPTextEncodeSDXL",
      inputs: { text_g: "cat global", text_l: "cat local" },
    },
    neg: {
      class_type: "CLIPTextEncodeSDXL",
      inputs: { text_g: "blur global", text_l: "blur local" },
    },
  };
  const fields = workflowParameters(graph);
  assert.equal(fields.filter((p) => p.nodeId === "pos").length, 2);
  assert.ok(
    fields
      .filter((p) => p.nodeId === "neg")
      .every((p) => p.label.includes("反向提示词")),
  );
  const changed = updateWorkflowParameter(graph, "pos", "text_l", "blue glass");
  assert.equal(changed.pos.inputs?.text_l, "blue glass");
  assert.equal(changed.pos.inputs?.text_g, "cat global");
});
