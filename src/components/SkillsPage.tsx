import SkillTemplates from "./SkillTemplates";
import InstalledPluginCatalog from "./InstalledPluginCatalog";
import { useEffect, useRef, useState } from "react";
import {
  applySkillInstructions,
  createSkillRegistry,
  ensureTemplates,
  searchSkillRecords,
  serializeSkill,
  type SkillRecord,
  type SkillRegistry,
} from "../features/skills/index.ts";
import SkillEditor from "./SkillEditor";
import ConnectorCatalog from "./ConnectorCatalog";
import SkillCollection from "./SkillCollection";
import SkillPageControls, { type ExtensionView } from "./SkillPageControls";
export { ensureTemplates } from "../features/skills/index.ts";
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

function downloadSkill(record: SkillRecord, format: "json" | "markdown"): void {
  const blob = new Blob([serializeSkill(record, format)], {
    type: format === "json" ? "application/json" : "text/markdown",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download =
    record.manifest.id + (format === "json" ? ".json" : ".SKILL.md");
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function SkillsPage({
  registry: providedRegistry,
  onApply,
  onOpenMcp,
  onOpenPlugins,
  defaultView = "skills",
}: {
  registry?: SkillRegistry;
  onApply?: (record: SkillRecord) => string | Promise<string> | void;
  onOpenMcp?: () => void;
  onOpenPlugins?: () => void;
  defaultView?: ExtensionView | "connectors";
}) {
  const [localRegistry] = useState(createSkillRegistry);
  const registry = providedRegistry ?? localRegistry;
  const [, refresh] = useState(0);
  const [tab, setTab] = useState<"catalog" | "mine">("mine");
  const [view, setView] = useState<ExtensionView>(
    defaultView === "connectors" ? "plugins" : defaultView,
  );
  const [pluginConnections, setPluginConnections] = useState(
    defaultView === "connectors",
  );
  const [pluginGallery, setPluginGallery] = useState(true);
  const [skillGallery, setSkillGallery] = useState(true);
  const showPluginConnections = view === "plugins" && pluginConnections;
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<SkillRecord | null>(null);
  const [example, setExample] = useState<readonly [string, string]>();
  const [editorOpen, setEditorOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const importSequence = useRef(0);
  const activeReader = useRef<FileReader | null>(null);
  function openPluginConnections() {
    setPluginConnections(true);
    setQuery("");
  }
  useEffect(() => {
    setView(defaultView === "connectors" ? "plugins" : defaultView);
    setPluginConnections(defaultView === "connectors");
    setQuery("");
  }, [defaultView]);
  useEffect(() => {
    try {
      if (registry.persistenceWarning) {
        setStatus(registry.persistenceWarning);
        return;
      }
      ensureTemplates(registry);
      registry.persistPending();
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Skill 初始化失败，原有记录未改变。",
      );
    }
    refresh((value) => value + 1);
  }, [registry]);
  useEffect(
    () => () => {
      importSequence.current += 1;
      activeReader.current?.abort();
      activeReader.current = null;
    },
    [],
  );
  const records = registry.listRecords();
  const visible = searchSkillRecords(records, query, category);
  const redraw = (message: string): void => {
    setStatus(message);
    refresh((value) => value + 1);
  };
  function openCreate(): void {
    setEditing(null);
    setExample(undefined);
    setEditorOpen(true);
    setStatus("");
  }
  function importFile(file: File): void {
    const sequence = ++importSequence.current;
    activeReader.current?.abort();
    if (file.size > MAX_IMPORT_BYTES) {
      setStatus("Skill 文件超过 2 MB 限制，未读取原文件。");
      return;
    }
    const reader = new FileReader();
    activeReader.current = reader;
    reader.onload = () => {
      if (sequence !== importSequence.current) return;
      try {
        const value = file.name.toLowerCase().endsWith(".json")
          ? JSON.parse(String(reader.result))
          : String(reader.result);
        registry.importSkill(value);
        redraw("Skill 已导入本地库；它只提供文本指令，不会自动执行。");
        activeReader.current = null;
      } catch (error) {
        setStatus(
          error instanceof Error
            ? error.message
            : "Skill 导入失败，原记录未改变。",
        );
      } finally {
        if (sequence === importSequence.current) activeReader.current = null;
      }
    };
    reader.onerror = () => {
      if (sequence === importSequence.current)
        setStatus("Skill 文件读取失败，原记录未改变。");
      if (sequence === importSequence.current) activeReader.current = null;
    };
    reader.onabort = () => {
      if (sequence === importSequence.current) activeReader.current = null;
    };
    reader.readAsText(file);
  }
  return (
    <section
      className="catalog-page catalog-page-skills"
      aria-label="扩展"
      data-extension-view={view}
      data-pencil-node={
        view === "skills"
          ? tab === "mine"
            ? "KYIPR"
            : "H4bPse"
          : showPluginConnections
            ? "jomEt"
            : "vMhYV"
      }
    >
      <div className="extensions-page-content">
        {view === "skills" && tab === "catalog" ? (
          <>
            <SkillTemplates
              onBack={() => {
                setTab("mine");
                setStatus("");
              }}
              onChoose={(value) => {
                openCreate();
                setExample(value);
              }}
            />
            {status && (
              <p className="catalog-page-status" role="status">
                {status}
              </p>
            )}
          </>
        ) : (
          <>
            <SkillPageControls
              view={view}
              query={query}
              status={status}
              category={category}
              categories={Array.from(
                new Set(
                  records
                    .filter((record) => skillGallery || record.installed)
                    .map((record) => record.manifest.category),
                ),
              )}
              onCategory={setCategory}
              fileInput={fileInput}
              onView={(next) => {
                setTab("mine");
                setPluginConnections(false);
                setCategory("全部");
                setView(next);
                setQuery("");
                setStatus("");
              }}
              onQuery={setQuery}
              onCreate={openCreate}
              onImport={importFile}
              showGallery={view === "skills" ? skillGallery : pluginGallery}
              showPluginConnections={showPluginConnections}
              onShowGallery={(show) => {
                if (view === "skills") setSkillGallery(show);
                else setPluginGallery(show);
                setCategory("全部");
                setQuery("");
                setStatus("");
              }}
              onOpenMcp={onOpenMcp}
              onOpenPlugins={onOpenPlugins}
            />
            <div
              id="extensions-catalog-panel"
              role="tabpanel"
              aria-labelledby={`extensions-catalog-tab-${view}`}
            >
              {view === "skills" ? (
                <>
                  <SkillCollection
                    records={visible}
                    gallery={skillGallery}
                    onTopic={setCategory}
                    registry={registry}
                    onApply={onApply}
                    onEdit={(value) => {
                      setExample(undefined);
                      setEditing(value);
                      setEditorOpen(true);
                    }}
                    onExport={(value) => downloadSkill(value, "markdown")}
                    onStatus={redraw}
                  />
                  <button
                    className="ui-button skill-browse"
                    type="button"
                    data-kk-action="extensions.skill-templates"
                    onClick={() => {
                      setTab("catalog");
                      setStatus("");
                      setQuery("");
                      setCategory("全部");
                    }}
                  >
                    浏览模板
                  </button>
                </>
              ) : showPluginConnections || pluginGallery ? (
                <ConnectorCatalog
                  query={query}
                  onOpenMcp={onOpenMcp}
                  browse={!showPluginConnections}
                  onOpenConnections={openPluginConnections}
                />
              ) : (
                <InstalledPluginCatalog query={query} />
              )}
            </div>
          </>
        )}
      </div>
      {editorOpen && (
        <SkillEditor
          record={editing}
          example={example}
          onClose={() => setEditorOpen(false)}
          onSave={(value) => {
            try {
              if (editing) registry.updateSkill(editing.manifest.id, value);
              else registry.createSkill(value);
              setEditorOpen(false);
              redraw("Skill 已保存到本地库。");
            } catch (error) {
              setStatus(
                error instanceof Error
                  ? error.message
                  : "Skill 保存失败，原记录未改变。",
              );
            }
          }}
        />
      )}
    </section>
  );
}

export { applySkillInstructions };
