import { View } from "react-native";
import { MapAppRow } from "@/components/routes/map-app-row";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { Text } from "@/components/ui/text";
import { MaterialIcons } from "@/lib/icons";
import { canTakeRoute, type MapApp } from "@/lib/map-apps";
import { formatStopCount } from "@/lib/route-format";
import type { RouteResponse } from "@/lib/types/api";

export interface OpenInMapsPopupProps {
  route: RouteResponse;
  apps: MapApp[];
  visible: boolean;
  onSelect: (app: MapApp) => void;
  onClose: () => void;
}

export function OpenInMapsPopup({
  route,
  apps,
  visible,
  onSelect,
  onClose,
}: OpenInMapsPopupProps) {
  return (
    <Popup
      testID="open-in-maps-popup"
      visible={visible}
      onClose={onClose}
      className="px-5 pb-5 pt-6"
    >
      <View className="items-center gap-1">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-action">
          <MaterialIcons
            name="directions"
            size={28}
            className="text-action-foreground"
          />
        </View>
        <Text className="text-center text-xl leading-7 tracking-[0.5px] text-card-title">
          Open in maps
        </Text>
      </View>

      <View className="gap-2 py-4">
        {apps.map((app) => {
          const isAvailable = canTakeRoute(app, route);
          return (
            <MapAppRow
              key={app}
              testID={`map-app-${app}`}
              app={app}
              meta={
                isAvailable
                  ? `Whole route · ${formatStopCount(route.stops.length)}`
                  : "Unavailable in walking mode"
              }
              disabled={!isAvailable}
              onPress={() => onSelect(app)}
            />
          );
        })}
      </View>

      <Button
        variant="secondary"
        size="xl"
        className="w-full"
        testID="open-in-maps-close"
        onPress={onClose}
      >
        <Text>Close</Text>
      </Button>
    </Popup>
  );
}
