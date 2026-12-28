import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { AchievementChip } from "@/components/profile/achievement-chip";
import { AchievementColumn } from "@/components/profile/achievement-column";
import { AchievementPopup } from "@/components/profile/achievement-popup";
import { Text } from "@/components/ui/text";
import { useEntering } from "@/hooks/useEntering";
import {
  ACHIEVEMENT_COUNT,
  type AchievementSeriesView,
  type AchievementsSummary,
} from "@/lib/achievements";
import { MaterialIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";

const CARD_LAYOUT = LinearTransition.duration(200);
const COLUMNS_ENTERING = FadeIn.duration(200);
const COMPACT_BELOW_WIDTH = 392;

export interface AchievementsCardProps {
  summary: AchievementsSummary;
  className?: string;
}

export function AchievementsCard({
  summary,
  className,
}: AchievementsCardProps) {
  const [expanded, setExpanded] = useState(false);
  const columnsEntering = useEntering(COLUMNS_ENTERING);
  const [selected, setSelected] = useState<AchievementSeriesView | null>(null);
  const [popupVisible, setPopupVisible] = useState(false);
  const { width } = useWindowDimensions();
  const compact = width < COMPACT_BELOW_WIDTH;

  const openSeries = (series: AchievementSeriesView) => {
    setSelected(series);
    setPopupVisible(true);
  };

  if (summary.series.length === 0) {
    return null;
  }

  return (
    <Animated.View
      layout={CARD_LAYOUT}
      className={cn("overflow-hidden rounded-[28px] bg-action", className)}
    >
      <Pressable
        testID="achievements-toggle"
        onPress={() => setExpanded((value) => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${summary.earnedCount} of ${ACHIEVEMENT_COUNT} achievements`}
        className="flex-row items-center justify-between gap-2 py-3.5 pr-4 active:opacity-60"
      >
        <View className="w-[120px] shrink items-center gap-0.5 px-1.5">
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            className="text-2xl leading-8 tracking-[0.5px] text-action-foreground"
          >
            {summary.earnedCount} / {ACHIEVEMENT_COUNT}
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            className="text-sm leading-5 tracking-[0.5px] text-secondary"
          >
            achievements
          </Text>
        </View>

        {!expanded && (
          <View className={cn("flex-row", compact ? "gap-1" : "gap-1.5")}>
            {summary.series.map((series) => (
              <AchievementChip
                key={series.series}
                icon={series.icon}
                locked={series.state === "locked"}
                className={compact ? "h-7 w-7" : undefined}
              />
            ))}
          </View>
        )}

        <MaterialIcons
          name={expanded ? "expand-less" : "expand-more"}
          size={24}
          className="text-secondary"
        />
      </Pressable>

      {expanded && (
        <Animated.View entering={columnsEntering}>
          <View className="mx-4 h-px bg-action-chip/40" />
          <View className="flex-row items-start justify-center px-4 pt-3 pb-3.5">
            {summary.series.map((series) => (
              <AchievementColumn
                key={series.series}
                testID={`achievement-${series.series.toLowerCase()}`}
                className="w-1/5 flex-none"
                series={series}
                onPress={() => openSeries(series)}
              />
            ))}
          </View>
        </Animated.View>
      )}

      <AchievementPopup
        series={selected}
        visible={popupVisible}
        onClose={() => setPopupVisible(false)}
      />
    </Animated.View>
  );
}
