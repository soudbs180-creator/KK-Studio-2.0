import { useRef, useState } from "react";
import Modal from "./Modal";
import { useDismissible } from "./useDismissible";
import UiIcon from "./UiIcon";
import type { SkillRecord, SkillRegistry } from "../features/skills/index.ts";

export default function SkillRecordCard({
  record,
  cover,
  registry,
  onApply,
  onEdit,
  onExport,
  onStatus,
}: {
  record: SkillRecord;
  cover?: string;
  registry: SkillRegistry;
  onApply?: (record: SkillRecord) => string | Promise<string> | void;
  onEdit: (record: SkillRecord) => void;
  onExport: (record: SkillRecord) => void;
  onStatus: (message: string) => void;
}) {
  const [dialog, setDialog] = useState<"inspect" | "uninstall" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  function closeMenu() {
    setMenuOpen(false);
  }
  useDismissible(menuOpen, menu, closeMenu, trigger);
  return (
    <article className="catalog-card skill-record-row" data-pencil-node="RhDiZ">
      {cover && (
        <div className="skill-gallery-cover">
          <img
            src={`/design/pen/skill-cover-${cover}-1x.png`}
            srcSet={`/design/pen/skill-cover-${cover}-2x.png 2x`}
            alt=""
          />
        </div>
      )}
      <div className="skill-card-head">
        <div className="skill-card-title-group">
          <strong>{record.manifest.name}</strong>
        </div>
        <div className="skill-card-head-right">
          {record.manifest.category && (
            <span className="skill-card-category">
              {record.manifest.category}
            </span>
          )}
          <details className="skill-record-more" ref={menu} open={menuOpen}>
            <summary
              ref={trigger}
              onClick={(event) => {
                event.preventDefault();
                setMenuOpen((open) => !open);
              }}
              aria-label={record.manifest.name + " 更多操作"}
            >
              <UiIcon name="ellipsis" size={16} />
            </summary>
            <div
              className="skill-record-menu"
              data-pencil-node="S6DrNd"
              onClick={(event) => {
                if ((event.target as HTMLElement).closest("button")) {
                  closeMenu();
                  trigger.current?.focus({ preventScroll: true });
                }
              }}
            >
              <button
                type="button"
                className="ui-button"
                onClick={() => setDialog("inspect")}
              >
                查看内容与权限
              </button>
              <button
                type="button"
                className="ui-button"
                onClick={() => onEdit(record)}
              >
                编辑技能
              </button>
              <button
                type="button"
                className="ui-button"
                onClick={() => onExport(record)}
              >
                导出
              </button>
              {record.installed ? (
                <>
                  <button
                    type="button"
                    className="ui-button"
                    onClick={() =>
                      onStatus(
                        registry.setEnabled(record.manifest.id, !record.enabled)
                          ? record.enabled
                            ? "Skill 已停用。"
                            : "Skill 已启用。"
                          : "保存失败，状态未改变。",
                      )
                    }
                  >
                    {record.enabled ? "停用" : "启用"}
                  </button>
                  <button
                    type="button"
                    className="kk-button kk-button--danger"
                    onClick={() => setDialog("uninstall")}
                  >
                    卸载…
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="ui-button"
                  onClick={() =>
                    onStatus(
                      registry.install(record.manifest.id)
                        ? "Skill 已安装。"
                        : "安装失败，原记录未改变。",
                    )
                  }
                >
                  安装
                </button>
              )}
            </div>
          </details>
        </div>
      </div>
      <div className="catalog-card-body">
        <p>{record.manifest.description}</p>
      </div>
      <div className="skill-card-foot">
        <div className="skill-card-meta">
          <small className="skill-record-status">
            {!record.installed
              ? "未安装"
              : record.enabled
                ? "已启用"
                : "已停用"}
          </small>
        </div>
        <div className="catalog-page-actions">
          <button
            type="button"
            className="ui-button skill-card-apply"
            data-kk-action="skills.apply"
            onClick={async () => {
              const message = await onApply?.(record);
              if (message) onStatus(message);
            }}
            disabled={!record.installed || !record.enabled || !onApply}
            aria-label="应用到草稿"
            title={!onApply ? "当前没有可应用的草稿。" : undefined}
          >
            应用
          </button>
        </div>
      </div>
      {dialog && (
        <Modal
          className="catalog-tutorial skill-editor"
          title={dialog === "inspect" ? "查看内容与权限" : "卸载技能"}
          onClose={() => setDialog(null)}
        >
          <div className="settings-detail-stack">
            <h2>{record.manifest.name}</h2>
            {dialog === "inspect" ? (
              <>
                <h3>指令文本</h3>
                <p className="skill-instructions">{record.instructions}</p>
                <h3>声明的权限</h3>
                <p>{record.manifest.permissions.join("、") || "未声明权限"}</p>
                <p>
                  {record.manifest.version} · {record.manifest.author}
                </p>
                <button
                  type="button"
                  className="ui-button"
                  onClick={() => setDialog(null)}
                >
                  关闭
                </button>
              </>
            ) : (
              <>
                <p>卸载后可在“未安装”中重新安装，本地指令会保留。</p>
                <div className="settings-action-group">
                  <button
                    type="button"
                    className="ui-button"
                    onClick={() => setDialog(null)}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="kk-button kk-button--danger"
                    onClick={() => {
                      const removed = registry.uninstall(record.manifest.id);
                      setDialog(null);
                      onStatus(
                        removed ? "技能已卸载。" : "卸载失败，原记录未改变。",
                      );
                    }}
                  >
                    卸载
                  </button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </article>
  );
}
