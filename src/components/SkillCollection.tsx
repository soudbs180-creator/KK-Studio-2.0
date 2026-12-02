import type { SkillRecord, SkillRegistry } from "../features/skills/index.ts";
import SkillRecordCard from "./SkillRecordCard";

const TOPICS = [
  {
    category: "分镜",
    title: "灵感到分镜",
    copy: "把故事想法整理成连续镜头",
    cover: "city",
  },
  {
    category: "产品",
    title: "让产品成为主角",
    copy: "从产品素材开始探索商业视觉",
    cover: "product",
  },
] as const;

export default function SkillCollection({
  records,
  gallery = false,
  onTopic,
  registry,
  onApply,
  onEdit,
  onExport,
  onStatus,
}: {
  records: SkillRecord[];
  gallery?: boolean;
  onTopic?: (category: string) => void;
  registry: SkillRegistry;
  onApply?: (record: SkillRecord) => string | Promise<string> | void;
  onEdit: (record: SkillRecord) => void;
  onExport: (record: SkillRecord) => void;
  onStatus: (message: string) => void;
}) {
  const installed = records.filter((record) => record.installed);
  const available = records.filter((record) => !record.installed);
  const renderRecord = (record: SkillRecord) => (
    <SkillRecordCard
      key={record.manifest.id}
      record={record}
      cover={
        gallery
          ? TOPICS.find((topic) => topic.category === record.manifest.category)
              ?.cover
          : undefined
      }
      registry={registry}
      onApply={onApply}
      onEdit={onEdit}
      onExport={onExport}
      onStatus={onStatus}
    />
  );
  return (
    <>
      {gallery && onTopic && (
        <section className="extensions-skill-topics" aria-label="热门专题">
          <h2 className="catalog-section-title">热门专题</h2>
          <div>
            {TOPICS.map((topic) => (
              <button
                key={topic.category}
                type="button"
                className="catalog-card"
                data-kk-action="extensions.browse-skill-topic"
                onClick={() => onTopic(topic.category)}
              >
                <span>
                  <strong>{topic.title}</strong>
                  <small>{topic.copy}</small>
                </span>
                <img
                  src={`/design/pen/skill-cover-${topic.cover}-1x.png`}
                  alt=""
                />
              </button>
            ))}
          </div>
        </section>
      )}
      <h2 className="catalog-section-title">
        {gallery ? "精选技能" : `已安装 · ${installed.length}`}
      </h2>
      <div className="skill-record-list">
        {(gallery ? records : installed).map(renderRecord)}
      </div>
      {!gallery && available.length > 0 && (
        <details className="skill-available">
          <summary>未安装 · {available.length}</summary>
          <div className="skill-record-list">{available.map(renderRecord)}</div>
        </details>
      )}
      {!records.length && (
        <p className="catalog-empty" role="status">
          没有匹配的技能
        </p>
      )}
    </>
  );
}
