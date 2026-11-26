import { useContext, useState } from "react";
import {
  CanvasImageCommandContext,
  useCanvasImageGeneration,
} from "../../runtime/canvasCommandRuntime.tsx";
import { GenerationStatus } from "../nodes/GenerationAction.tsx";
import type {
  CanvasCollectionItem,
  CanvasReference,
} from "../../domain/canvasItems.ts";
import { useImageModelCapabilities } from "../../features/models/index.ts";
import {
  EDIT_COLORS,
  EditToolbar,
  GridSplitDialog,
  ImageCanvasLayers,
  ImageCapabilityDialog,
  RegionPromptOverlay,
  RegionRetryList,
  handleEditorKeyDown,
  hasEditInstruction,
  maskBounds,
  useImageViewport,
  useInitialEditReferences,
  useMaskDocument,
  useMaskDrawing,
  validateEdit,
  visualRepairForImage,
  type ImageTool,
  type MaskRegion,
  type Point,
} from "../../features/image-edit/index.ts";
import type { ImageCapabilityId } from "../../../packages/creation-contracts/index.ts";
import EditComposer from "./EditComposer.tsx";
import ImageEditorHeader, {
  ImageEditorPreviewInfo,
  ImageEditorViewControls,
  type EditorMode,
} from "./ImageEditorHeader.tsx";

export default function ImageEditor({
  source,
  references: incoming = [],
  initialMode = "redraw",
  onClose,
}: {
  source: CanvasCollectionItem;
  references?: CanvasReference[];
  initialMode?: EditorMode;
  onClose: () => void;
}) {
  const command = useContext(CanvasImageCommandContext),
    repair =
      initialMode === "redraw"
        ? visualRepairForImage(source, command?.reviewComments ?? [])
        : undefined,
    mask = useMaskDocument(source, undefined, repair),
    document = mask.document;
  const [tool, setTool] = useState<ImageTool>("browse"),
    [mode, setMode] = useState<EditorMode>(initialMode),
    [capability, setCapability] = useState<ImageCapabilityId>(),
    [brushWidth, setBrushWidth] = useState(32),
    [color, setColor] = useState(EDIT_COLORS[0].color),
    [selectionOnly, setSelectionOnly] = useState(true),
    [prompt, setPrompt] = useState(
      source.imageEditPrompt ?? repair?.content ?? "",
    ),
    [active, setActive] = useState<string>(),
    [hover, setHover] = useState<Point>();
  const [refs, setReferences] = useInitialEditReferences(source, mask.setError);
  const capabilities = useImageModelCapabilities({
    source: source.generationSource === "codex" ? "codex" : "api",
    model: source.model ?? command?.model ?? "",
    connectionId: source.providerConnectionId ?? command?.providerConnectionId,
  });
  const inpaintSupported =
    selectionOnly &&
    Boolean(document.regions.length) &&
    capabilities.operations.inpaint === "supported";
  const generation = useCanvasImageGeneration({
      references: incoming,
      outputCount: 1,
      operation: inpaintSupported ? "inpaint" : undefined,
    }),
    loading = generation.phase === "loading";
  function selectRegion(region: MaskRegion) {
    setActive(region.id);
    const bounds = maskBounds(region.runs);
    viewport.centerOn({
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    });
  }
  const drawing = useMaskDrawing({
    document,
    tool,
    brushWidth,
    color,
    original: mask.original,
    disabled: loading || !mask.ready,
    zoom: () => viewport.view.scale,
    commit: mask.commit,
    onRegion: (region) => setActive(region.id),
    onError: mask.setError,
  });
  const viewport = useImageViewport({
    width: document.width,
    height: document.height,
    tool,
    ...drawing,
  });
  const validation = validateEdit(
    source,
    document,
    prompt,
    [...incoming, ...refs],
    capabilities,
    selectionOnly,
  );
  const canSend =
      mask.ready &&
      !loading &&
      generation.available &&
      !validation &&
      hasEditInstruction(document, prompt),
    region = document.regions.find((r) => r.id === active);
  const closeMode = mode === initialMode ? onClose : () => setMode(initialMode);
  function send() {
    if (canSend)
      void generation.run(prompt, 1, generation.model, {
        document,
        references: refs,
        selectionOnly,
      });
  }
  return (
    <div
      className="image-editor"
      onKeyDown={
        mode === "redraw"
          ? (e) => handleEditorKeyDown(e, loading, mask.history)
          : undefined
      }
    >
      <ImageEditorHeader
        mode={mode}
        onMode={setMode}
        locked={loading}
        onClose={onClose}
      />
      {mode === "upscale" && (
        <ImageCapabilityDialog
          source={source}
          capabilityId="image.upscale"
          embedded
          onClose={closeMode}
        />
      )}
      {mode === "crop" && (
        <GridSplitDialog source={source} cropOnly onClose={closeMode} />
      )}
      <div className="image-editor-redraw" hidden={mode !== "redraw"}>
        <ImageEditorPreviewInfo count={document.regions.length} />
        <div
          ref={viewport.ref}
          className="image-edit-viewport"
          role="region"
          aria-label="图片编辑画布"
          tabIndex={0}
          {...viewport.handlers}
          onPointerMove={(e) => {
            viewport.handlers.onPointerMove(e);
            const rect = e.currentTarget.getBoundingClientRect();
            setHover({
              x: (e.clientX - rect.x - viewport.view.x) / viewport.view.scale,
              y: (e.clientY - rect.y - viewport.view.y) / viewport.view.scale,
            });
          }}
        >
          <ImageCanvasLayers
            document={document}
            original={mask.original}
            scratch={drawing.scratch}
            ready={mask.ready}
            title={source.title}
            view={viewport.view}
          />
          {!mask.ready && <p role="status">正在读取原图…</p>}
          {tool === "brush" && hover && (
            <span
              className="image-brush-preview"
              style={{
                left: viewport.view.x + hover.x * viewport.view.scale,
                top: viewport.view.y + hover.y * viewport.view.scale,
                width: brushWidth * viewport.view.scale,
                height: brushWidth * viewport.view.scale,
              }}
            />
          )}
          <EditToolbar
            tool={tool}
            onTool={(value) => {
              drawing.cancel();
              setTool(value);
            }}
            brushWidth={brushWidth}
            onBrushWidth={setBrushWidth}
            color={color}
            onColor={setColor}
            undo={() => {
              mask.history("undo");
              setActive(undefined);
            }}
            redo={() => {
              mask.history("redo");
              setActive(undefined);
            }}
            canUndo={mask.canUndo}
            canRedo={mask.canRedo}
            hasRegions={document.regions.length > 0}
            onClear={() => {
              drawing.cancel();
              mask.commit({ ...document, regions: [] });
              setActive(undefined);
            }}
            disabled={loading || !mask.ready}
            onCapability={setCapability}
            gridSource={source}
          />
          <RegionPromptOverlay
            region={region}
            document={document}
            viewport={viewport.ref}
            view={viewport.view}
            disabled={loading}
            commit={mask.commit}
            onClose={() => setActive(undefined)}
          />
        </div>
        <ImageEditorViewControls
          onFit={viewport.reset}
          onActualSize={viewport.actualSize}
          panning={tool === "browse"}
          source={source}
          onPan={() => {
            drawing.cancel();
            setTool("browse");
          }}
        />
        <section
          className="image-edit-settings"
          aria-label="重绘设置"
          data-pencil-node="TRHQm"
        >
          <h3>重绘设置</h3>
          <EditComposer
            source={source}
            document={document}
            prompt={prompt}
            onPrompt={(value) => {
              setPrompt(value);
              command?.updateItem?.(source.id, { imageEditPrompt: value });
            }}
            references={refs}
            onReferences={(value) => {
              setReferences(value);
              command?.updateItem?.(source.id, {
                imageEditReferenceIds: value.flatMap((r) =>
                  r.assetId ? [r.assetId] : [],
                ),
              });
            }}
            onRegion={selectRegion}
            selectionOnly={selectionOnly}
            onSelectionOnly={setSelectionOnly}
            onSend={send}
            disabled={!canSend}
            loading={loading}
            onCancel={generation.cancel}
            onClose={onClose}
            onError={mask.setError}
          />
          {(mask.error || (generation.available && validation)) && (
            <p className="image-edit-feedback" role="status">
              {mask.error || validation}
            </p>
          )}
          <GenerationStatus generation={generation} />
          <RegionRetryList
            tasks={command?.tasks ?? []}
            sourceId={source.id}
            loading={loading}
            onRetry={command?.retryTask}
          />
        </section>
      </div>
      <ImageCapabilityDialog
        source={source}
        capabilityId={capability}
        onClose={() => setCapability(undefined)}
      />
    </div>
  );
}
