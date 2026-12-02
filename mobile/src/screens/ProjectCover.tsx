import { View } from "react-native";
import { useApplication } from "../application/AppProvider.tsx";
import type { MobileProject } from "../core/mobileModel.ts";
import { Icon } from "../ui/Icon.tsx";
import { OriginalPreview } from "../ui/OriginalPreview.tsx";
import { radii, spacing } from "../ui/geometry.ts";
import { useTheme } from "../ui/theme.tsx";

export function ProjectCover({
  project,
  detail = false,
}: {
  project: MobileProject;
  detail?: boolean;
}) {
  const { state } = useApplication();
  const t = useTheme();
  const image = state.snapshot?.assets.find(
    (asset) =>
      project.assetIds.includes(asset.id) &&
      asset.mime.startsWith("image/") &&
      !asset.hidden &&
      !asset.deleting,
  );
  return (
    <View
      style={{
        height: detail ? 180 : 163,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderTopLeftRadius: radii.card,
        borderTopRightRadius: radii.card,
        backgroundColor: t.phoneSurface,
      }}
    >
      {image ? (
        <OriginalPreview asset={image} cover />
      ) : (
        <Icon name="folder" size={detail ? 40 : 32} color={t.muted} />
      )}
    </View>
  );
}

export const projectCoverInfo = {
  padding: spacing.content,
  gap: spacing.controls / 2,
  minHeight: 68,
  justifyContent: "center",
} as const;
