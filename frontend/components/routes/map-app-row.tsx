import { Pressable, View } from "react-native";
import { Text } from "@/components/ui/text";
import { MaterialIcons, type MaterialIconName } from "@/lib/icons";
import { MAP_APP_NAMES, type MapApp } from "@/lib/map-apps";
import { cn } from "@/lib/utils";

const ICONS: Record<MapApp, MaterialIconName> = {
  google: "location-on",
  apple: "navigation",
};

export interface MapAppRowProps {
  app: MapApp;
  meta: string;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
}

export function MapAppRow({
  app,
  meta,
  disabled = false,
  onPress,
  testID,
}: MapAppRowProps) {
  const name = MAP_APP_NAMES[app];

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${meta}`}
      accessibilityState={{ disabled }}
      className="min-h-16 flex-row items-center gap-3 rounded-[32px] bg-route py-2 pl-2 pr-4 active:opacity-80"
    >
      <View
        className={cn(
          "h-12 w-12 items-center justify-center rounded-full bg-route-chip",
          disabled && "opacity-50",
        )}
      >
        <MaterialIcons
          name={ICONS[app]}
          size={24}
          className="text-route-icon"
        />
      </View>

      <View className="min-w-0 flex-1">
        <Text
          numberOfLines={1}
          className={cn(
            "text-base font-medium leading-6 text-route-foreground",
            disabled && "opacity-50",
          )}
        >
          {name}
        </Text>
        <Text className="text-sm leading-5 text-secondary">{meta}</Text>
      </View>
    </Pressable>
  );
}
