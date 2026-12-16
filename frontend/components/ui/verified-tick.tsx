import { Pressable } from "react-native";
import { MaterialIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";

export interface VerifiedTickProps {
  size?: 16 | 24 | 32;
  onPress?: () => void;
  iconClassName?: string;
  className?: string;
  testID?: string;
}

export function VerifiedTick({
  size = 24,
  onPress,
  iconClassName = "text-action-foreground",
  className,
  testID,
}: VerifiedTickProps) {
  const icon = (
    <MaterialIcons
      name="verified"
      size={size}
      className={iconClassName}
      accessible={!onPress}
      accessibilityLabel="Verified account"
    />
  );

  if (!onPress) {
    return icon;
  }

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel="Verified account"
      className={cn("active:opacity-60", className)}
    >
      {icon}
    </Pressable>
  );
}
