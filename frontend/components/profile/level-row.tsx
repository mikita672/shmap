import { View } from "react-native";
import { Text } from "@/components/ui/text";
import type { AchievementLevelView } from "@/lib/achievements";
import { MaterialIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";

const CHIP_CLASS: Record<AchievementLevelView["state"], string> = {
  earned: "bg-level-chip",
  "in-progress": "border-2 border-level-chip",
  locked: "border-2 border-level-chip/40",
};

export interface LevelRowProps {
  level: AchievementLevelView;
}

export function LevelRow({ level }: LevelRowProps) {
  const earned = level.state === "earned";
  const locked = level.state === "locked";
  const titleColor = locked ? "text-card-muted" : "text-card-title";

  return (
    <View
      accessible
      accessibilityLabel={`${level.title}, ${level.subtitle.replace(" / ", " of ")}`}
      className="h-16 flex-row items-center gap-4"
    >
      <View
        className={cn(
          "h-10 w-10 items-center justify-center rounded-full",
          CHIP_CLASS[level.state],
        )}
      >
        <Text
          className={cn(
            "text-base font-medium leading-6 tracking-[0.5px]",
            earned ? "text-level-chip-foreground" : titleColor,
          )}
        >
          {level.level}
        </Text>
      </View>

      <View className="flex-1">
        <Text
          className={cn("text-base leading-6 tracking-[0.5px]", titleColor)}
        >
          {level.title}
        </Text>
        <Text className="text-sm leading-5 tracking-[0.5px] text-card-muted">
          {level.subtitle}
        </Text>
      </View>

      {earned && (
        <MaterialIcons name="check" size={24} className="text-card-title" />
      )}
    </View>
  );
}
