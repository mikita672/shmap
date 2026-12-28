import { View } from "react-native";
import { MapAppRow } from "@/components/routes/map-app-row";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { Text } from "@/components/ui/text";
import { MaterialIcons, type MaterialIconName } from "@/lib/icons";
import { getUnavailableReason, MAP_APPS, type MapApp } from "@/lib/map-apps";
import { formatStopCount, formatStopPosition } from "@/lib/route-format";
import type { NextStop } from "@/lib/route-progress";
import type { RouteResponse } from "@/lib/types/api";

const APP_ICONS: Record<MapApp, MaterialIconName> = {
  google: "location-on",
  apple: "navigation",
  mapy: "map",
};

export interface OpenInMapsPopupProps {
  route: RouteResponse;
  apps: MapApp[];
  nextStop: NextStop | null;
  visible: boolean;
  locatingApp: MapApp | null;
  onSelect: (app: MapApp) => void;
  onStopByStop?: () => void;
  stopByStopDisabled?: boolean;
  onExport: () => void;
  onClose: () => void;
}

export function OpenInMapsPopup({
  route,
  apps,
  nextStop,
  visible,
  locatingApp,
  onSelect,
  onStopByStop,
  stopByStopDisabled = false,
  onExport,
  onClose,
}: OpenInMapsPopupProps) {
  const stopCount = formatStopCount(route.stops.length);
  const exportContent =
    route.path.status === "READY" ? "Stops and path" : "Stops only";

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
          const unavailableReason = getUnavailableReason(app, route);
          const isLocating = app === locatingApp;
          return (
            <MapAppRow
              key={app}
              testID={`map-app-${app}`}
              icon={APP_ICONS[app]}
              name={MAP_APPS[app].name}
              meta={
                isLocating
                  ? "Finding your location…"
                  : (unavailableReason ?? `Whole route · ${stopCount}`)
              }
              disabled={unavailableReason !== null}
              busy={isLocating}
              onPress={() => onSelect(app)}
            />
          );
        })}
        {onStopByStop && (
          <MapAppRow
            testID="map-app-stops"
            icon="format-list-numbered"
            name="Stop by stop"
            meta={
              nextStop
                ? `Next: ${formatStopPosition(nextStop.number, route.stops.length)}`
                : "Works with any map app"
            }
            disabled={stopByStopDisabled}
            onPress={onStopByStop}
          />
        )}
        <MapAppRow
          testID="map-app-gpx"
          icon="file-download"
          name="Export GPX"
          meta={`${exportContent} · ${stopCount}`}
          onPress={onExport}
        />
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
