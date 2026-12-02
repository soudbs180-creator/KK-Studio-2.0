import { createContext } from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
export const CanvasMessageOrigin = createContext<{
  projectId: string;
  items: readonly CanvasCollectionItem[];
  locate: (id: string) => void;
} | null>(null);
