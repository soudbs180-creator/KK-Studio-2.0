import { useState, type FormEvent } from "react";
import {
  productIdentitySchema,
  type ProductComponentSpec,
  type ProductIdentityProfile,
} from "../../packages/creation-contracts/index.ts";
import { Button, Input } from "./ui";
import type { ProductImageAnalysis } from "../app/appProductImageAnalysis.ts";
import ProductStandardImageField from "./ProductStandardImageField";
export type VisualInputImage = { id: string; title: string };

const newComponent = (): ProductComponentSpec => ({
  id: crypto.randomUUID(),
  name: "",
  exactCount: 1,
  relativePosition: "",
  requiredInAngles: [],
  critical: true,
});
export default function ProductProfileForm({
  images,
  profile,
  analysis,
  busy,
  onCancel,
  onSave,
}: {
  images: VisualInputImage[];
  profile?: ProductIdentityProfile;
  analysis?: ProductImageAnalysis;
  busy: boolean;
  onCancel(): void;
  onSave(profile: ProductIdentityProfile): void;
}) {
  const [error, setError] = useState("");
  const [components, setComponents] = useState<ProductComponentSpec[]>(
    () =>
      profile?.components ??
      (analysis?.components.length
        ? analysis.components.map((part) => ({
            ...newComponent(),
            ...part,
          }))
        : [newComponent()]),
  );
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const field = (key: string) => String(fields.get(key) ?? "").trim();
    const mainSku = profile?.skus[0];
    const material = field("material");
    const canonicalAssetId = field("canonical");
    const result = productIdentitySchema.safeParse({
      ...profile,
      schemaVersion: 1,
      productId: profile?.productId ?? `product-${crypto.randomUUID()}`,
      revision: (profile?.revision ?? 0) + 1,
      name: field("name"),
      category: field("category"),
      canonicalAssetId,
      views: { ...profile?.views, canonical: canonicalAssetId },
      components: components.map((component) => ({
        ...component,
        name: field(`name-${component.id}`),
        exactCount: Number(field(`count-${component.id}`)),
        relativePosition: field(`position-${component.id}`),
      })),
      geometryInvariants: {
        ...profile?.geometryInvariants,
        aspectRatioRange: [
          Number(field("minRatio")),
          Number(field("maxRatio")),
        ],
        silhouetteSummary: field("outline"),
      },
      materialsAndColors: [
        material,
        ...(profile?.materialsAndColors.slice(1) ?? []),
      ],
      skus: [
        {
          ...mainSku,
          skuId: mainSku?.skuId ?? "standard",
          name: mainSku?.name ?? "标准款",
          colorName: field("color"),
          materialSummary: material,
        },
        ...(profile?.skus.slice(1) ?? []),
      ],
      updatedAt: new Date().toISOString(),
    });
    if (!result.success) {
      setError(
        "请核对必填字段、宽高比区间和组件数量。档案字段仅接受产品信息。",
      );
      return;
    }
    onSave(result.data);
  };

  return (
    <form
      className="visual-inputs-group"
      onSubmit={save}
      data-pencil-node="l1ETI"
    >
      <h3>
        {profile ? `编辑产品档案 · 第 ${profile.revision} 版` : "新建产品档案"}
      </h3>
      <fieldset disabled={busy} className="visual-inputs-group">
        <div className="visual-inputs-fields">
          <label>
            产品名称
            <Input
              inputHeight="40px"
              name="name"
              defaultValue={profile?.name ?? analysis?.name ?? undefined}
              maxLength={160}
              required
            />
          </label>
          <label>
            产品类别
            <Input
              inputHeight="40px"
              name="category"
              defaultValue={
                profile?.category ?? analysis?.category ?? undefined
              }
              maxLength={80}
              required
            />
          </label>
        </div>
        <ProductStandardImageField
          images={images}
          assetId={profile?.canonicalAssetId ?? analysis?.assetId}
          unverified={analysis?.unverified}
        />
        <label>
          外形特征
          <Input
            inputHeight="40px"
            name="outline"
            defaultValue={
              profile?.geometryInvariants.silhouetteSummary ??
              analysis?.outline ??
              undefined
            }
            maxLength={400}
            required
          />
        </label>
        <div className="visual-inputs-fields">
          <label>
            最小宽高比
            <Input
              inputHeight="40px"
              name="minRatio"
              type="number"
              min="0.01"
              max="20"
              step="any"
              defaultValue={
                profile?.geometryInvariants.aspectRatioRange[0] ??
                analysis?.aspectRatioRange?.[0]
              }
              required
            />
          </label>
          <label>
            最大宽高比
            <Input
              inputHeight="40px"
              name="maxRatio"
              type="number"
              min="0.01"
              max="20"
              step="any"
              defaultValue={
                profile?.geometryInvariants.aspectRatioRange[1] ??
                analysis?.aspectRatioRange?.[1]
              }
              required
            />
          </label>
          <label>
            主体材质
            <Input
              inputHeight="40px"
              name="material"
              maxLength={200}
              defaultValue={
                profile?.materialsAndColors[0] ??
                analysis?.material ??
                undefined
              }
              required
            />
          </label>
          <label>
            标准配色
            <Input
              inputHeight="40px"
              name="color"
              maxLength={80}
              defaultValue={
                profile?.skus[0]?.colorName ?? analysis?.color ?? undefined
              }
              required
            />
          </label>
        </div>
        <h4>关键组件</h4>
        {components.map((component, index) => (
          <div key={component.id} className="visual-inputs-fields">
            <label>
              {`组件 ${index + 1} 名称`}
              <Input
                inputHeight="40px"
                name={`name-${component.id}`}
                defaultValue={component.name}
                maxLength={120}
                required
              />
            </label>
            <label>
              {`组件 ${index + 1} 数量`}
              <Input
                inputHeight="40px"
                name={`count-${component.id}`}
                type="number"
                min="1"
                max="256"
                defaultValue={component.exactCount}
                required
              />
            </label>
            <label>
              {`组件 ${index + 1} 位置`}
              <Input
                inputHeight="40px"
                name={`position-${component.id}`}
                defaultValue={component.relativePosition}
                maxLength={200}
                required
              />
            </label>
            {index > 0 &&
              !components.some(
                ({ parentComponentId }) => parentComponentId === component.id,
              ) && (
                <Button
                  type="button"
                  heightTier="40px"
                  variant="secondary"
                  onClick={() =>
                    setComponents(
                      components.filter(({ id }) => id !== component.id),
                    )
                  }
                >{`移除组件 ${index + 1}`}</Button>
              )}
          </div>
        ))}
        {components.length < 16 && (
          <Button
            type="button"
            heightTier="40px"
            variant="secondary"
            onClick={() => setComponents([...components, newComponent()])}
          >
            添加组件
          </Button>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="visual-inputs-actions">
        <Button
          type="button"
          heightTier="40px"
          variant="secondary"
          disabled={busy}
          onClick={onCancel}
        >
          取消编辑
        </Button>
        <Button
          type="submit"
          heightTier="40px"
          variant="primary"
          disabled={busy}
        >
          保存产品档案
        </Button>
      </div>
    </form>
  );
}
