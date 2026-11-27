import { isTauri } from "@tauri-apps/api/core";
import { useState } from "react";
import type { CreationProject } from "../../domain/creationTypes.ts";
import { Button } from "../ui";
import { SettingRow } from "./SettingsControls";
import VisualDnaSettings from "./VisualDnaSettings";

export default function VisualDnaSettingsEntry({
  project,
}: {
  project?: CreationProject;
}) {
  const [open, setOpen] = useState(false);
  if (!isTauri()) return null;
  return (
    <section className="pen-settings-group">
      <h3>视觉基因</h3>
      <SettingRow
        id="visual-dna-settings"
        title="视觉规则"
        description="查看适用范围、审批晋升和回退版本。"
      >
        <Button
          type="button"
          variant="secondary"
          heightTier="40px"
          onClick={() => setOpen(true)}
        >
          管理视觉基因
        </Button>
      </SettingRow>
      {open && (
        <VisualDnaSettings
          key={project?.id}
          project={project}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}
