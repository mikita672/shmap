import { Pressable, View } from "react-native";
import { AchievementChip } from "@/components/profile/achievement-chip";
import { Text } from "@/components/ui/text";
import type { AchievementSeriesView } from "@/lib/achievements";
import { cn } from "@/lib/utils";

export interface AchievementColumnProps {
  series: AchievementSeriesView;
  onPress?: () => void;
  className?: string;
  testID?: string;
}

export function AchievementColumn({
  series,
  onPress,
  className,
  testID,
}: AchievementColumnProps) {
  const locked = series.state === "locked";

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${series.name}, ${series.caption.replace(" / ", " of ")}`}
      className={cn("flex-1 items-center gap-1 active:opacity-60", className)}
    >
      <AchievementChip icon={series.icon} locked={locked} />

      <View className="w-full items-center">
        <Text
          className={cn(
            "text-center text-xs leading-4",
            locked ? "text-secondary" : "text-action-foreground",
          )}
        >
          {series.name}
        </Text>
        <Text className="text-center text-[11px] leading-[14px] text-secondary">
          {series.caption}
        </Text>
      </View>

      {series.progress !== null && (
        <View className="h-[3px] w-12 overflow-hidden rounded-full bg-action-chip/30">
          <View
            className="h-full rounded-full bg-action-chip"
            style={{ width: `${series.progress * 100}%` }}
          />
        </View>
      )}
    </Pressable>
  );
}
