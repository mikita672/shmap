import { Switch as RNSwitch } from "react-native";
import { useTheme } from "@/hooks/useTheme";
import { SWITCH_COLORS } from "@/lib/theme-colors";

export interface SwitchProps {
  value: boolean;
  onValueChange?: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
}

export function Switch({
  value,
  onValueChange,
  disabled,
  testID,
}: SwitchProps) {
  const { isDark } = useTheme();
  const colors = SWITCH_COLORS[isDark ? "dark" : "light"];

  return (
    <RNSwitch
      testID={testID}
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ false: colors.trackOff, true: colors.trackOn }}
      thumbColor={value ? colors.thumbOn : colors.thumbOff}
      ios_backgroundColor={colors.trackOff}
    />
  );
}
