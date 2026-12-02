import type { ComponentProps } from "react";
import type { CanvasReference } from "../../domain/canvasItems";
import { useCanvasOperations } from "../../runtime/canvasCommandRuntime.tsx";
import TokenizedComposerInput from "../composer/TokenizedComposerInput.tsx";

export default function CanvasComposerInput({
  references,
  onRemoveReference,
  ...input
}: Omit<
  ComponentProps<typeof TokenizedComposerInput>,
  "referenceEntries" | "onReferenceSlotChange" | "onRemoveReference"
> & {
  references: CanvasReference[];
  onRemoveReference?: (connectionId: string) => void;
}) {
  const operations = useCanvasOperations();
  return (
    <TokenizedComposerInput
      {...input}
      referenceEntries={references.flatMap((reference) =>
        reference.assetId
          ? [
              {
                id: reference.assetId,
                assetId: reference.assetId,
                name: reference.title,
                slot: reference.slot,
              },
            ]
          : [],
      )}
      onReferenceSlotChange={(assetId, referenceSlot) => {
        const reference = references.find((entry) => entry.assetId === assetId);
        const edge = operations
          ?.getState()
          .canvas.edges.find((entry) => entry.id === reference?.id);
        if (edge)
          void operations?.executeOperation({
            op: "update_card",
            payload: { id: edge.source, patch: { referenceSlot } },
          });
      }}
      onRemoveReference={(assetId) => {
        const reference = references.find((entry) => entry.assetId === assetId);
        if (reference?.id) onRemoveReference?.(reference.id);
      }}
    />
  );
}
