import UiIcon from "./UiIcon";
import BrandLogo from "./BrandLogo";
import { sidebarProjectItem } from "../features/projects/index.ts";
import type {
  CreationDraft,
  CreationProject,
} from "../features/creation/index.ts";

export interface ScenarioPreset {
  id: string;
  glyph: string;
  label: string;
  aspectRatio?: string;
  prompt: string;
}

export function StartBrand() {
  return (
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
  );
}

export const SCENARIO_PRESETS: readonly ScenarioPreset[] = [
  {
    id: "storyboard",
    glyph: "🎬",
    label: "漫剧分镜流 · 16:9",
    aspectRatio: "16:9",
    prompt:
      "雨夜霓虹街巷连续追逐分镜（4 镜）：保持主角深色风衣与冷蓝/暖琥珀光比一致，依次输出远景俯拍、中景跟拍、积水倒影特写与回头定格。",
  },
  {
    id: "studio-product",
    glyph: "📸",
    label: "商业棚拍精修 · 3:4",
    aspectRatio: "3:4",
    prompt:
      "奢华暗调香水商业主视觉：黑曜石玻璃瓶身微距特写，柔和侧逆轮廓光勾勒高光边缘，细腻水雾质感，电商海报构图。",
  },
  {
    id: "comfy-pipeline",
    glyph: "⚙",
    label: "ComfyUI 节点管道",
    aspectRatio: "16:9",
    prompt:
      "工业复古旁轴相机棚拍多阶段精修流：先生成高对比金属皮革母图，再衔接高清超分与前景 Alpha 图层拆分。",
  },
  {
    id: "camera-motion",
    glyph: "🎥",
    label: "多镜运镜视频 · 5s",
    aspectRatio: "16:9",
    prompt:
      "电影级 5s 推轨运镜（Dolly In）：从城市蓝调天际线缓慢推进至天台人物剪影，霓虹光斑呼吸闪烁，24fps 胶片律动。",
  },
  {
    id: "character-lock",
    glyph: "✨",
    label: "角色一致性套图",
    aspectRatio: "1:1",
    prompt:
      "二次元机能风女主角设定套图：同一张面孔与银白短发特征，分别展示正面全身、侧面半身与战斗表情特写。",
  },
];

export function StartScenarioBar({
  activePresetId,
  onSelectPreset,
}: {
  activePresetId: string;
  onSelectPreset: (preset: ScenarioPreset) => void;
}) {
  return (
    <div
      className="start-scenario-row"
      role="group"
      aria-label="高频创作场景预设"
      data-pencil-node="n0yZ6"
    >
      {SCENARIO_PRESETS.map((preset) => {
        const selected = activePresetId === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            className={`start-scenario-pill ${selected ? "is-selected" : ""}`}
            aria-pressed={selected}
            onClick={() => onSelectPreset(preset)}
          >
            <span className="start-scenario-glyph" aria-hidden="true">
              {preset.glyph}
            </span>
            <span>{preset.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function recentProjectTime(updated: Date, absoluteLabel: string): string {
  const now = new Date();
  const elapsedMinutes = Math.floor(
    (now.getTime() - updated.getTime()) / 60_000,
  );
  if (elapsedMinutes >= 0 && elapsedMinutes < 60) {
    return elapsedMinutes === 0 ? "刚刚" : `${elapsedMinutes} 分钟前`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (updated.toDateString() === yesterday.toDateString()) {
    const time = updated.toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `昨天 ${time}`;
  }
  return `更新于 ${absoluteLabel}`;
}

export function StartRecentProjects({
  projects,
  onOpenProject,
  onOpenAllProjects,
}: {
  projects: readonly CreationProject[];
  onOpenProject?: (id: string) => void;
  onOpenAllProjects?: () => void;
}) {
  if (!onOpenProject) return null;
  const activeProjects = projects
    .filter((project) => project.trashedAt === undefined)
    .slice()
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  const recent = activeProjects.slice(0, 3);
  if (recent.length === 0) return null;

  return (
    <section
      className="start-recent-section"
      aria-label="继续最近创作"
      data-pencil-node="j1LNi6"
    >
      <div className="start-recent-header">
        <div className="start-recent-heading">
          <strong>继续最近创作</strong>
          <span>一键回到上次画布坐标与 Agent 上下文</span>
        </div>
        {onOpenAllProjects && (
          <button
            type="button"
            className="start-recent-all"
            onClick={onOpenAllProjects}
          >
            全部项目 ({activeProjects.length}) →
          </button>
        )}
      </div>
      <div className="start-recent-grid" data-pencil-node="l100Br">
        {recent.map((project) => {
          const visual = sidebarProjectItem(project).visual;
          const updated = new Date(project.updatedAt);
          const updatedLabel = Number.isNaN(updated.getTime())
            ? undefined
            : updated.toLocaleString("zh-CN", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
              });
          const runningCount = project.tasks.filter(
            (task) => task.status === "running" || task.status === "queued",
          ).length;
          return (
            <button
              key={project.id}
              type="button"
              className="start-recent-card"
              data-project-id={project.id}
              onClick={() => onOpenProject(project.id)}
            >
              <span
                className={`start-recent-thumb start-recent-thumb-${visual?.kind ?? "color"}`}
                style={
                  visual && visual.kind !== "image"
                    ? { background: visual.color }
                    : undefined
                }
                aria-hidden="true"
              >
                {visual?.kind === "image" ? (
                  <img src={visual.src} alt="" />
                ) : visual?.kind === "chat" ? (
                  <UiIcon name="message-square" size={20} />
                ) : null}
              </span>
              <div className="start-recent-info">
                <strong>{project.name || "未命名项目"}</strong>
                <small>
                  {runningCount > 0 && (
                    <em className="start-recent-live">
                      <span className="start-recent-dot" aria-hidden="true" />
                      生成中 · {runningCount}
                    </em>
                  )}
                  {runningCount > 0 && <span aria-hidden="true">·</span>}
                  <span className="start-recent-summary">
                    {project.items.length} 节点
                    {updatedLabel && (
                      <>
                        {" · "}
                        <time
                          dateTime={updated.toISOString()}
                          title={`更新于 ${updatedLabel}`}
                        >
                          {recentProjectTime(updated, updatedLabel)}
                        </time>
                      </>
                    )}
                  </span>
                </small>
              </div>
              <span className="start-recent-cta" aria-hidden="true">
                继续 →
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function chipScrollAriaLabel(left: boolean, right: boolean): string {
  if (left && right) return "灵感分类，可左右横向滚动查看更多";
  if (left) return "灵感分类，可向左横向滚动查看更多";
  if (right) return "灵感分类，可横向滚动查看更多";
  return "灵感分类";
}

export function applyScenarioToDraft(
  draft: CreationDraft,
  preset: ScenarioPreset,
): CreationDraft {
  return {
    ...draft,
    prompt: preset.prompt,
    ...(preset.aspectRatio ? { aspectRatio: preset.aspectRatio } : {}),
    updatedAt: Date.now(),
  };
}
