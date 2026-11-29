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
  GridSplitDialog,
  ImageCapabilityDialog,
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
} from "../../features/image-edit/index.ts";
import type { ImageCapabilityId } from "../../../packages/creation-contracts/index.ts";
import EditComposer from "./EditComposer.tsx";
import ImageEditorCanvas from "./ImageEditorCanvas.tsx";
import ImageEditorResults, {
  imageEditorOutputs,
  ImageEditorResultPreview,
} from "./ImageEditorResults.tsx";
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
  onUseResult,
}: {
  source: CanvasCollectionItem;
  references?: CanvasReference[];
  initialMode?: EditorMode;
  onClose: () => void;
  onUseResult?: (id: string) => void;
}) {
  const command = useContext(CanvasImageCommandContext),
    repair = visualRepairForImage(source, command?.reviewComments, initialMode),
    mask = useMaskDocument(source, undefined, repair),
    document = mask.document;
  const initialPrompt = source.imageEditPrompt ?? repair?.content ?? "";
  const [tool, setTool] = useState<ImageTool>("browse"),
    [mode, setMode] = useState<EditorMode>(initialMode),
    [capability, setCapability] = useState<ImageCapabilityId>(),
    [brushWidth, setBrushWidth] = useState(32),
    [color, setColor] = useState(EDIT_COLORS[0].color),
    [selectionOnly, setSelectionOnly] = useState(true),
    [prompt, setPrompt] = useState(initialPrompt),
    [active, setActive] = useState<string>(),
    [resultId, setResultId] = useState<string>(),
    [comparing, setComparing] = useState(false);
  const outputs = imageEditorOutputs(
    source,
    mode,
    command?.tasks ?? [],
    command?.items ?? [],
  );
  const selectedResult = outputs.images.find((image) => image.id === resultId);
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
  function selectResult(id?: string, compare = false) {
    drawing.cancel();
    setResultId(id);
    setComparing(compare);
  }
  function useResult(id: string) {
    if (onUseResult) onUseResult(id);
    else if (command?.openPreview) {
      onClose();
      command.openPreview(id);
    }
  }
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
        onMode={(next) => {
          selectResult();
          setMode(next);
        }}
        locked={loading}
        onClose={onClose}
      />
      {mode === "upscale" && (
        <div hidden={Boolean(selectedResult)}>
          <ImageCapabilityDialog
            source={source}
            capabilityId="image.upscale"
            embedded
            onClose={closeMode}
          />
        </div>
      )}
      {mode === "crop" && (
        <GridSplitDialog source={source} cropOnly onClose={closeMode} />
      )}
      <div
        className="image-editor-redraw"
        hidden={mode !== "redraw" || Boolean(selectedResult)}
      >
        <ImageEditorPreviewInfo count={document.regions.length} />
        <ImageEditorCanvas
          source={source}
          mask={mask}
          drawing={drawing}
          viewport={viewport}
          loading={loading}
          tool={tool}
          onTool={setTool}
          brushWidth={brushWidth}
          onBrushWidth={setBrushWidth}
          color={color}
          onColor={setColor}
          region={region}
          onClearRegion={() => setActive(undefined)}
          onCapability={setCapability}
        />
        <ImageEditorViewControls
          onFit={viewport.reset}
          onActualSize={viewport.actualSize}
          panning={tool === "browse"}
          onCompare={
            outputs.images.length
              ? () => selectResult(outputs.images.at(-1)?.id, true)
              : undefined
          }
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
      {selectedResult && (
        <ImageEditorResultPreview
          source={source}
          result={selectedResult}
          comparing={comparing}
          onCompare={() => setComparing(!comparing)}
          onBack={() => {
            selectResult();
            requestAnimationFrame(() =>
              viewport.ref.current?.focus({ preventScroll: true }),
            );
          }}
        />
      )}
      <ImageEditorResults
        {...outputs}
        selected={selectedResult}
        onSelect={(image) => selectResult(image.id)}
        onUse={
          selectedResult && (onUseResult || command?.openPreview)
            ? () => useResult(selectedResult.id)
            : undefined
        }
      />
      <ImageCapabilityDialog
        source={source}
        capabilityId={capability}
        onClose={() => setCapability(undefined)}
      />
    </div>
  );
}
