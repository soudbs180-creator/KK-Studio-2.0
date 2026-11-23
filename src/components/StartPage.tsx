import { useRef, useState, type KeyboardEvent } from "react";
import { SlidingPillIndicator } from "./ui/SlidingPillIndicator";
import BrandLogo from "./BrandLogo";
import FirstRunModelAccess from "./settings/FirstRunModelAccess.tsx";
import StartComposer from "./StartComposer";
import { useHorizontalScrollHint } from "./useHorizontalScrollHint";
import {
  emptyDraft,
  type CreateProjectInput,
  type CreationDraft,
} from "../features/creation/index.ts";
import type { SkillRecord } from "../features/skills/index.ts";
import { INSPIRATIONS } from "./startInspirations.ts";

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
}) {
  const [localDraft, setLocalDraft] = useState(emptyDraft);
  const draft = externalDraft ?? localDraft;
  const [activeTab, setActiveTab] = useState<"inspiration" | "skill">(
    "inspiration",
  );
  const [status, setStatus] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("H3 精选");
  const titleTabs = useRef<HTMLDivElement>(null);
  const { ref: chipRowRef, ...chipScroll } = useHorizontalScrollHint(activeTab);
  const filteredInspirations = INSPIRATIONS.filter(
    (item) =>
      selectedCategory === "H3 精选" ||
      item.tag === selectedCategory ||
      (selectedCategory === "MV" && item.id === "mv-board"),
  );
  function handleDiscoveryTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
  ): void {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? 1
          : event.currentTarget.dataset.tab === "inspiration"
            ? event.key === "ArrowRight"
              ? 1
              : 0
            : event.key === "ArrowLeft"
              ? 0
              : 1;
    const nextTab = next === 0 ? "inspiration" : "skill";
    setActiveTab(nextTab);
    document.getElementById(`start-tab-${nextTab}`)?.focus();
  }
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
  return (
    <section className="start-page" aria-label="开始创作">
      <div className="start-hero">
        <div className="start-brand">
          <BrandLogo variant="hero" />
          <h1>KK Design</h1>
          <p>属于你的多模态 Agent 团队</p>
        </div>
        <StartComposer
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
        <FirstRunModelAccess
          disabled={modelConfigured}
          onChoose={(id) => onOpenExtension("settings/model-" + id)}
        />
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
      </div>
      <div className="start-discovery">
        <div
          ref={titleTabs}
          className="start-tabs"
          role="tablist"
          aria-label="开始创作内容"
        >
          <button
            type="button"
            role="tab"
            id="start-tab-inspiration"
            data-tab="inspiration"
            aria-controls="start-panel-inspiration"
            aria-selected={activeTab === "inspiration"}
            tabIndex={activeTab === "inspiration" ? 0 : -1}
            onKeyDown={handleDiscoveryTabKeyDown}
            onClick={() => setActiveTab("inspiration")}
          >
            创作灵感
          </button>
          <button
            type="button"
            role="tab"
            id="start-tab-skill"
            data-tab="skill"
            aria-controls="start-panel-skill"
            aria-selected={activeTab === "skill"}
            tabIndex={activeTab === "skill" ? 0 : -1}
            onKeyDown={handleDiscoveryTabKeyDown}
            onClick={() => setActiveTab("skill")}
          >
            技能
          </button>
          <SlidingPillIndicator
            containerRef={titleTabs}
            activeKey={activeTab}
            variant="line"
          />
        </div>
        {activeTab === "skill" ? (
          <div
            id="start-panel-skill"
            className="start-discovery-panel start-skill-callout"
            role="tabpanel"
            aria-labelledby="start-tab-skill"
            tabIndex={0}
          >
            <div>
              <strong>从精选技能开始</strong>
              <p>把成熟的分镜、广告和提示词流程加入你的项目。</p>
            </div>
            <button type="button" className="ui-button" onClick={onOpenSkills}>
              浏览技能
            </button>
          </div>
        ) : (
          <div
            id="start-panel-inspiration"
            className="start-discovery-panel"
            role="tabpanel"
            aria-labelledby="start-tab-inspiration"
            tabIndex={0}
          >
            <div
              ref={chipRowRef}
              className="start-chip-row"
              aria-label={
                chipScroll.left && chipScroll.right
                  ? "灵感分类，可左右横向滚动查看更多"
                  : chipScroll.left
                    ? "灵感分类，可向左横向滚动查看更多"
                    : chipScroll.right
                      ? "灵感分类，可横向滚动查看更多"
                      : "灵感分类"
              }
              data-can-scroll-left={chipScroll.left}
              data-can-scroll-right={chipScroll.right}
            >
              {[
                "H3 精选",
                "特效包装",
                "品牌广告",
                "影视片头",
                "MV",
                "二次元 PV",
              ].map((chip) => (
                <button
                  type="button"
                  className={selectedCategory === chip ? "is-selected" : ""}
                  data-key={chip}
                  aria-pressed={selectedCategory === chip}
                  key={chip}
                  onClick={() => setSelectedCategory(chip)}
                >
                  {chip}
                </button>
              ))}
              <SlidingPillIndicator
                containerRef={chipRowRef}
                activeKey={selectedCategory}
                variant="line"
              />
            </div>
            <div
              className="start-inspiration-grid"
              role="region"
              aria-label={`${selectedCategory}灵感`}
            >
              {filteredInspirations.length === 0 ? (
                <div className="start-inspiration-empty" role="status">
                  <strong>该方向暂时没有精选灵感</strong>
                  <p>可以先从提示词开始创作，或返回精选方向。</p>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("H3 精选")}
                  >
                    返回 H3 精选
                  </button>
                </div>
              ) : (
                filteredInspirations.map((item) => (
                  <button
                    type="button"
                    className="start-inspiration-card"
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
                      <strong>{item.title}</strong>
                      <div className="start-inspiration-meta">
                        <p>{item.description}</p>
                        <span>{item.tag}</span>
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
}
