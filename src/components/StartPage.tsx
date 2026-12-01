import { useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { StartDiscoveryTabs } from "./StartDiscoveryTabs.tsx";
import { StartFeaturedSkills } from "./StartFeaturedSkills.tsx";
import BrandLogo from "./BrandLogo";
import FirstRunModelAccess from "./settings/FirstRunModelAccess.tsx";
import StartComposer from "./StartComposer";
import { useHorizontalScrollHint } from "./useHorizontalScrollHint";
import {
  emptyDraft,
  type CreationProject,
  type CreateProjectInput,
  type CreationDraft,
} from "../features/creation/index.ts";
import type { SkillRecord } from "../features/skills/index.ts";
import { INSPIRATIONS, INSPIRATION_CATEGORIES } from "./startInspirations.ts";
import {
  StartRecentProjects,
  StartScenarioBar,
  applyScenarioToDraft,
  chipScrollAriaLabel,
} from "./StartQuickLaunch.tsx";

export default function StartPage({
  onCreateProject,
  onOpenModel,
  onOpenSkills,
  onOpenExtension,
  modelConfigured = false,
  draft: externalDraft,
  onDraftChange,
  saveState = "saved",
  onRetrySave,
  skills = [],
  onApplySkill,
  recentProjects = [],
  onOpenProject,
  onOpenProjects,
  compact = false,
}: {
  onCreateProject: (
    input: CreateProjectInput,
  ) => string | undefined | Promise<string | undefined>;
  onOpenModel: () => void;
  onOpenSkills: () => void;
  onOpenExtension: (id: string) => void;
  modelConfigured?: boolean;
  draft?: CreationDraft;
  onDraftChange?: (
    draft: CreationDraft,
    changes?: Partial<CreationDraft>,
  ) => void;
  saveState?: "saved" | "saving" | "error";
  onRetrySave?: () => void;
  skills?: SkillRecord[];
  onApplySkill?: (record: SkillRecord) => string;
  recentProjects?: readonly CreationProject[];
  onOpenProject?: (id: string) => void;
  onOpenProjects?: () => void;
  compact?: boolean;
}) {
  const [localDraft, setLocalDraft] = useState(emptyDraft);
  const draft = externalDraft ?? localDraft;
  const [activeTab, setActiveTab] = useState<"inspiration" | "skill">(
    "inspiration",
  );
  const [status, setStatus] = useState("");
  const [activePresetId, setActivePresetId] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<(typeof INSPIRATION_CATEGORIES)[number]>("精选");
  const { ref: chipRowRef, ...chipScroll } = useHorizontalScrollHint(activeTab);
  const dockComposer = compact && !isTauri();
  const filteredInspirations = INSPIRATIONS.filter(
    (item) =>
      compact ||
      selectedCategory === "精选" ||
      item.category === selectedCategory,
  );
  function updateDraft(
    next: CreationDraft,
    changes?: Partial<CreationDraft>,
  ): void {
    if (onDraftChange) onDraftChange(next, changes);
    else setLocalDraft(next);
  }
  async function create(input: CreationDraft): Promise<void> {
    try {
      const error = await onCreateProject(input);
      if (error) setStatus(error);
    } catch {
      setStatus("无法开始创作，草稿仍保留，请重试。");
    }
  }
  const composer = (
    <StartComposer
      docked={dockComposer}
      draft={draft}
      onDraftChange={updateDraft}
      setStatus={setStatus}
      onSubmit={create}
      onOpenModel={onOpenModel}
      onOpenSkills={onOpenSkills}
      onOpenExtension={onOpenExtension}
      modelConfigured={modelConfigured}
      skills={skills}
      onApplySkill={onApplySkill}
    />
  );
  const feedback = (
    <>
      {status && (
        <p className="start-status" role="status">
          {status}
        </p>
      )}
      {saveState === "error" && (
        <p className="start-status" role="alert">
          草稿暂未保存，请重试。
          {onRetrySave && (
            <button type="button" onClick={onRetrySave}>
              重试保存
            </button>
          )}
        </p>
      )}
    </>
  );
  const content = (
    <section
      className="start-page"
      aria-label={dockComposer ? undefined : "开始创作"}
      data-pencil-node={compact ? "oWoKA" : "BdD4P"}
    >
      <div className="start-hero">
        <div className="start-brand" data-pencil-node="cOnNm">
          <BrandLogo variant="hero" />
          <h1>KK Design</h1>
          <p>
            <span className="start-brand-wide-copy">
              属于你的多模态 Agent 创作工作台
            </span>
            <span className="start-brand-compact-copy">
              属于你的多模态 Agent 团队
            </span>
          </p>
        </div>
        {!dockComposer && composer}
        <StartScenarioBar
          activePresetId={activePresetId}
          onSelectPreset={(preset) => {
            setActivePresetId(preset.id);
            updateDraft(applyScenarioToDraft(draft, preset));
            setStatus(`已载入「${preset.label}」提示词骨架，可直接开始创作。`);
          }}
        />
        <FirstRunModelAccess
          disabled={modelConfigured}
          onChoose={(id) => onOpenExtension("settings/model-" + id)}
        />
        {!dockComposer && feedback}
      </div>
      <StartRecentProjects
        projects={recentProjects}
        onOpenProject={onOpenProject}
        onOpenAllProjects={onOpenProjects}
      />
      <div className="start-discovery" data-pencil-node="m057pM">
        <div className="start-discovery-header" data-pencil-node="P48e8K">
          <StartDiscoveryTabs
            activeTab={activeTab}
            setActiveTab={setActiveTab}
          />
          {activeTab === "inspiration" && (
            <div
              ref={chipRowRef}
              className="start-chip-row"
              data-pencil-node="Avmtw"
              aria-label={chipScrollAriaLabel(
                chipScroll.left,
                chipScroll.right,
              )}
              data-can-scroll-left={chipScroll.left}
              data-can-scroll-right={chipScroll.right}
            >
              {INSPIRATION_CATEGORIES.map((chip) => (
                <button
                  type="button"
                  className={selectedCategory === chip ? "is-selected" : ""}
                  data-key={chip}
                  aria-pressed={selectedCategory === chip}
                  key={chip}
                  onFocus={(event) => {
                    const button = event.currentTarget;
                    const row = button.parentElement;
                    if (row && row.scrollWidth > row.clientWidth) {
                      button.scrollIntoView({
                        block: "nearest",
                        inline: "nearest",
                      });
                    }
                  }}
                  onClick={() => setSelectedCategory(chip)}
                >
                  <span className="start-category-visual">{chip}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {!compact && activeTab === "skill" ? (
          <StartFeaturedSkills
            skills={skills}
            onOpenSkills={onOpenSkills}
            onApplySkill={onApplySkill}
            onFeedback={setStatus}
          />
        ) : (
          <div
            id="start-panel-inspiration"
            className="start-discovery-panel"
            role="tabpanel"
            aria-labelledby="start-tab-inspiration"
            tabIndex={0}
          >
            <div
              className="start-inspiration-grid"
              data-pencil-node="H7vVEz"
              role="region"
              aria-label={compact ? "创作灵感" : `${selectedCategory}灵感`}
            >
              {filteredInspirations.length === 0 ? (
                <div className="start-inspiration-empty" role="status">
                  <strong>该方向暂时没有精选灵感</strong>
                  <p>可以先从提示词开始创作，或返回精选方向。</p>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("精选")}
                  >
                    返回精选
                  </button>
                </div>
              ) : (
                filteredInspirations.map((item) => (
                  <button
                    type="button"
                    className="start-inspiration-card"
                    data-pencil-node="XtSow"
                    key={item.id}
                    onClick={() => {
                      updateDraft({
                        ...draft,
                        prompt: `${item.title}\n${item.description}`,
                      });
                      setStatus(
                        modelConfigured
                          ? "模板内容已放入提示词，可以继续编辑后创建项目。"
                          : "",
                      );
                    }}
                  >
                    <img
                      src={`${item.image}.png`}
                      srcSet={`${item.image}@1.5x.png 1.5x, ${item.image}@2x.png 2x`}
                      alt=""
                      draggable={false}
                      loading="lazy"
                      decoding="async"
                    />
                    <div>
                      <small className="start-inspiration-kicker">精选</small>
                      <strong>{item.title}</strong>
                      <p className="start-inspiration-description">
                        {item.description}
                      </p>
                      <div className="start-inspiration-meta">
                        <p>{item.metadata}</p>
                        <span>同款创作 ›</span>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
  return dockComposer ? (
    <section
      className="start-compact-home"
      aria-label="开始创作"
      data-pencil-node="CkO8I"
    >
      {content}
      <div className="start-composer-dock" data-pencil-node="gwnoG">
        {composer}
        {feedback}
      </div>
    </section>
  ) : (
    content
  );
}
