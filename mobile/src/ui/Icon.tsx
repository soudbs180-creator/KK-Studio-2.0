import { SvgXml } from "react-native-svg";
import metrics from "./uiMetrics.generated.json" with { type: "json" };
import { useTheme } from "./theme.tsx";

export type IconName = keyof typeof metrics.icons;

export function Icon({
  name,
  size = 24,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const theme = useTheme();
  const stroke =
    metrics.iconStrokes[String(size) as keyof typeof metrics.iconStrokes] ??
    metrics.iconStrokes[24];
  return (
    <SvgXml
      xml={metrics.icons[name]}
      width={size}
      height={size}
      fill="none"
      stroke={color ?? theme.text}
      strokeWidth={(24 * stroke) / size}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
      pointerEvents="none"
    />
  );
}
