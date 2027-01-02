import { useTheme } from "@/hooks/useTheme";
import { TAB_COLORS } from "@/lib/theme-colors";

export type TabBarTone = keyof typeof TAB_COLORS.light;

/**
 * Tab bar colors as plain values. The tab bar paints with StyleSheet and
 * passes color strings to tabBarIcon, so it can't use NativeWind classNames.
 */
export function useTabColors(tone: TabBarTone = "default") {
  const { isDark } = useTheme();
  return TAB_COLORS[isDark ? "dark" : "light"][tone];
}
