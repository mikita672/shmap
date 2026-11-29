import { View } from "react-native";
import { Text } from "@/components/ui/text";
import type { AchievementLevelView } from "@/lib/achievements";
import { MaterialIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";

export interface LevelRowProps {
  level: AchievementLevelView;
}

export function LevelRow({ level }: LevelRowProps) {
  const earned = level.state === "earned";
  const locked = level.state === "locked";

  return (
    <View
      accessible
      accessibilityLabel={`${level.title}, ${level.subtitle.replace(" / ", " of ")}`}
      className="h-16 flex-row items-center gap-4"
    >
      <View
        className={cn(
          "h-10 w-10 items-center justify-center rounded-full",
          earned ? "bg-level-chip" : "border-2 border-level-chip",
          locked && "opacity-40",
        )}
      >
        <Text
          className={cn(
            "text-base font-medium leading-6 tracking-[0.5px]",
            earned ? "text-level-chip-foreground" : "text-card-title",
          )}
        >
          {level.level}
        </Text>
      </View>

      <View className={cn("flex-1", locked && "opacity-60")}>
        <Text className="text-base leading-6 tracking-[0.5px] text-card-title">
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
