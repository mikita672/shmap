import { Pressable } from "react-native";
import { MaterialIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";

export interface VerifiedTickProps {
  size?: 16 | 24 | 32;
  onPress?: () => void;
  className?: string;
}

export function VerifiedTick({
  size = 24,
  onPress,
  className,
}: VerifiedTickProps) {
  const icon = (
    <MaterialIcons
      name="verified"
      size={size}
      className="text-verified"
      accessible={!onPress}
      accessibilityLabel="Verified account"
    />
  );

  if (!onPress) {
    return icon;
  }

  return (
    <Pressable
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
