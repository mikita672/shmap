import { View } from "react-native";
import { LevelRow } from "@/components/profile/level-row";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { Text } from "@/components/ui/text";
import type { AchievementSeriesView } from "@/lib/achievements";
import { MaterialIcons } from "@/lib/icons";

export interface AchievementPopupProps {
  series: AchievementSeriesView | null;
  visible: boolean;
  onClose: () => void;
}

export function AchievementPopup({
  series,
  visible,
  onClose,
}: AchievementPopupProps) {
  return (
    <Popup visible={visible} onClose={onClose}>
      {series && (
        <View className="items-center px-6 pt-8 pb-6">
          <View className="h-14 w-14 items-center justify-center rounded-full bg-action">
            <MaterialIcons
              name={series.icon}
              size={24}
              className="text-action-foreground"
            />
          </View>

          <View className="w-full items-center gap-2 pt-4 pb-2">
            <Text className="text-card-title text-[22px] leading-7 text-center">
              {series.name}
            </Text>
            <Text className="text-card-muted text-sm leading-5 text-center">
              {series.description}
            </Text>
          </View>

          <View className="w-full pb-4">
            {series.levels.map((level) => (
              <LevelRow key={level.code} level={level} />
            ))}
          </View>

          <Button
            variant="secondary"
            size="xl"
            className="w-full"
            onPress={onClose}
          >
            <Text>Close</Text>
          </Button>
        </View>
      )}
    </Popup>
  );
}
