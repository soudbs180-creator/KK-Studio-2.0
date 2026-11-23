import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { sample } from "./scene.js";

const palette = new Map();
function material(color) {
  if (!palette.has(color))
    palette.set(color, new T.MeshStandardMaterial({ color, roughness: 0.8 }));
  return palette.get(color);
}
const sphere = new T.SphereGeometry(1, 20, 12),
  box = new T.BoxGeometry(1, 1, 1);
function shape(parent, geometry, color, x, y, z, sx, sy, sz) {
  const mesh = new T.Mesh(geometry, material(color));
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}
function mannequin(kind) {
  const root = new T.Group(),
    skin = kind === "child" ? 0xeabf91 : 0xd4ba9e,
    cloth = kind === "female" ? 0x708d9b : 0x657e83;
  const body = new T.Group();
  root.add(body);
  const k = kind === "child" ? 0.7 : kind === "female" ? 0.94 : 1;
  body.scale.setScalar(k);
  const chest = kind === "female" ? 0.21 : 0.245;
  shape(body, sphere, cloth, 0, 1.17, 0, chest, 0.34, 0.14);
  shape(body, sphere, cloth, 0, 0.91, 0, 0.19, 0.18, 0.13);
  const joint = (parent, name, x, y, z) => {
    const pivot = new T.Group();
    pivot.name = name;
    pivot.position.set(x, y, z);
    parent.add(pivot);
    return pivot;
  };
  const head = joint(body, "head", 0, 1.5, 0);
  shape(head, sphere, skin, 0, 0.16, 0, 0.135, 0.175, 0.14);
  shape(head, sphere, skin, 0, 0.14, 0.13, 0.035, 0.043, 0.04);
  for (const [side, sign] of [
    ["left", -1],
    ["right", 1],
  ]) {
    const hip = joint(body, side + "Hip", sign * 0.11, 0.87, 0);
    shape(hip, sphere, cloth, 0, -0.2, 0, 0.084, 0.23, 0.09);
    const knee = joint(hip, side + "Knee", 0, -0.4, 0);
    shape(knee, sphere, skin, 0, -0.19, 0, 0.06, 0.215, 0.06);
    shape(knee, sphere, cloth, 0, -0.4, 0.055, 0.078, 0.065, 0.13);
    const shoulder = joint(body, side + "Shoulder", sign * chest, 1.38, 0);
    shape(shoulder, sphere, cloth, sign * 0.017, -0.14, 0, 0.066, 0.165, 0.07);
    const elbow = joint(shoulder, side + "Elbow", sign * 0.034, -0.29, 0);
    shape(elbow, sphere, skin, 0, -0.14, 0, 0.055, 0.16, 0.055);
    shape(elbow, sphere, skin, 0, -0.29, 0, 0.052, 0.075, 0.035);
  }
  return root;
}
function bytes(file) {
  return Uint8Array.from(atob(file.data), (ch) => ch.charCodeAt(0));
}
async function loadModel(files) {
  const main = files.filter((f) => /\.(glb|gltf)$/i.test(f.name));
  if (main.length !== 1)
    throw Error("请选择一个 GLB 或 GLTF 及其本地依赖文件。");
  if (new Set(files.map((f) => f.name)).size !== files.length)
    throw Error("模型附件重名。");
  const urls = [];
  const manager = new T.LoadingManager();
  let missingResource = false;
  manager.onError = () => {
    missingResource = true;
  };
  function localUrl(data, type = "") {
    const url = URL.createObjectURL(new Blob([data], { type }));
    urls.push(url);
    return url;
  }
  manager.setURLModifier((uri) => {
    const inline =
      /^data:(image\/(?:png|jpeg|webp)|application\/(?:octet-stream|gltf-buffer));base64,/i.exec(
        uri,
      );
    if (inline)
      return localUrl(bytes({ data: uri.slice(inline[0].length) }), inline[1]);
    if (uri.startsWith("blob:" + location.origin + "/")) return uri;
    if (/^[a-z]+:|^\/|\\|(^|\/)\.\.(\/|$)/i.test(uri))
      throw Error("三维模型仅可读取已选择的本地附件。");
    const file = files.find(
      (f) => f.name === decodeURIComponent(uri.split("/").at(-1)),
    );
    if (!file) throw Error("缺少模型附件 " + uri);
    return localUrl(bytes(file));
  });
  try {
    const gltf = await new GLTFLoader(manager).parseAsync(
      bytes(main[0]).buffer,
      "",
    );
    if (missingResource) throw Error("模型附件加载失败。");
    return gltf.scene;
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
}
export function makeViewport(container, change, select) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x34383e);
  const camera = new T.PerspectiveCamera(40, 1, 0.02, 1500);
  const renderer = new T.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  container.append(renderer.domElement);
  const orbit = new OrbitControls(camera, renderer.domElement);
  const gizmo = new TransformControls(camera, renderer.domElement);
  scene.add(gizmo.getHelper(), new T.HemisphereLight(0xffffff, 0x8a8f92, 2));
  const light = new T.DirectionalLight(0xfff3d8, 2);
  light.position.set(4, 6, 3);
  scene.add(light);
  scene.add(new T.GridHelper(24, 48, 0x878a90, 0x54575c));
  const objects = new Map(),
    ray = new T.Raycaster();
  const models = new WeakMap();
  function ensureModel(files) {
    if (!models.has(files)) models.set(files, loadModel(files));
    return models.get(files);
  }
  let dragging = false,
    start,
    selectedId,
    selectedJoint,
    mode = "position";
  gizmo.addEventListener("dragging-changed", (event) => {
    orbit.enabled = !event.value;
    dragging = event.value;
    if (!event.value && gizmo.object) {
      const obj = gizmo.object;
      change(
        selectedId,
        selectedJoint,
        mode,
        mode === "rotation"
          ? obj.rotation.toArray().slice(0, 3)
          : obj[mode].toArray(),
      );
    }
  });
  renderer.domElement.addEventListener("pointerdown", (e) => {
    start = [e.clientX, e.clientY];
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (
      dragging ||
      gizmo.axis ||
      !start ||
      Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4
    )
      return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: (2 * (e.clientX - r.left)) / r.width - 1,
        y: 1 - (2 * (e.clientY - r.top)) / r.height,
      },
      camera,
    );
    let obj = ray.intersectObjects(
      [...objects.values()].map((v) => v.root),
      true,
    )[0]?.object;
    while (obj && !obj.userData.stageId) obj = obj.parent;
    if (obj) select(obj.userData.stageId);
  });
  new ResizeObserver(() => {
    const w = Math.max(1, container.clientWidth),
      h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  }).observe(container);
  function draw() {
    renderer.render(scene, camera);
  }
  orbit.addEventListener("change", draw);
  gizmo.addEventListener("change", draw);
  function setView(view) {
    camera.position.fromArray(view.position);
    orbit.target.fromArray(view.target);
    camera.setFocalLength(view.lens);
    orbit.update();
    draw();
  }
  function attach(id, joint, operation) {
    selectedId = id;
    selectedJoint = joint;
    mode = operation;
    const root = objects.get(id)?.root;
    const obj = joint ? root?.getObjectByName(joint) : root;
    if (obj) {
      gizmo.setMode(
        { position: "translate", rotation: "rotate", scale: "scale" }[
          operation
        ],
      );
      gizmo.attach(obj);
    } else gizmo.detach();
    draw();
  }
  function updatePose(root, pose) {
    root.position.fromArray(pose.position);
    root.rotation.fromArray(pose.rotation);
    root.scale.fromArray(pose.scale);
    for (const name of root.userData.joints ?? []) {
      root
        .getObjectByName(name)
        .rotation.fromArray(pose.joints[name] ?? [0, 0, 0]);
    }
  }
  let generation = 0;
  async function sync(data, time) {
    const run = ++generation;
    for (const [id, entry] of objects)
      if (!data.actors.some((a) => a.id === id && a.files === entry.files)) {
        if (gizmo.object) gizmo.detach();
        scene.remove(entry.root);
        objects.delete(id);
      }
    for (const a of data.actors) {
      if (!objects.has(a.id)) {
        const root = new T.Group();
        if (a.kind === "model") root.add(await ensureModel(a.files));
        else if (a.kind === "box")
          shape(root, box, 0xb9a27a, 0, 0.5, 0, 1, 1, 1);
        else {
          const rig = mannequin(a.kind);
          root.add(rig);
          root.userData.joints = [];
          rig.traverse((node) => {
            if (node.name) root.userData.joints.push(node.name);
          });
        }
        if (run !== generation) return;
        root.userData.stageId = a.id;
        objects.set(a.id, { root, files: a.files });
        scene.add(root);
      }
      updatePose(objects.get(a.id).root, sample(a, time));
    }
    draw();
  }
  return {
    sync,
    attach,
    setView,
    draw,
    checkModel: ensureModel,
    readView: () => ({
      position: camera.position.toArray(),
      target: orbit.target.toArray(),
      lens: camera.getFocalLength(),
    }),
    setLens(lens) {
      camera.setFocalLength(lens);
      draw();
    },
    png() {
      const h = gizmo.getHelper(),
        visible = h.visible;
      h.visible = false;
      draw();
      const out = renderer.domElement.toDataURL("image/png");
      h.visible = visible;
      draw();
      return out;
    },
  };
}
