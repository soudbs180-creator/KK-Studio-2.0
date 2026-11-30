import { useState } from "react";
import { Image, Pressable, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { mobilePath } from "../application/mobileRoutes.ts";
import { skillTemplates } from "../core/skillTemplates.ts";
import { Content, Header, Label, Screen } from "../ui/primitives.tsx";
import { radii, spacing } from "../ui/geometry.ts";
import { useTheme } from "../ui/theme.tsx";

const covers = {
  animation: require("../../assets/pen/skill-cover-city.png"),
  "brand-film": require("../../assets/pen/skill-cover-camera.png"),
  "product-ad": require("../../assets/pen/skill-cover-product.png"),
  "video-prompt": require("../../assets/pen/skill-cover-city.png"),
};
const catalogWidth = 1480;

export function SkillTemplateCatalog() {
  const { width } = useWindowDimensions();
  const t = useTheme();
  const [measured, setMeasured] = useState<{
    viewport: number;
    width: number;
  }>();
  const columns = width > 1200 ? 2 : width >= 900 ? 3 : width >= 640 ? 2 : 1;
  const available =
    measured?.viewport === width
      ? measured.width
      : Math.min(width, catalogWidth) - spacing.page * 2;
  const tileWidth = Math.floor(
    (available - (columns - 1) * spacing.content) / columns,
  );
  return (
    <Screen>
      <Header title="本地技能模板" back />
      <Content maxWidth={catalogWidth}>
        <Label muted>从本地模板创建可编辑的技能。</Label>
        <View
          testID="skill-template-grid"
          onLayout={(event) =>
            setMeasured({
              viewport: width,
              width: event.nativeEvent.layout.width,
            })
          }
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: spacing.content,
          }}
        >
          {skillTemplates.map((template) => (
            <Pressable
              key={template.id}
              testID="skill-template-card"
              accessibilityRole="button"
              accessibilityLabel={`使用模板 ${template.name}`}
              onPress={() =>
                router.push({
                  pathname: mobilePath("library-new"),
                  params: { template: template.id },
                })
              }
              style={({ pressed }) => ({
                width: tileWidth,
                overflow: "hidden",
                borderRadius: radii.card,
                backgroundColor: pressed ? t.selected : t.surface,
              })}
            >
              <Image
                source={covers[template.id]}
                accessible={false}
                resizeMode="cover"
                style={{ width: "100%", height: (tileWidth * 196) / 548 }}
              />
              <View style={{ padding: spacing.page, gap: spacing.controls }}>
                <Label title selectable={false}>
                  {template.name}
                </Label>
                <Label muted selectable={false}>
                  {template.description}
                </Label>
              </View>
            </Pressable>
          ))}
        </View>
      </Content>
    </Screen>
  );
}
