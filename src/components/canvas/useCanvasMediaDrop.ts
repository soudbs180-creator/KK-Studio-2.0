import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  type DragEvent,
} from "react";
import { flushSync } from "react-dom";
import {
  projectCanvasFingerprint,
  type ProjectCanvas,
} from "../../domain/projectCanvas";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import {
  CANVAS_IMAGE_DRAG,
  draggedImage,
  currentDragKind,
  type DragMediaKind,
  withDroppedImage,
} from "../../domain/canvasMediaDrag";
import {
  loadStoredAsset,
  readImageDimensions,
  storeGeneratedAsset,
} from "../../features/creation/index.ts";
import { toSurfacePoint } from "./canvasSurface";
import type { useCanvasControls } from "./useCanvasControls";

export function useCanvasMediaDrop(
  projectId: string | undefined,
  items: CanvasCollectionItem[],
  update: Dispatch<SetStateAction<CanvasCollectionItem[]>>,
  controls: ReturnType<typeof useCanvasControls>,
  graph: Pick<ProjectCanvas, "edges" | "groups"> & {
    onAtomicChange?: (
      items: CanvasCollectionItem[],
      canvas: ProjectCanvas,
    ) => void;
  },
) {
  const [hint, setHint] = useState("");
  const [target, setTarget] = useState("");
  const [sync, setSync] = useState<{
    kind: DragMediaKind;
    dimensions: { mediaWidth?: number; mediaHeight?: number };
    prior: string;
    assetId: string;
    title: string;
  } | null>(null);
  const latest = useRef({ controls, graph, update });
  latest.current = { controls, graph, update };
  function commit(
    list: CanvasCollectionItem[],
    point?: { id: string; x: number; y: number },
  ) {
    const { controls: c, graph: g, update: u } = latest.current;
    const positions = point
      ? { ...c.nodes, [point.id]: { x: point.x, y: point.y } }
      : c.nodes;
    const canvas: ProjectCanvas = {
      version: 1,
      positions,
      edges: g.edges,
      groups: g.groups,
      viewport: c.transform,
    };
    flushSync(() => {
      if (point) c.setNodes(positions);
      if (g.onAtomicChange) {
        c.publishedCanvas.current = projectCanvasFingerprint(canvas);
        g.onAtomicChange(list, canvas);
      } else u(list);
    });
  }
  const life = useRef(0);
  useEffect(() => {
    if (!target) return;
    const node = controls.containerRef.current?.querySelector<HTMLElement>(
      '[data-canvas-node][data-node-id="' + CSS.escape(target) + '"]',
    );
    node?.setAttribute("data-image-drop-target", "");
    return () => node?.removeAttribute("data-image-drop-target");
  }, [target, controls.containerRef]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    setHint("");
    setTarget("");
    setSync(null);
    return () => {
      life.current++;
    };
  }, [projectId]);
  function destination(e: DragEvent) {
    const frame =
      e.target instanceof Element
        ? e.target.closest<HTMLElement>("[data-canvas-node]")
        : null;
    return frame?.dataset.nodeId;
  }
  function over(e: DragEvent) {
    const internal = e.dataTransfer.types.includes(CANVAS_IMAGE_DRAG);
    const external = Array.from(e.dataTransfer.items).find(
      (i) => i.kind === "file" && /^(image|audio|video)\//.test(i.type),
    );
    if (!internal && !external) return;
    const kind = internal ? currentDragKind() : external!.type.split("/")[0];
    e.preventDefault();
    const id = destination(e);
    const node = itemsRef.current.find((n) => n.id === id);
    const allowed =
      !id || (node?.kind === kind && !node.canvasPresentation?.locked);
    e.dataTransfer.dropEffect = allowed ? "copy" : "none";
    setTarget(allowed ? (id ?? "") : "");
    setHint(
      allowed
        ? id
          ? "原位更新，保留位置、层级、分组和连线"
          : "松开以并排放置"
        : "此对象已锁定或媒体类型不匹配",
    );
  }
  async function drop(e: DragEvent) {
    const data = draggedImage(e.dataTransfer);
    const files = Array.from(e.dataTransfer.files);
    if (!data && !files.length) return;
    const file = files[0];
    if (
      !data &&
      (files.length !== 1 || !/^(image|audio|video)\//.test(file.type))
    ) {
      e.preventDefault();
      setHint("请每次拖入一份图片、音频或视频");
      return;
    }
    const kind: DragMediaKind =
      data?.kind ??
      (file ? (file.type.split("/")[0] as DragMediaKind) : "image");
    const title = data?.title ?? file.name;
    const sourceMessageId = data?.messageId;
    e.preventDefault();
    e.stopPropagation();
    setHint("");
    setTarget("");
    setSync(null);
    const id = destination(e),
      old = itemsRef.current.find((n) => n.id === id),
      epoch = life.current;
    if (id && (!old || old.kind !== kind || old.canvasPresentation?.locked))
      return;
    const point = toSurfacePoint(e.currentTarget as HTMLElement, {
      x: e.clientX,
      y: e.clientY,
    });
    const world = {
      x: (point.x - controls.transform.x) / controls.transform.scale,
      y: (point.y - controls.transform.y) / controls.transform.scale,
    };
    try {
      const asset = data?.assetId
        ? await loadStoredAsset(data.assetId)
        : await storeGeneratedAsset({
            source: data?.src ?? file,
            sourceKind: "upload",
          });
      if (epoch !== life.current) return;
      if (!asset || !asset.mime.startsWith(kind + "/"))
        throw new Error("无法读取拖入的原图");
      let natural: { mediaWidth?: number; mediaHeight?: number } = {};
      if (kind === "image") {
        const { width, height } = await readImageDimensions(asset.preview);
        natural = { mediaWidth: width, mediaHeight: height };
      }
      if (epoch !== life.current) return;
      if (id) {
        if (
          !itemsRef.current.some(
            (n) =>
              n.id === id &&
              n.assetId === old?.assetId &&
              !n.canvasPresentation?.locked,
          )
        )
          throw new Error("目标已改变，请重新拖放");
        commit(
          itemsRef.current.map((n) =>
            n.id === id
              ? {
                  ...withDroppedImage(n, asset.assetId, title),
                  sourceMessageId,
                  ...natural,
                }
              : n,
          ),
        );
        // Selection raises a frame above its siblings. Replacing its media must keep the layer.
        if (
          old?.assetId &&
          old.assetId !== asset.assetId &&
          itemsRef.current.some((n) => n.id !== id && n.assetId === old.assetId)
        )
          setSync({
            kind,
            dimensions: natural,
            prior: old.assetId,
            assetId: asset.assetId,
            title,
          });
      } else {
        const nodeId = kind + "-" + crypto.randomUUID();
        const added = withDroppedImage(
          {
            id: nodeId,
            title,
            description: "",
            kind,
            referenceOnly: false,
            sourceMessageId,
            ...natural,
          },
          asset.assetId,
          title,
        );
        commit([...itemsRef.current, added], { id: nodeId, ...world });
        latest.current.controls.setSelectedNode(nodeId);
      }
    } catch (e) {
      if (epoch === life.current)
        setHint(e instanceof Error ? e.message : "原图读取失败");
    }
  }
  return {
    target,
    hint,
    sync,
    clear() {
      setSync(null);
      setHint("");
      setTarget("");
    },
    apply() {
      if (sync)
        commit(
          itemsRef.current.map((n) =>
            n.kind === sync.kind &&
            n.assetId === sync.prior &&
            !n.canvasPresentation?.locked
              ? {
                  ...withDroppedImage(n, sync.assetId, sync.title),
                  ...sync.dimensions,
                }
              : n,
          ),
        );
      setSync(null);
    },
    events: {
      onDragOverCapture: over,
      onDropCapture: drop,
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setHint("");
          setTarget("");
        }
      },
    },
  };
}
