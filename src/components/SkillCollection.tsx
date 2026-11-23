import type { SkillRecord, SkillRegistry } from "../features/skills/index.ts";
import SkillRecordCard from "./SkillRecordCard";

export default function SkillCollection({
  records,
  registry,
  onApply,
  onEdit,
  onExport,
  onStatus,
}: {
  records: SkillRecord[];
  registry: SkillRegistry;
  onApply?: (record: SkillRecord) => string | void;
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
      registry={registry}
      onApply={onApply}
      onEdit={onEdit}
      onExport={onExport}
      onStatus={onStatus}
    />
  );
  return (
    <>
      <h2 className="catalog-section-title">已安装 · {installed.length}</h2>
      <div className="skill-record-list">{installed.map(renderRecord)}</div>
      {available.length > 0 && (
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
