import type { Asset, AssetFilter } from "../../domain/assets.ts";
import type { CreationProject } from "../../domain/creationTypes.ts";
import type { AssetArchiveState } from "../../features/creation/index.ts";

export interface AssetPanelProps {
  onSaveReview?: (
    review: import("../../domain/assets.ts").AssetReview,
    expected?: string,
  ) => Promise<{ savedId: string; message: string }>;
  search?: {
    detail?: Asset;
    filter?: Pick<AssetFilter, "query" | "type" | "tag">;
  };
  docked?: boolean;
  onExpand?: () => void;
  onDock?: () => void;
  project?: CreationProject;
  projects?: CreationProject[];
  libraryAssets?: Asset[];
  onOpenStoryboard?: () => void;
  onClose: () => void;
  projectScoped?: boolean;
  assets: Asset[];
  archiveAssets?: Asset[];
  subjects: Asset[];
  trashedAssets?: Asset[];
  onAdd: (assets: Asset[], subject: boolean) => void;
  onRestoreAsset?: (assetId: string) => void;
  onPermanentlyDeleteAsset?: (assetId: string) => void;
  onDeleteAsset?: (assetId: string) => void;
  archive?: AssetArchiveState;
}
