import colorTokens from "./colorTokens.generated.json" with { type: "json" };

import type { TextStyle } from "react-native";
import metrics from "./uiMetrics.generated.json" with { type: "json" };

export const settingsGeometry = colorTokens.settingsGeometry;
/** Existing phone geometry retains its source; settings consume current Figma values. */
export const radii = {
  none: 0,
  control: 8,
  menu: 12,
  panel: 32,
  card: 16,
  composer: 32,
} as const;
export const spacing = {
  page: 16,
  section: 24,
  content: 12,
  controls: 8,
} as const;
export const typography = Object.fromEntries(
  Object.entries(metrics.typography).map(([role, style]) => [
    role,
    { ...style, includeFontPadding: false },
  ]),
) as Record<keyof typeof metrics.typography, TextStyle>;
