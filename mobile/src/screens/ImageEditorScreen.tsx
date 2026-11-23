import { ActivityIndicator, Image, Pressable, View } from "react-native";
import { useState } from "react";
import { PhoneHeader, PhoneLink } from "../ui/PhoneChrome.tsx";
import { Sheet } from "../ui/Sheet.tsx";
import { useLocalSearchParams } from "expo-router";
import type { MobileAsset } from "../core/mobileModel.ts";
import { useApplication } from "../application/AppProvider.tsx";
import { OriginalPreview } from "../ui/OriginalPreview.tsx";
import { useImageDerivativeEditor } from "../ui/useImageDerivativeEditor.ts";
import { radii } from "../ui/geometry.ts";
import {
  Action,
  Card,
  Content,
  Empty,
  Field,
  Header,
  Label,
  Row,
  Screen,
} from "../ui/primitives.tsx";
import { useTheme } from "../ui/theme.tsx";
export default function ImageEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    { state } = useApplication();
  const asset = state.snapshot?.assets.find((a) => a.id === id && !a.deleting);
  if (!asset || !asset.mime.startsWith("image/"))
    return (
      <Screen>
        <Header title="图片编辑" back />
        <Content>
          <Empty
            title="图片原件不可用"
            description="返回素材列表重新读取；现有项目和原件保留。"
          />
        </Content>
      </Screen>
    );
  return <ImageEditor key={`${state.accountId}:${asset.id}`} asset={asset} />;
}
function ImageEditor({ asset }: { asset: MobileAsset }) {
  const [tool, setTool] = useState<
    "裁剪" | "预览并另存为副本"
  >();
  const editor = useImageDerivativeEditor(asset),
    t = useTheme();
  const {
    size,
    error,
    loading,
    busy,
    rotation,
    width,
    cropping,
    crop,
    preview,
    source,
    previewError,
    saved,
    disabled,
    buildPreview,
    save,
  } = editor;
  return (
    <Screen keyboard>
      <PhoneHeader title="图片编辑" back />
      <Content>
        {loading && (
          <ActivityIndicator
            color={t.accent}
            accessibilityLabel="正在读取图片尺寸"
          />
        )}
        {error && <Label danger>{error}</Label>}
        {size && (
          <>
            <Card style={{ padding: 8, backgroundColor: t.phoneSurface }}>
              <OriginalPreview asset={asset} />
              <Label title>{asset.name}</Label>
              <Label small muted>
                原图 · {size.width} × {size.height}
              </Label>
            </Card>
            <Card style={{ padding: 0, gap: 0 }}>
              <PhoneLink
                title="裁剪"
                detail="本地处理 · 原图保留"
                onPress={() => setTool("裁剪")}
              />
            </Card>
          </>
        )}
      </Content>
      <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={saved ? "查看派生原件" : "预览并另存为副本"}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => {
            if (saved) {
              editor.openSaved();
              return;
            }
            setTool(preview ? "预览并另存为副本" : "裁剪");
          }}
          style={({ pressed }) => ({
            minHeight: 46,
            borderRadius: 24,
            backgroundColor: t.text,
            opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
            alignItems: "center",
            justifyContent: "center",
          })}
        >
          <Label
            selectable={false}
            style={{ color: t.background, fontWeight: "600" }}
          >
            {saved ? "查看派生原件" : "预览并另存为副本"}
          </Label>
        </Pressable>
      </View>
      <Sheet
        title={tool === "裁剪" ? "裁剪" : "预览并另存为副本"}
        open={tool === "裁剪" || tool === "预览并另存为副本"}
        onClose={() => setTool(undefined)}
      >
        {error && <Label danger>{error}</Label>}
        {size && tool === "裁剪" && (
          <Card quiet>
            <Label small muted>
              旋转角度
            </Label>
            <Row>
              {[0, 90, 180, 270].map((value) => (
                <Action
                  key={value}
                  label={`${value}°`}
                  compact
                  selected={rotation === value}
                  disabled={disabled}
                  onPress={() => editor.setRotation(value)}
                />
              ))}
            </Row>
            <Field
              label="输出宽度（像素，留空保持尺寸）"
              keyboardType="number-pad"
              value={width}
              editable={!disabled}
              onChangeText={editor.setWidth}
            />
            <Action
              label={cropping ? "关闭裁剪" : "启用裁剪"}
              selected={cropping}
              disabled={disabled}
              onPress={editor.toggleCrop}
            />
            {cropping && (
              <>
                <Label muted small>
                  使用原图坐标，从左上角开始；保留范围不能超出原图。
                </Label>
                {(
                  [
                    ["x", "左侧起点 X"],
                    ["y", "顶部起点 Y"],
                    ["width", "裁剪宽度"],
                    ["height", "裁剪高度"],
                  ] as const
                ).map(([key, label]) => (
                  <Field
                    key={key}
                    label={label}
                    keyboardType="number-pad"
                    value={crop[key]}
                    editable={!disabled}
                    onChangeText={(value) => editor.setCrop(key, value)}
                  />
                ))}
              </>
            )}
            <Action
              label="生成本地编辑预览"
              disabled={disabled}
              busy={busy === "preview"}
              onPress={() => void buildPreview()}
            />
            {busy === "preview" && (
              <Action label="取消本次预览" onPress={editor.cancelPreview} />
            )}
          </Card>
        )}
        {preview && source && (
          <Card>
            <Label title>
              派生预览 · {preview.width} × {preview.height}
            </Label>
            <Image
              accessibilityLabel="本地编辑派生预览"
              source={{ uri: source.uri }}
              resizeMode="contain"
              style={{
                width: "100%",
                aspectRatio: preview.width / preview.height,
                borderRadius: radii.card,
              }}
              onError={() => editor.reportPreviewError(source)}
            />
            <Label muted small>
              {preview.bytes.length} 字节 · 尚未保存时仅存在本次编辑内存。
            </Label>
          </Card>
        )}
        <Action
          primary
          label={saved ? "派生图片已保存" : "保存为独立派生图片"}
          busy={busy === "save"}
          disabled={
            !preview ||
            !source ||
            previewError ||
            Boolean(saved) ||
            Boolean(busy)
          }
          onPress={() => void save()}
        />
        {saved && (
          <Card>
            <Label>已保存独立原件，父原图保留。</Label>
            <Label muted small>
              SHA-256：{saved.sha256}
            </Label>
            <Action label="查看派生原件" onPress={editor.openSaved} />
          </Card>
        )}
        {busy === "save" && (
          <Label muted>
            正在保存到当前账号设备存储；写入开始后不可取消，失败时预览与原件保留。
          </Label>
        )}
      </Sheet>
      {editor.exitDialog}
    </Screen>
  );
}
