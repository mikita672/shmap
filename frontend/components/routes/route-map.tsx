import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { Animated, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Reanimated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import { useFocusEffect } from "expo-router";
import {
  Camera,
  Map,
  UserLocation,
  type CameraRef,
  type InitialViewState,
  type LngLat,
  type MapRef,
} from "@maplibre/maplibre-react-native";
import { toast } from "sonner-native";
import "@/lib/maplibre-log-filter";
import { CompassButton } from "@/components/map/compass-button";
import { MyLocationButton } from "@/components/map/my-location-button";
import { CREDIT_HEIGHT, SHEET_GAP } from "@/components/routes/route-credit";
import { RouteLayers } from "@/components/routes/route-layers";
import { SuggestionLayers } from "@/components/routes/suggestion-layers";
import { useMapStyle } from "@/hooks/useMapStyle";
import { getUserPosition } from "@/lib/current-location";
import { flyToUser, getBounds } from "@/lib/map-camera";
import { peekRouteFocus, takeRouteFocus } from "@/lib/route-focus";
import type { RouteResponse, RouteSuggestionResponse } from "@/lib/types/api";

const STOP_ZOOM = 14;
const WORLD_ZOOM = 1;
const HEADER_SPACE = 88;
const SHEET_SHARE = 0.5;
const SUGGESTIONS_SHEET_SHARE = 0.6;
const FIT_MARGIN = 40;
const FOCUS_DURATION = 800;
const CONTROLS_GAP = 12;

export interface RouteMapProps {
  route: RouteResponse;
  sheetPosition: SharedValue<number>;
  selectedStopId?: number | null;
  onSelectStop?: (stopId: number) => void;
  suggestions?: RouteSuggestionResponse[];
  selectedSuggestionId?: number | null;
  onSelectSuggestion?: (suggestionId: number) => void;
  fitKey?: number;
  locationEnabled?: boolean;
}

export function RouteMap({
  route,
  sheetPosition,
  selectedStopId,
  onSelectStop,
  suggestions,
  selectedSuggestionId,
  onSelectSuggestion,
  fitKey = 0,
  locationEnabled = false,
}: RouteMapProps) {
  const insets = useSafeAreaInsets();
  const mapStyle = useMapStyle();
  const { height } = useWindowDimensions();
  const cameraRef = useRef<CameraRef>(null);
  const mapRef = useRef<MapRef>(null);
  const myLocationAbortRef = useRef<AbortController>(null);
  const [bearing] = useState(() => new Animated.Value(0));
  const controlsStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY:
          sheetPosition.value - SHEET_GAP - CREDIT_HEIGHT - CONTROLS_GAP,
      },
    ],
  }));
  const getVisiblePadding = () => ({
    top: Math.round(insets.top + HEADER_SPACE),
    bottom: Math.round(height - sheetPosition.get()),
  });
  const routeId = route.id;
  const [initialFocus] = useState(() => peekRouteFocus(routeId));
  const [initialViewState] = useState<InitialViewState>(() => {
    if (initialFocus) {
      return {
        center: initialFocus,
        zoom: STOP_ZOOM,
        padding: { bottom: height * SHEET_SHARE },
      };
    }
    const points = route.stops.map(({ place }): LngLat => [
      place.longitude,
      place.latitude,
    ]);
    const bounds = getBounds(points);
    if (!bounds) return { zoom: WORLD_ZOOM };
    if (points.length === 1) {
      return { center: points[0], zoom: STOP_ZOOM };
    }
    return {
      bounds,
      padding: {
        top: insets.top + HEADER_SPACE,
        bottom: height * SHEET_SHARE + FIT_MARGIN,
        left: FIT_MARGIN,
        right: FIT_MARGIN,
      },
    };
  });

  const selectedPlace = route.stops.find(
    (stop) => stop.id === selectedStopId,
  )?.place;
  const selectedLng = selectedPlace?.longitude;
  const selectedLat = selectedPlace?.latitude;

  useEffect(() => {
    if (selectedLng === undefined || selectedLat === undefined) return;
    myLocationAbortRef.current?.abort();
    cameraRef.current?.easeTo({
      center: [selectedLng, selectedLat],
      padding: { bottom: height * SHEET_SHARE },
      duration: FOCUS_DURATION,
    });
  }, [selectedLng, selectedLat, height]);

  const selectedSuggestion = suggestions?.find(
    ({ id }) => id === selectedSuggestionId,
  )?.place;
  const suggestionLng = selectedSuggestion?.longitude;
  const suggestionLat = selectedSuggestion?.latitude;

  useEffect(() => {
    if (suggestionLng === undefined || suggestionLat === undefined) return;
    myLocationAbortRef.current?.abort();
    cameraRef.current?.easeTo({
      center: [suggestionLng, suggestionLat],
      padding: { bottom: height * SHEET_SHARE },
      duration: FOCUS_DURATION,
    });
  }, [suggestionLng, suggestionLat, height]);

  const fitToSuggestions = useEffectEvent(() => {
    const points = [
      ...route.stops.map(({ place }) => place),
      ...(suggestions ?? []).map(({ place }) => place),
    ].map(({ longitude, latitude }): LngLat => [longitude, latitude]);
    const bounds = getBounds(points);
    if (!bounds) return;
    myLocationAbortRef.current?.abort();
    if (points.length === 1) {
      cameraRef.current?.easeTo({
        center: points[0],
        zoom: STOP_ZOOM,
        padding: { bottom: height * SUGGESTIONS_SHEET_SHARE },
        duration: FOCUS_DURATION,
      });
      return;
    }
    cameraRef.current?.fitBounds(bounds, {
      padding: {
        top: insets.top + HEADER_SPACE,
        bottom: height * SUGGESTIONS_SHEET_SHARE + FIT_MARGIN,
        left: FIT_MARGIN,
        right: FIT_MARGIN,
      },
      duration: FOCUS_DURATION,
    });
  });

  useEffect(() => {
    if (fitKey) fitToSuggestions();
  }, [fitKey]);

  useFocusEffect(
    useCallback(() => {
      const point = takeRouteFocus(routeId);
      if (!point || point === initialFocus) return;
      cameraRef.current?.flyTo({
        center: point,
        zoom: STOP_ZOOM,
        padding: { bottom: height * SHEET_SHARE },
        duration: FOCUS_DURATION,
      });
    }, [routeId, height, initialFocus]),
  );

  useFocusEffect(
    useCallback(() => () => myLocationAbortRef.current?.abort(), []),
  );

  const handleMyLocation = async () => {
    myLocationAbortRef.current?.abort();
    const controller = new AbortController();
    myLocationAbortRef.current = controller;
    const { signal } = controller;

    const position = await getUserPosition(signal);
    if (signal.aborted) return;
    if (!position) {
      toast.error(
        "Couldn't find your location. Check that location is turned on.",
      );
      return;
    }
    await flyToUser({
      mapRef,
      cameraRef,
      position,
      padding: getVisiblePadding(),
      signal,
    });
  };

  return (
    <View className="flex-1">
      <Map
        ref={mapRef}
        mapStyle={mapStyle}
        style={{ flex: 1 }}
        compass={false}
        attribution={false}
        onRegionWillChange={(event) => {
          if (event.nativeEvent.userInteraction) {
            myLocationAbortRef.current?.abort();
          }
        }}
        onRegionIsChanging={(event) => {
          bearing.setValue(event.nativeEvent.bearing);
        }}
        onRegionDidChange={(event) => {
          bearing.setValue(event.nativeEvent.bearing);
        }}
      >
        <Camera ref={cameraRef} initialViewState={initialViewState} />
        {suggestions && (
          <SuggestionLayers
            suggestions={suggestions}
            selectedSuggestionId={selectedSuggestionId}
            onPressSuggestion={onSelectSuggestion}
          />
        )}
        <RouteLayers
          route={route}
          selectedStopId={selectedStopId}
          onPressStop={onSelectStop}
        />
        {locationEnabled && <UserLocation animated accuracy />}
      </Map>
      <Reanimated.View
        className="absolute bottom-full right-4 gap-3"
        style={controlsStyle}
      >
        <CompassButton
          cameraRef={cameraRef}
          mapRef={mapRef}
          bearing={bearing}
          getPadding={getVisiblePadding}
          onPress={() => myLocationAbortRef.current?.abort()}
          testID="route-compass"
        />
        {locationEnabled && (
          <MyLocationButton
            onPress={handleMyLocation}
            testID="route-my-location"
          />
        )}
      </Reanimated.View>
    </View>
  );
}
