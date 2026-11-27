import { useEffect, useRef, useState } from "react";
import type { CreationProject } from "../../domain/creationTypes.ts";
import type {
  VisualDnaProfile,
  VisualDnaRule,
} from "../../../packages/creation-contracts/index.ts";
import { resolveEffectiveVisualDnaRules } from "../../domain/visualContextAssembler.ts";
import { latestProductProfiles } from "../../domain/projectVisualInputs.ts";
import { createVisualDnaStore } from "../../features/memory/index.ts";
import { confirmAction } from "../../runtime/confirmAction.ts";
import { Button, ModalDialog, Select } from "../ui";
import VisualRulePromotion from "./VisualRulePromotion";

const store = createVisualDnaStore();
const scopeLabels = {
  system_safety: "系统规则",
  user_global: "我的全局",
  brand: "品牌",
  project: "项目",
  product: "产品",
  task_ephemeral: "本次任务",
};

function RuleDetails({
  rules,
  busy,
  onToggle,
}: {
  rules: readonly VisualDnaRule[];
  busy?: boolean;
  onToggle?(rule: VisualDnaRule): void;
}) {
  return rules.map((rule) => (
    <details key={rule.id} className="settings-usage-guide">
      <summary>
        {rule.title} · {scopeLabels[rule.scope]}
        {!rule.enabled ? " · 已停用" : ""}
      </summary>
      <div className="visual-inputs-group">
        <p>{rule.statement}</p>
        <p>
          规则第 {rule.version} 版
          {rule.scope === "system_safety" ? " · 只读" : ""}
        </p>
        {rule.caseAssetIds.length > 0 && (
          <p>验收样本 {rule.caseAssetIds.length} 份</p>
        )}
        {rule.revocable && onToggle && (
          <Button
            type="button"
            variant="secondary"
            heightTier="40px"
            disabled={busy}
            onClick={() => onToggle(rule)}
          >
            {rule.enabled ? "停用规则" : "启用规则"}
          </Button>
        )}
      </div>
    </details>
  ));
}

export default function VisualDnaSettings({
  project,
  onClose,
}: {
  project?: CreationProject;
  onClose(): void;
}) {
  const [profile, setProfile] = useState<VisualDnaProfile | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [scope, setScope] = useState(project ? "project" : "global");
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    void store.read().then(
      (value) => {
        if (active) setProfile(value);
      },
      (cause: unknown) => {
        if (active) setError(String(cause));
      },
    );
    return () => {
      active = false;
    };
  }, []);
  const products = project ? latestProductProfiles(project) : [];
  const product = products.find(({ productId }) => productId === scope);
  const query = {
    projectId: scope === "global" ? undefined : project?.id,
    productId: product?.productId,
    brandId: product?.brandId,
  };
  const current = profile && resolveEffectiveVisualDnaRules(profile, query);
  const inactive = profile?.rules.filter(
    (rule) =>
      !rule.enabled &&
      !rule.deletedAt &&
      (rule.scope === "user_global" ||
        (rule.scope === "project" && query.projectId === rule.scopeTargetId) ||
        (rule.scope === "product" && query.productId === rule.scopeTargetId) ||
        (rule.scope === "brand" && query.brandId === rule.scopeTargetId)),
  );

  async function change(
    update: () => Promise<VisualDnaProfile | null>,
    message?: string,
  ) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await update();
      setProfile(next);
      if (message) setNotice(message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function toggle(rule: VisualDnaRule) {
    if (!profile || !rule.revocable || rule.scope === "system_safety") return;
    void change(
      () =>
        store.updateRules(profile.revision, (rules) =>
          rules.map((entry) =>
            entry.id === rule.id
              ? {
                  ...entry,
                  enabled: !entry.enabled,
                  version: entry.version + 1,
                  updatedAt: new Date().toISOString(),
                }
              : entry,
          ),
        ),
      "规则状态已保存。",
    );
  }

  return (
    <ModalDialog
      isOpen
      title="视觉基因"
      size="lg"
      closeOnBackdropClick={false}
      onClose={() => {
        if (!pending.current) onClose();
      }}
    >
      <div className="visual-inputs-panel" data-pencil-node="yTP0W">
        {profile === null && (
          <section className="visual-inputs-group">
            <p>启用后，新视觉方案会采用当前适用的规则。档案保存在此设备。</p>
            <Button
              type="button"
              variant="primary"
              heightTier="40px"
              disabled={busy}
              onClick={() => void change(store.initialize, "视觉基因已启用。")}
            >
              启用视觉基因
            </Button>
          </section>
        )}
        {profile === undefined && !error && (
          <p role="status">正在读取视觉基因…</p>
        )}
        {profile && current && (
          <>
            <section className="visual-inputs-group" data-pencil-node="N4Nnd">
              <h3>当前生效规则</h3>
              <p>档案第 {profile.revision} 版</p>
              <Select
                aria-label="查看规则适用范围"
                selectHeight="40px"
                value={scope}
                onChange={setScope}
                disabled={busy}
                options={[
                  { value: "global", label: "我的全局" },
                  ...(project
                    ? [
                        { value: "project", label: project.name },
                        ...products.map(({ productId, name }) => ({
                          value: productId,
                          label: name,
                        })),
                      ]
                    : []),
                ]}
              />
              <RuleDetails rules={current} busy={busy} onToggle={toggle} />
              {!!inactive?.length && (
                <details className="settings-usage-guide">
                  <summary>已停用规则</summary>
                  <RuleDetails rules={inactive} busy={busy} onToggle={toggle} />
                </details>
              )}
            </section>
            {project && (
              <VisualRulePromotion
                key={`${project.id}:${profile.revision}:${scope}`}
                profile={profile}
                project={project}
                product={product}
                busy={busy}
                onApprove={({ candidate, approval }) =>
                  change(
                    () => store.promote(profile.revision, candidate, approval),
                    "规则已批准并生效。",
                  )
                }
              />
            )}
            {!project && <p>打开项目后，可选择已验收作品提交规则晋升。</p>}
            <details className="settings-usage-guide" data-pencil-node="CTc8y">
              <summary>版本历史</summary>
              {!profile.history.length && <p>暂无可回退的版本。</p>}
              {[...profile.history].reverse().map((row) => (
                <details key={row.revision} className="settings-usage-guide">
                  <summary>
                    第 {row.revision} 版 · {row.reason}
                  </summary>
                  <RuleDetails rules={row.rules} />
                  <Button
                    type="button"
                    variant="secondary"
                    heightTier="40px"
                    disabled={busy}
                    onClick={() =>
                      void (async () => {
                        if (
                          !(await confirmAction(
                            `恢复第 ${row.revision} 版的全部规则？当前版会保存到历史。`,
                          ))
                        )
                          return;
                        await change(
                          () => store.rollback(profile.revision, row.revision),
                          `已恢复第 ${row.revision} 版规则。`,
                        );
                      })()
                    }
                  >
                    回退到第 {row.revision} 版
                  </Button>
                </details>
              ))}
            </details>
          </>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && (
          <div role="alert" className="visual-inputs-group">
            <p>{error}</p>
            <Button
              type="button"
              variant="secondary"
              heightTier="40px"
              disabled={busy}
              onClick={() => void change(store.read)}
            >
              重新读取
            </Button>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
