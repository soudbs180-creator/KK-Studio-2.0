import { useRef, useState } from "react";
import { StartScenarioBar, type ScenarioPreset } from "./StartQuickLaunch.tsx";
import { useDismissible } from "./useDismissible.ts";
import UiIcon from "./UiIcon";
import type { CreationProject } from "../features/creation/index.ts";
export default function StartProjectEntry({
  nativeDesktop,
  projects,
  onOpenProject,
  onOpenProjects,
  ...scenarios
}: {
  nativeDesktop: boolean;
  projects: readonly CreationProject[];
  onOpenProject?: (id: string) => void;
  onOpenProjects?: () => void;
  activePresetId: string;
  onSelectPreset: (preset: ScenarioPreset) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useDismissible(open, root, () => setOpen(false), trigger);
  if (!nativeDesktop) return <StartScenarioBar {...scenarios} />;
  const recent = projects
    .filter((project) => project.trashedAt === undefined)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 5);
  return (
    <div ref={root} className="start-project-entry" data-pencil-node="n0yZ6">
      <button
        type="button"
        ref={trigger}
        className="start-project-trigger"
        data-kk-action="home.select-project"
        data-pencil-node="k9oa4h"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <UiIcon name="folder" size={16} />
        选择项目
        <UiIcon name="chevron-down" size={16} />
      </button>
      {open && (
        <div
          className="start-project-options"
          role="group"
          aria-label="项目与创作场景"
        >
          {onOpenProject &&
            recent.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenProject(p.id);
                }}
              >
                {p.name}
              </button>
            ))}
          {onOpenProjects && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenProjects();
              }}
            >
              全部项目
            </button>
          )}
          <StartScenarioBar
            {...scenarios}
            onSelectPreset={(p) => {
              scenarios.onSelectPreset(p);
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
