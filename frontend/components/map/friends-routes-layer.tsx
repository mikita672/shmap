import { useMemo } from "react";
import type { NativeSyntheticEvent } from "react-native";
import {
  GeoJSONSource,
  Layer,
  type FilterSpecification,
  type LineLayerSpecification,
  type PressEventWithFeatures,
} from "@maplibre/maplibre-react-native";
import { useTheme } from "@/hooks/useTheme";
import { buildFriendsRoutes } from "@/lib/friends-routes-geojson";
import { FRIENDS_ROUTE_COLORS } from "@/lib/theme-colors";
import type { FeedRouteResponse } from "@/lib/types/api";

const LINE_WIDTH = 5;
const CASING_WIDTH = 9;
const SELECTED_WIDTH = 7;
const SELECTED_CASING_WIDTH = 11;
const DASH: number[] = [1.6, 1.6];
const LINE_LAYOUT: LineLayerSpecification["layout"] = {
  "line-cap": "round",
  "line-join": "round",
};
const SOLID: FilterSpecification = ["==", ["get", "dashed"], false];
const DASHED: FilterSpecification = ["==", ["get", "dashed"], true];

export interface FriendsRoutesLayerProps {
  routes: FeedRouteResponse[];
  selectedRouteId: number | null;
  onPressRoute: (routeId: number) => void;
}

export function FriendsRoutesLayer({
  routes,
  selectedRouteId,
  onPressRoute,
}: FriendsRoutesLayerProps) {
  const { isDark } = useTheme();
  const data = useMemo(() => buildFriendsRoutes(routes), [routes]);
  const drawOrder = useMemo(
    () =>
      new Map(
        data.features.map((feature, index) => [feature.properties.id, index]),
      ),
    [data],
  );
  const colors = FRIENDS_ROUTE_COLORS[isDark ? "dark" : "light"];
  const selected: FilterSpecification = [
    "==",
    ["get", "id"],
    selectedRouteId ?? -1,
  ];

  const handlePress = (event: NativeSyntheticEvent<PressEventWithFeatures>) => {
    event.stopPropagation();
    let topId: number | null = null;
    let topOrder = -1;
    for (const feature of event.nativeEvent.features) {
      const id = feature.properties?.id;
      const order = drawOrder.get(id);
      if (order !== undefined && order > topOrder) {
        topId = id;
        topOrder = order;
      }
    }
    if (topId !== null) onPressRoute(topId);
  };

  return (
    <GeoJSONSource id="friends-routes" data={data} onPress={handlePress}>
      <Layer
        id="friends-routes-casing"
        type="line"
        filter={SOLID}
        layout={LINE_LAYOUT}
        paint={{
          "line-color": colors.casing,
          "line-width": CASING_WIDTH,
          "line-opacity": 0.55,
        }}
      />
      <Layer
        id="friends-routes-line"
        type="line"
        filter={SOLID}
        layout={LINE_LAYOUT}
        paint={{ "line-color": colors.line, "line-width": LINE_WIDTH }}
      />
      <Layer
        id="friends-routes-dashed"
        type="line"
        filter={DASHED}
        layout={LINE_LAYOUT}
        paint={{
          "line-color": colors.line,
          "line-width": LINE_WIDTH,
          "line-dasharray": DASH,
        }}
      />
      <Layer
        id="friends-routes-selected-casing"
        type="line"
        filter={selected}
        layout={LINE_LAYOUT}
        paint={{
          "line-color": colors.casing,
          "line-width": SELECTED_CASING_WIDTH,
          "line-opacity": 0.55,
        }}
      />
      <Layer
        id="friends-routes-selected"
        type="line"
        filter={selected}
        layout={LINE_LAYOUT}
        paint={{ "line-color": colors.selected, "line-width": SELECTED_WIDTH }}
      />
    </GeoJSONSource>
  );
}
