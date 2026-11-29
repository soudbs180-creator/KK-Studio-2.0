import { projectResourceVersions } from "./projectResourceVersions.ts";
import { useState } from "react";
import "./projectRecords.css";
import type { CreationProject } from "../../domain/creationTypes.ts";
import DocumentEditor, { type RecordAction } from "./DocumentEditor";
import CompositionEditor from "./CompositionEditor";
export default function ProjectRecordsPanel({
  project,
  run,
}: {
  project: CreationProject;
  run: RecordAction;
}) {
  const [section, setSection] = useState<"documents" | "groups">("documents");
  const resources = new Map<string, string>();
  for (const ref of project.projectAssetRefs ?? [])
    resources.set(ref.id, ref.name);
  for (const item of project.items)
    resources.set(item.assetId ?? item.id, item.title);
  for (const doc of project.projectRecords?.documents ?? [])
    resources.set(doc.id, doc.name);
  return (
    <div className="project-record-editors">
      <div role="tablist" aria-label="项目资料">
        {(["documents", "groups"] as const).map((value, i) => (
          <button
            type="button"
            key={value}
            id={"records-tab-" + value}
            role="tab"
            aria-selected={section === value}
            aria-controls={"records-panel-" + value}
            tabIndex={section === value ? 0 : -1}
            onClick={() => setSection(value)}
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
                return;
              e.preventDefault();
              const target =
                e.key === "Home"
                  ? "documents"
                  : e.key === "End"
                    ? "groups"
                    : i
                      ? "documents"
                      : "groups";
              setSection(target);
              document.getElementById("records-tab-" + target)?.focus();
            }}
          >
            {i ? "组合" : "文档"}
          </button>
        ))}
      </div>
      <section
        role="tabpanel"
        id="records-panel-documents"
        aria-labelledby="records-tab-documents"
        hidden={section !== "documents"}
      >
        <DocumentEditor
          documents={project.projectRecords?.documents ?? []}
          run={run}
        />
      </section>
      <section
        role="tabpanel"
        id="records-panel-groups"
        aria-labelledby="records-tab-groups"
        hidden={section !== "groups"}
      >
        <CompositionEditor
          compositions={project.projectRecords?.compositions ?? []}
          resources={resources}
          versions={projectResourceVersions(project)}
          run={run}
        />
      </section>
    </div>
  );
}
