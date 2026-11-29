import { View } from "react-native";
import { MaterialIcons, type MaterialIconName } from "@/lib/icons";
import { cn } from "@/lib/utils";

export interface AchievementChipProps {
  icon: MaterialIconName;
  locked?: boolean;
  className?: string;
}

export function AchievementChip({
  icon,
  locked = false,
  className,
}: AchievementChipProps) {
  return (
    <View
      className={cn(
        "h-8 w-8 items-center justify-center rounded-full bg-action-chip",
        locked && "opacity-40",
        className,
      )}
    >
      <MaterialIcons
        name={icon}
        size={18}
        className="text-action-chip-foreground"
      />
    </View>
  );
}
