import { useEffect, useMemo, useState } from "react";
import type { CanvasGroup, ProjectCanvas } from "../../domain/projectCanvas";

// Mirrors the semantic --kk-border-default token so the default frame is a soft
// dark outline rather than a bright accent. A concrete hex is required here
// because GroupCard feeds this value into <input type="color">.
const DEFAULT_BORDER = "#3c3c3c";

export function useCanvasGroups(
  initialCanvas?: ProjectCanvas,
  imported?: ReadonlyArray<{ id: string; collapsed?: boolean | null }>,
) {
  const [groups, setGroups] = useState<CanvasGroup[]>(
    () => initialCanvas?.groups ?? [],
  );
  const importedStates = useMemo(
    () =>
      new Map(imported?.map((group) => [group.id, group.collapsed ?? false])),
    [imported],
  );
  // MiniMax 4.0.16 keeps a freshly grouped set visible as an expanded frame with
  // its title bar above it. Only an explicit "收纳" action collapses the group,
  // so the fallback must be expanded — matching imported projects (?? false).
  const collapsedIds = useMemo(
    () =>
      new Set(
        groups
          .filter(
            (group) => group.collapsed ?? importedStates.get(group.id) ?? false,
          )
          .map((group) => group.id),
      ),
    [groups, importedStates],
  );

  useEffect(() => {
    if (initialCanvas?.groups) setGroups(initialCanvas.groups);
  }, [initialCanvas?.groups]);

  const itemToGroup = useMemo(() => {
    const map = new Map<string, CanvasGroup>();
    for (const group of groups)
      for (const itemId of group.itemIds) map.set(itemId, group);
    return map;
  }, [groups]);

  function createGroup(itemIds: Iterable<string>): CanvasGroup | null {
    const ids = [...new Set(itemIds)];
    if (ids.length < 2) return null;
    const now = Date.now();
    const group: CanvasGroup = {
      id: `canvas-group-${crypto.randomUUID()}`,
      name: "资源包",
      itemIds: ids,
      borderColor: DEFAULT_BORDER,
      collapseMode: "info",
      layoutMode: "grid",
      createdAt: now,
      updatedAt: now,
    };
    setGroups((current) => [...current, group]);
    return group;
  }

  function updateGroup(id: string, patch: Partial<CanvasGroup>): void {
    setGroups((current) =>
      current.map((group) =>
        group.id === id ? { ...group, ...patch, updatedAt: Date.now() } : group,
      ),
    );
  }

  function toggleCollapsed(id: string): void {
    updateGroup(id, { collapsed: !collapsedIds.has(id) });
  }

  function ungroup(id: string): void {
    setGroups((current) => current.filter((group) => group.id !== id));
  }

  return {
    groups,
    setGroups,
    collapsedIds,
    itemToGroup,
    createGroup,
    updateGroup,
    toggleCollapsed,
    ungroup,
  };
}
