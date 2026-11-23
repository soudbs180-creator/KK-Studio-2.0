import { z } from "zod";

const id = z.string().min(1).max(160);
const vector = (min, max) =>
  z.tuple(
    Array.from({ length: 3 }, () => z.number().finite().min(min).max(max)),
  );
const xyz = vector(-10000, 10000);
export const joints = [
  "head",
  "leftShoulder",
  "rightShoulder",
  "leftElbow",
  "rightElbow",
  "leftHip",
  "rightHip",
  "leftKnee",
  "rightKnee",
];
const pose = z.strictObject({
  position: xyz,
  rotation: xyz,
  scale: vector(0.01, 100),
  joints: z.partialRecord(z.enum(joints), xyz),
});
const view = z.strictObject({
  position: xyz,
  target: xyz,
  lens: z.number().min(10).max(200),
});
const key = (value) =>
  z.strictObject({ time: z.number().min(0).max(600), value });
const files = z
  .array(
    z.strictObject({
      name: z.string().min(1).max(250),
      data: z.string().min(1).max(45_000_000),
    }),
  )
  .min(1)
  .max(40);
const actor = z.strictObject({
  id,
  name: id,
  kind: z.enum(["male", "female", "child", "box", "model"]),
  base: pose,
  keys: z.array(key(pose)).max(2000),
  files: files.optional(),
});
const camera = z.strictObject({
  id,
  name: id,
  base: view,
  keys: z.array(key(view)).max(2000),
});
export const sceneSchema = z
  .strictObject({
    version: z.literal(1),
    duration: z.number().min(1).max(600),
    actors: z.array(actor).max(100),
    cameras: z.array(camera).min(1).max(40),
  })
  .superRefine((scene, ctx) => {
    const ids = new Set();
    for (const item of [...scene.actors, ...scene.cameras]) {
      if (ids.has(item.id))
        ctx.addIssue({ code: "custom", message: "场景对象标识重复" });
      ids.add(item.id);
      if (item.kind === "model" && !item.files)
        ctx.addIssue({ code: "custom", message: "三维模型文件缺失" });
      if (
        item.keys.some(
          (entry, i) =>
            entry.time > scene.duration ||
            (i > 0 && item.keys[i - 1].time >= entry.time),
        )
      )
        ctx.addIssue({ code: "custom", message: "关键帧时间无效" });
    }
  });
export function initialScene() {
  return {
    version: 1,
    duration: 5,
    actors: [],
    cameras: [
      {
        id: crypto.randomUUID(),
        name: "机位 1",
        base: { position: [4, 2.4, 5], target: [0, 1, 0], lens: 50 },
        keys: [],
      },
    ],
  };
}
export function initialPose(x = 0) {
  return {
    position: [x, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    joints: {},
  };
}
export function putKey(keys, time, value) {
  return [
    ...keys.filter((k) => k.time !== time),
    { time, value: structuredClone(value) },
  ].sort((a, b) => a.time - b.time);
}
function mix(a, b, t, angle = false) {
  if (Array.isArray(a)) return a.map((v, i) => mix(v, b[i], t, angle));
  if (typeof a === "number") {
    const delta = angle ? Math.atan2(Math.sin(b - a), Math.cos(b - a)) : b - a;
    return a + delta * t;
  }
  const result = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    result[key] = mix(
      a[key] ?? [0, 0, 0],
      b[key] ?? [0, 0, 0],
      t,
      angle || key === "rotation" || key === "joints",
    );
  }
  return result;
}
export function sample(track, time) {
  let prev = { time: 0, value: track.base };
  for (const next of track.keys) {
    if (next.time > time)
      return mix(
        prev.value,
        next.value,
        (time - prev.time) / (next.time - prev.time),
      );
    prev = next;
  }
  return structuredClone(prev.value);
}
