import {
  initialPose,
  initialScene,
  joints,
  putKey,
  sample,
  sceneSchema,
} from "./scene.js";
import { connectPhoneCamera } from "./phoneCamera.js";
import { makeViewport } from "./viewport.js";

const el = (id) => document.getElementById(id);
const status = (text) => {
  el("status").textContent = text;
};
const labels = [
  "头部",
  "左肩",
  "右肩",
  "左肘",
  "右肘",
  "左髋",
  "右髋",
  "左膝",
  "右膝",
];
const key = new URL(location.href).searchParams.get("project") || "local-stage";
let data = initialScene(),
  selected = "",
  cameraId = data.cameras[0].id,
  time = 0,
  playing = false;
let before = [],
  after = [],
  revision = 0,
  saveQueue = Promise.resolve(),
  database,
  viewport;
const actor = () => data.actors.find((a) => a.id === selected);
const camera = () =>
  data.cameras.find((c) => c.id === cameraId) ?? data.cameras[0];
function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("kk-design-director-scenes", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("scenes");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function persist() {
  const scene = data;
  saveQueue = saveQueue
    .then(
      () =>
        new Promise((resolve, reject) => {
          const tx = database.transaction("scenes", "readwrite"),
            table = tx.objectStore("scenes");
          const req = table.get(key);
          let conflict = false;
          req.onsuccess = () => {
            if ((req.result?.revision ?? 0) !== revision) {
              conflict = true;
              tx.abort();
              return;
            }
            table.put({ revision: revision + 1, scene }, key);
          };
          tx.oncomplete = () => {
            revision += 1;
            resolve();
          };
          tx.onabort = () =>
            reject(
              conflict
                ? Error("另一窗口已修改场景，请导出当前场景后重开。")
                : tx.error,
            );
          tx.onerror = () => reject(tx.error);
        }),
    )
    .catch((e) => status("本地保存失败：" + e.message));
}
function choices(select, values, current) {
  select.replaceChildren(
    ...values.map(([value, name]) => new Option(name, value)),
  );
  if (values.some(([v]) => v === current)) select.value = current;
}
function fields() {
  const a = actor(),
    part = el("joint").value,
    mode = el("mode").value;
  const pose = a && sample(a, time);
  const values = pose
    ? part
      ? (pose.joints[part] ?? [0, 0, 0])
      : pose[mode]
    : [0, 0, 0];
  ["x", "y", "z"].forEach((axis, i) => {
    el(axis).value = Number(
      (mode === "rotation" ? (values[i] * 180) / Math.PI : values[i]).toFixed(
        3,
      ),
    );
    el(axis).disabled = !a;
  });
  if (viewport) viewport.attach(playing ? "" : selected, part, mode);
}
function controls() {
  if (!actor()) selected = data.actors.at(-1)?.id ?? "";
  cameraId = camera().id;
  choices(
    el("object"),
    data.actors.map((a) => [a.id, a.name]),
    selected,
  );
  choices(
    el("camera"),
    data.cameras.map((c) => [c.id, c.name]),
    cameraId,
  );
  const rig = actor() && !["model", "box"].includes(actor().kind);
  choices(
    el("joint"),
    [["", "整个对象"], ...(rig ? joints.map((j, i) => [j, labels[i]]) : [])],
    el("joint").value,
  );
  el("mode").disabled = Boolean(el("joint").value);
  if (el("mode").disabled) el("mode").value = "rotation";
  el("name").value = actor()?.name ?? "";
  for (const id of ["name", "joint", "key", "remove"])
    el(id).disabled = !actor();
  el("duration").value = data.duration;
  el("scrub").max = data.duration;
  el("time").max = data.duration;
  el("time").value = Number(time.toFixed(2));
  el("scrub").value = time;
  el("lens").value = Number(viewport.readView().lens.toFixed(2));
  el("undo").disabled = !before.length;
  el("redo").disabled = !after.length;
  el("play").textContent = playing ? "暂停预演" : "播放预演";
  fields();
}
async function redraw() {
  await viewport.sync(data, time);
  controls();
}
function commit(next, note) {
  sceneSchema.parse(next);
  before.push(data);
  if (before.length > 32) before.shift();
  after = [];
  data = next;
  persist();
  void redraw().catch((e) => status(e.message));
  status(note);
}
function editActor(replace, note) {
  const a = actor();
  if (!a) return;
  commit(
    {
      ...data,
      actors: data.actors.map((item) => (item === a ? replace(item) : item)),
    },
    note,
  );
}
function transform(id, joint, mode, values) {
  const a = actor();
  if (!a || a.id !== id || !values.every(Number.isFinite)) return;
  const pose = sample(a, time);
  if (joint) pose.joints[joint] = values;
  else pose[mode] = values;
  editActor(
    (item) =>
      time === 0
        ? { ...item, base: pose, keys: item.keys.filter((k) => k.time !== 0) }
        : { ...item, keys: putKey(item.keys, time, pose) },
    "已记录对象变换",
  );
}
function at(t) {
  time = Math.max(0, Math.min(data.duration, t));
  viewport.setView(sample(camera(), time));
  return redraw();
}
function stop() {
  playing = false;
  el("play").textContent = "播放预演";
}
function download(url, name) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
}
function fileData(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: file.name, data: r.result.split(",")[1] });
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}
function on(id, event, fn) {
  el(id).addEventListener(event, async () => {
    try {
      await fn();
    } catch (e) {
      status("操作失败：" + e.message);
    }
  });
}
async function main() {
  viewport = makeViewport(el("viewport"), transform, (id) => {
    selected = id;
    el("joint").value = "";
    controls();
  });
  database = await openDb();
  const saved = await new Promise((resolve, reject) => {
    const req = database.transaction("scenes").objectStore("scenes").get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  if (saved) {
    data = sceneSchema.parse(saved.scene);
    revision = saved.revision;
  }
  await at(0);
  function add(kind, name, files) {
    const item = {
      id: crypto.randomUUID(),
      kind,
      name,
      base: initialPose(data.actors.length),
      keys: [],
      ...(files ? { files } : {}),
    };
    selected = item.id;
    commit({ ...data, actors: [...data.actors, item] }, "已添加 " + name);
  }
  on("add", "click", () =>
    add(el("kind").value, el("kind").selectedOptions[0].text),
  );
  on("models", "change", async () => {
    const files = [...el("models").files];
    if (!files.length) return;
    if (
      files.length > 40 ||
      files.some((f) => f.size > 32 * 1024 * 1024) ||
      files.reduce((n, f) => n + f.size, 0) > 64 * 1024 * 1024
    )
      throw Error("模型单文件上限 32 MiB，总计上限 64 MiB。");
    const main = files.filter((f) => /\.(glb|gltf)$/i.test(f.name));
    if (main.length !== 1)
      throw Error("请选择一个 GLB 或 GLTF 模型及其本地附件。");
    const packed = await Promise.all(files.map(fileData));
    await viewport.checkModel(packed);
    add("model", main[0].name, packed);
    el("models").value = "";
  });
  on("object", "change", () => {
    selected = el("object").value;
    el("joint").value = "";
    controls();
  });
  on("joint", "change", controls);
  on("mode", "change", fields);
  on("name", "change", () =>
    editActor(
      (a) => ({ ...a, name: el("name").value.trim() }),
      "已更新对象名称",
    ),
  );
  for (const axis of ["x", "y", "z"])
    on(axis, "change", () => {
      const mode = el("mode").value;
      transform(
        selected,
        el("joint").value,
        mode,
        ["x", "y", "z"].map(
          (id) =>
            el(id).valueAsNumber * (mode === "rotation" ? Math.PI / 180 : 1),
        ),
      );
    });
  on("remove", "click", () =>
    commit(
      { ...data, actors: data.actors.filter((a) => a.id !== selected) },
      "已移除对象，可撤销",
    ),
  );
  on("key", "click", () =>
    editActor(
      (a) => ({ ...a, keys: putKey(a.keys, time, sample(a, time)) }),
      "已记录对象关键帧",
    ),
  );
  on("addCamera", "click", () => {
    const c = {
      id: crypto.randomUUID(),
      name: "机位 " + (data.cameras.length + 1),
      base: viewport.readView(),
      keys: [],
    };
    cameraId = c.id;
    commit({ ...data, cameras: [...data.cameras, c] }, "已保存新机位");
  });
  on("camera", "change", async () => {
    cameraId = el("camera").value;
    await at(time);
  });
  on("cameraKey", "click", () => {
    const c = camera(),
      view = viewport.readView();
    commit(
      {
        ...data,
        cameras: data.cameras.map((v) =>
          v === c ? { ...c, keys: putKey(c.keys, time, view) } : v,
        ),
      },
      "已记录机位关键帧",
    );
  });
  on("recall", "click", () => at(time));
  on("lens", "change", () => {
    const v = el("lens").valueAsNumber;
    if (v >= 10 && v <= 200) viewport.setLens(v);
  });
  on("duration", "change", () => {
    const value = el("duration").valueAsNumber;
    commit({ ...data, duration: value }, "已保存时长");
    void at(Math.min(value, time));
  });
  on("time", "change", () => {
    stop();
    return at(el("time").valueAsNumber || 0);
  });
  on("scrub", "input", () => {
    stop();
    return at(el("scrub").valueAsNumber);
  });
  on("play", "click", () => {
    if (phone.driving()) throw Error("请先断开手机取景再播放预演。");
    if (playing) {
      stop();
      controls();
      return;
    }
    if (time >= data.duration) time = 0;
    playing = true;
    const start = performance.now() - time * 1000;
    async function tick() {
      if (!playing) return;
      await at((performance.now() - start) / 1000);
      if (time >= data.duration) {
        stop();
        controls();
        return;
      }
      requestAnimationFrame(() =>
        tick().catch((e) => {
          stop();
          status(e.message);
        }),
      );
    }
    return tick();
  });
  for (const id of ["undo", "redo"])
    on(id, "click", async () => {
      const [from, to] = id === "undo" ? [before, after] : [after, before];
      if (!from.length) return;
      stop();
      to.push(data);
      data = from.pop();
      persist();
      await at(Math.min(time, data.duration));
      status(id === "undo" ? "已撤销" : "已重做");
    });
  on("save", "click", () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data)], { type: "application/json" }),
    );
    download(url, "KK Design.kkstage");
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
  on("open", "change", async () => {
    const file = el("open").files[0];
    if (!file) return;
    if (file.size > 96 * 1024 * 1024) throw Error("场景文件超过 96 MiB。");
    const next = sceneSchema.parse(JSON.parse(await file.text()));
    for (const a of next.actors)
      if (a.kind === "model") await viewport.checkModel(a.files);
    stop();
    time = 0;
    cameraId = next.cameras[0].id;
    selected = "";
    commit(next, "已打开场景，可撤销");
    await at(0);
    el("open").value = "";
  });
  const phone = connectPhoneCamera({
    canvas: el("viewport").querySelector("canvas"),
    readView: viewport.readView,
    setView: viewport.setView,
    draw: viewport.draw,
    status,
    link: el("phoneLink"),
    button: el("phone"),
    canDrive: () => !playing,
    saveTake(keys) {
      if (!keys.length) return;
      const take = {
        id: crypto.randomUUID(),
        name: "手机运镜 " + (data.cameras.length + 1),
        base: keys[0].value,
        keys,
      };
      const next = {
        ...data,
        duration: Math.max(data.duration, Math.ceil(keys.at(-1).time)),
        cameras: [...data.cameras, take],
      };
      sceneSchema.parse(next);
      cameraId = take.id;
      commit(next, "已保存手机机位轨迹");
    },
  });
  on("phone", "click", phone.start);
  on("copyPhone", "click", async () => {
    await navigator.clipboard.writeText(el("phoneLink").href);
    status("配对链接已复制");
  });
  on("capture", "click", () => {
    download(viewport.png(), camera().name + ".png");
    status("已导出当前视角");
  });
  status(saved ? "已恢复当前项目的导演台" : "导演台就绪");
}
main().catch((e) => status("导演台启动失败：" + e.message));
