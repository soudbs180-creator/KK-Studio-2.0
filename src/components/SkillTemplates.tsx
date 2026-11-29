import UiIcon from "./UiIcon";

const SKILL_EXAMPLES = [
  ["city", "3D 动画短片", "根据故事创意完成角色、场景、镜头规划与视频整合。"],
  [
    "camera",
    "品牌宣传短片生成器",
    "基于品牌素材与推广目标，完成脚本、分镜和音画合成。",
  ],
  [
    "product",
    "极简产品广告生成器",
    "从产品图片和广告需求出发，输出可编辑的卖点表达。",
  ],
  ["city", "H3 提示词专家", "把参考素材整理成可控的多模态视频生成指令。"],
] as const;

export default function SkillTemplates({
  onBack,
  onChoose,
}: {
  onBack: () => void;
  onChoose: (example: readonly [string, string]) => void;
}) {
  return (
    <div className="skill-template-library">
      <header className="catalog-page-header skill-template-header">
        <div>
          <h1>本地技能模板</h1>
          <p>本地演示 Prototype；没有联网目录、官方安装或下载统计。</p>
        </div>
        <div className="catalog-page-actions">
          <button className="ui-button" type="button" onClick={onBack}>
            返回技能库 <UiIcon name="arrow-left" size={14} />
          </button>
        </div>
      </header>
      <div className="catalog-page-rule" data-pencil-node="CodAH" />
      <div className="catalog-card-grid skill-template-grid">
        {SKILL_EXAMPLES.map(([cover, name, description]) => (
          <button
            type="button"
            className="catalog-card"
            key={name}
            aria-label={"应用模板 " + name}
            onClick={() => onChoose([name, description])}
          >
            <span className="catalog-card-image">
              <img
                src={`/design/pen/skill-cover-${cover}-1x.png`}
                srcSet={`/design/pen/skill-cover-${cover}-2x.png 2x`}
                alt=""
                draggable={false}
              />
            </span>
            <span className="catalog-card-body">
              <strong>{name}</strong>
              <span>{description}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
