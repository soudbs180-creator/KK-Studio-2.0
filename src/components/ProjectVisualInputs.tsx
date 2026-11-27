import { useRef, useState } from "react";
import {
  type ConfirmedVisualReference,
  type ProductIdentityProfile,
} from "../../packages/creation-contracts/index.ts";
import type { CreationProject } from "../domain/creationTypes.ts";
import type { ProductImageAnalysis } from "../app/appProductImageAnalysis.ts";
import {
  latestProductProfiles,
  projectVisualReferences,
} from "../domain/projectVisualInputs.ts";
import ProductProfileForm from "./ProductProfileForm";
import ProductImageAnalysisForm from "./ProductImageAnalysisForm";
import VisualReferenceEditor, {
  VisualInputThumbnail,
} from "./VisualReferenceEditor";
import { Button, Input, ModalDialog } from "./ui";

export interface ProjectVisualInputActions {
  models: string[];
  analyzeProduct?(
    assetId: string,
    signal: AbortSignal,
  ): Promise<ProductImageAnalysis>;
  saveProduct(profile: ProductIdentityProfile): Promise<void>;
  saveReferences(
    refs: ConfirmedVisualReference[],
    previous: ConfirmedVisualReference[],
  ): Promise<void>;
  createDraft(
    goal: string,
    productId?: string,
    modelId?: string,
  ): Promise<string>;
}

export default function ProjectVisualInputs({
  project,
  actions,
  onClose,
  onDraft,
}: {
  project: CreationProject;
  actions: ProjectVisualInputActions;
  onClose(): void;
  onDraft(planId: string): void;
}) {
  const profiles = latestProductProfiles(project);
  const references = projectVisualReferences(project);
  const imagesById = new Map(
    project.items
      .filter((item) => item.kind === "image" && item.assetId)
      .map((item) => [item.assetId!, { id: item.assetId!, title: item.title }]),
  );
  const images = [...imagesById.values()];
  const [productId, setProductId] = useState(
    profiles.length === 1 ? profiles[0].productId : "",
  );
  const [editor, setEditor] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ProductImageAnalysis>();
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [goal, setGoal] = useState("");
  const [modelId, setModelId] = useState(
    actions.models.includes(project.model)
      ? project.model
      : (actions.models[0] ?? ""),
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const pending = useRef(false);
  const product = profiles.find((entry) => entry.productId === productId);

  async function run(action: () => Promise<void>, success?: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      if (success) setNotice(success);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "设计输入保存失败。");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function close() {
    if (!pending.current) onClose();
  }

  return (
    <ModalDialog
      isOpen
      title="设计输入"
      onClose={close}
      size="lg"
      closeOnBackdropClick={false}
    >
      <div className="visual-inputs-panel" data-pencil-node="ZGPKi">
        <section
          className="visual-inputs-group"
          aria-label="产品档案"
          data-pencil-node="CbzS3"
        >
          <h3>产品档案</h3>
          {analyzing && actions.analyzeProduct ? (
            <ProductImageAnalysisForm
              images={images}
              busy={busy}
              onCancel={() => {
                setAnalyzing(false);
                setError("");
              }}
              onAnalyze={(assetId, signal) =>
                run(async () => {
                  const draft = await actions.analyzeProduct!(assetId, signal);
                  signal.throwIfAborted();
                  setAnalysis(draft);
                  setEditor("");
                  setAnalyzing(false);
                })
              }
            />
          ) : editor !== null ? (
            <ProductProfileForm
              key={editor}
              profile={profiles.find((entry) => entry.productId === editor)}
              analysis={analysis}
              images={images}
              busy={busy}
              onCancel={() => {
                setAnalysis(undefined);
                setEditor(null);
              }}
              onSave={(profile) =>
                void run(async () => {
                  await actions.saveProduct(profile);
                  setProductId(profile.productId);
                  setAnalysis(undefined);
                  setEditor(null);
                }, "产品档案已保存。")
              }
            />
          ) : (
            <>
              {profiles.length > 0 && (
                <label>
                  本次使用的产品档案
                  <select
                    value={productId}
                    disabled={busy}
                    onChange={(event) => setProductId(event.target.value)}
                  >
                    <option value="">不使用产品档案</option>
                    {profiles.map((profile) => (
                      <option key={profile.productId} value={profile.productId}>
                        {profile.name} · 第 {profile.revision} 版
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {product && (
                <div className="visual-inputs-row">
                  <VisualInputThumbnail assetId={product.canonicalAssetId} />
                  <span>
                    {product.category} · {product.skus[0].colorName}
                  </span>
                </div>
              )}
              <div className="visual-inputs-actions">
                <Button
                  type="button"
                  variant="secondary"
                  heightTier="40px"
                  disabled={busy || !images.length}
                  onClick={() => setEditor("")}
                >
                  新建产品档案
                </Button>
                {actions.analyzeProduct && (
                  <Button
                    type="button"
                    variant="secondary"
                    heightTier="40px"
                    disabled={busy || !images.length}
                    onClick={() => {
                      setError("");
                      setAnalyzing(true);
                    }}
                  >
                    从标准图新建
                  </Button>
                )}
                {product && (
                  <Button
                    type="button"
                    variant="secondary"
                    heightTier="40px"
                    disabled={busy}
                    onClick={() => setEditor(product.productId)}
                  >
                    编辑档案
                  </Button>
                )}
              </div>
              {!images.length && !product && (
                <p className="stage-plan-guidance">
                  先在当前画布添加一张已归档图片。
                </p>
              )}
            </>
          )}
        </section>
        <VisualReferenceEditor
          images={images}
          references={references}
          busy={busy}
          referenceOpen={referenceOpen}
          setReferenceOpen={setReferenceOpen}
          actions={actions}
          run={run}
          setError={setError}
        />
        <form
          className="visual-inputs-group"
          data-pencil-node="wauiJ"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () =>
              onDraft(
                await actions.createDraft(
                  goal,
                  productId || undefined,
                  modelId || undefined,
                ),
              ),
            );
          }}
        >
          <label>
            试稿目标
            <Input
              inputHeight="40px"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              maxLength={300}
              disabled={busy}
              required
            />
          </label>
          <p className="stage-plan-guidance">
            试稿采用已确认的产品信息和参考要点。生成前还需审批。
          </p>
          {actions.models.length ? (
            <label>
              生成模型
              <select
                value={modelId}
                onChange={(event) => setModelId(event.target.value)}
                disabled={busy}
                required
              >
                {actions.models.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="stage-plan-guidance">
              可以先保存计划核对用途。配置图像模型后可新建可执行计划。
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            heightTier="40px"
            disabled={
              busy ||
              editor !== null ||
              referenceOpen ||
              (!product && !references.length)
            }
          >
            创建试稿计划
          </Button>
        </form>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </ModalDialog>
  );
}
