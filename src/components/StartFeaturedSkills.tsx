import UiIcon from "./UiIcon";
import type { SkillRecord } from "../features/skills/index.ts";

export function StartFeaturedSkills({
  skills,
  onOpenSkills,
  onApplySkill,
  onFeedback,
}: {
  skills: readonly SkillRecord[];
  onOpenSkills: () => void;
  onApplySkill?: (record: SkillRecord) => string;
  onFeedback: (message: string) => void;
}) {
  const featured = skills
    .filter((record) => record.installed && record.enabled)
    .slice(0, 4);

  return (
    <div
      id="start-panel-skill"
      className="start-discovery-panel start-featured-skills"
      role="tabpanel"
      aria-labelledby="start-tab-skill"
      tabIndex={0}
    >
      <div className="start-skill-callout">
        <div>
          <strong>从精选技能开始</strong>
          <p>把成熟的分镜、广告和提示词流程加入你的项目。</p>
        </div>
        <button type="button" className="ui-button" onClick={onOpenSkills}>
          浏览技能
        </button>
      </div>
      {featured.length > 0 && (
        <div className="start-featured-skill-grid" aria-label="精选技能推荐">
          {featured.map((record) => (
            <button
              type="button"
              key={record.manifest.id}
              className="start-featured-skill-card"
              data-pencil-node="BWhZT"
              disabled={!onApplySkill}
              onClick={() => {
                const message = onApplySkill?.(record);
                if (message) onFeedback(message);
              }}
            >
              <span className="start-featured-skill-icon" aria-hidden="true">
                <UiIcon name="sparkles" size={20} />
              </span>
              <div className="start-featured-skill-body">
                <strong>{record.manifest.name}</strong>
                <p>{record.manifest.description}</p>
                <div className="start-inspiration-meta">
                  <small>
                    v{record.manifest.version} · {record.manifest.author}
                  </small>
                  <span>加入草稿 ›</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
