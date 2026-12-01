import type {
  Dispatch,
  MutableRefObject,
  ReactNode,
  SetStateAction,
} from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import type { DesignCardWrite } from "../../domain/designCompositionWriteback.ts";
import type { ProjectCanvas } from "../../domain/projectCanvas";
import type { CreationTask } from "../../features/creation/index.ts";
import type { AgentCanvasBinding } from "./useAgentCanvasView";
import type { TaskOverview } from "../taskOverview";

/** Canvas host inputs, including the project-scoped Agent controller. */
export interface CanvasProps {
  projectId?: string;
  comfyRuntime?: import("../../features/comfyui/index.ts").ComfyRuntimePort;
  onFlush?: () => Promise<void>;
  onPersistDesignCard?: (
    write: DesignCardWrite,
    assertCurrent: () => void,
  ) => Promise<void>;
  operationDisabledReason?: string;
  onAtomicChange?: (
    items: CanvasCollectionItem[],
    canvas: ProjectCanvas,
  ) => void;
  agentViewRef?: MutableRefObject<AgentCanvasBinding | null>;
  onAgentViewChange?: () => void;
  projectStatus?: ReactNode;
  teamActions?: ReactNode;
  covered?: boolean;
  initialCanvas?: ProjectCanvas;
  importedGroupLayouts?: import("../../domain/creationTypes").ImportedGroupLayout[];
  onCanvasChange?: (canvas: ProjectCanvas) => void;
  onOpen?: (view: string) => void;
  chatOpen?: boolean;
  onOpenChat: () => void;
  onOpenTasks?: (placement?: "canvas") => void;
  taskOverview?: TaskOverview;
  onTaskOverviewChange?: (overview: TaskOverview) => void;
  tasks?: CreationTask[];
  onCancelTask?: (taskId: string) => void;
  onRetryTask?: (taskId: string) => void;
  items: CanvasCollectionItem[];
  onItemsChange: Dispatch<SetStateAction<CanvasCollectionItem[]>>;
  likedIds: Set<string>;
  onToggleLike: (id: string) => void;
}
