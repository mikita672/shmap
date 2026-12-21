import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { View, ActivityIndicator, Animated, Keyboard } from "react-native";
import {
  Map,
  Camera,
  UserLocation,
  LocationManager,
  ViewAnnotation,
  type CameraRef,
  type LngLat,
  type MapRef,
  type TrackUserLocation,
} from "@maplibre/maplibre-react-native";
import type { NativeSyntheticEvent } from "react-native";
import "@/lib/maplibre-log-filter";
import { MapCredit } from "@/components/map/map-credit";
import { MapControls } from "@/components/map-controls";
import {
  MapSearchBar,
  type MapSearchBarProps,
} from "@/components/map-search-bar";
import {
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  PlaceDetailsSheet,
  type PlaceDetailsSheetProps,
} from "@/components/place-details-sheet";
import { useReverseGeocoding } from "@/hooks/useReverseGeocoding";
import { Ionicons } from "@/lib/icons";
import { getFlyDuration, waitForAnimation } from "@/lib/map-camera";
import { useMapStyle } from "@/hooks/useMapStyle";
import { enqueuePermissionRequest } from "@/lib/permission-queue";
import type { SearchPlace, PlaceDetails } from "@/lib/api/geocoding";

const DEFAULT_ZOOM = 15;
const FOLLOW_DELAY = 150;
const OVERLAY_DURATION = 200;
const LOGO_POSITION = { bottom: 8, left: 8 };
const LOGO_WIDTH = 88;
const CREDIT_POSITION = { bottom: 10, left: 8 + LOGO_WIDTH };

interface SelectedCoordinate {
  lat: number;
  lon: number;
}

export interface PlaceMapHandle {
  closePlace: () => void;
}

export interface PlaceMapProps {
  initialPlace?: PlaceDetails;
  leading?: MapSearchBarProps["leading"];
  renderActions?: PlaceDetailsSheetProps["renderActions"];
  renderPrimaryAction?: PlaceDetailsSheetProps["renderPrimaryAction"];
  sheetOpensExpanded?: boolean;
  topControl?: ReactNode;
  overlayHeight?: number;
  onMapPress?: () => boolean;
  onPlaceOpen?: () => void;
  ref?: Ref<PlaceMapHandle>;
  children?: ReactNode;
  testID?: string;
}

export function PlaceMap({
  initialPlace,
  leading,
  renderActions,
  renderPrimaryAction,
  sheetOpensExpanded,
  topControl,
  overlayHeight = 0,
  onMapPress,
  testID,
  onPlaceOpen,
  ref,
  children,
}: PlaceMapProps = {}) {
  const [locationPermission, setLocationPermission] = useState<boolean | null>(
    null,
  );
  const [trackUserLocation, setTrackUserLocation] = useState<
    TrackUserLocation | undefined
  >(initialPlace ? undefined : "default");
  const cameraRef = useRef<CameraRef>(null);
  const mapRef = useRef<MapRef>(null);
  const moveToUserAbortRef = useRef<AbortController>(null);
  const mapStyle = useMapStyle();
  const [mapLoaded, setMapLoaded] = useState(false);
  const [creditDismissed, setCreditDismissed] = useState(false);
  const [bearing] = useState(() => new Animated.Value(0));
  const [mapCenter, setMapCenter] = useState<{ lat: number; lon: number }>();

  const [selectedCoord, setSelectedCoord] = useState<SelectedCoordinate | null>(
    initialPlace
      ? { lat: initialPlace.latitude, lon: initialPlace.longitude }
      : null,
  );
  const [sheetVisible, setSheetVisible] = useState(Boolean(initialPlace));

  const [searchPlaceOverride, setSearchPlaceOverride] =
    useState<PlaceDetails | null>(initialPlace ?? null);

  const animatedBottomOffset = useSharedValue(0);
  const overlayOffset = useSharedValue(overlayHeight);
  const controlsOffset = useDerivedValue(() =>
    Math.max(animatedBottomOffset.get(), overlayOffset.get()),
  );

  useEffect(() => {
    overlayOffset.set(
      withTiming(overlayHeight, { duration: OVERLAY_DURATION }),
    );
  }, [overlayHeight, overlayOffset]);

  const [searchQuery, setSearchQuery] = useState("");

  const {
    place: reversePlace,
    isLoading: reverseLoading,
    isError: reverseError,
    refetch: reverseRefetch,
  } = useReverseGeocoding(searchPlaceOverride ? null : selectedCoord);

  const activePlace = searchPlaceOverride ?? reversePlace;
  const isLoading = reverseLoading && activePlace === null;

  const handleMapPress = useCallback(
    (event: NativeSyntheticEvent<{ lngLat: [number, number] }>) => {
      setCreditDismissed(true);
      if (onMapPress?.()) return;
      Keyboard.dismiss();
      moveToUserAbortRef.current?.abort();
      setTrackUserLocation(undefined);
      const [lon, lat] = event.nativeEvent.lngLat;

      setSelectedCoord({ lat, lon });
      setSearchPlaceOverride(null);
      setSheetVisible(true);
      onPlaceOpen?.();

      if (cameraRef.current) {
        cameraRef.current.easeTo({
          center: [lon, lat],
          duration: 400,
        });
      }
    },
    [onMapPress, onPlaceOpen],
  );

  const handlePlaceSelect = useCallback(
    async (place: SearchPlace) => {
      moveToUserAbortRef.current?.abort();
      setTrackUserLocation(undefined);

      const coord = { lat: place.latitude, lon: place.longitude };
      setSelectedCoord(coord);

      setSearchPlaceOverride(
        place.details ?? {
          id: place.id,
          name: place.name,
          displayName: place.displayName,
          category: "Place",
          latitude: place.latitude,
          longitude: place.longitude,
        },
      );
      setSheetVisible(true);
      onPlaceOpen?.();

      if (cameraRef.current && mapRef.current) {
        const currentZoom = await mapRef.current.getZoom();
        cameraRef.current.flyTo({
          center: [place.longitude, place.latitude],
          zoom: Math.max(currentZoom, 15),
          duration: 1200,
        });
      }
    },
    [onPlaceOpen],
  );

  const handleSheetClose = useCallback(() => {
    setSheetVisible(false);
    setSelectedCoord(null);
    setSearchPlaceOverride(null);
    setSearchQuery("");
  }, []);

  useImperativeHandle(ref, () => ({ closePlace: handleSheetClose }), [
    handleSheetClose,
  ]);

  const handleSheetRetry = useCallback(() => {
    reverseRefetch();
  }, [reverseRefetch]);

  const handleMyLocation = useCallback(async () => {
    handleSheetClose();
    moveToUserAbortRef.current?.abort();
    const controller = new AbortController();
    moveToUserAbortRef.current = controller;
    const { signal } = controller;

    const position = await LocationManager.getCurrentPosition();
    if (signal.aborted || !mapRef.current) return;

    if (!position) {
      setTrackUserLocation("default");
      return;
    }

    const user: LngLat = [position.coords.longitude, position.coords.latitude];
    const view = await mapRef.current.getViewState();
    if (signal.aborted || !cameraRef.current) return;

    const duration = getFlyDuration(view, user, DEFAULT_ZOOM);

    setTrackUserLocation(undefined);
    cameraRef.current.flyTo({ center: user, zoom: DEFAULT_ZOOM, duration });
    await waitForAnimation(duration + FOLLOW_DELAY, signal);

    if (signal.aborted) return;
    setTrackUserLocation("default");
  }, [handleSheetClose]);

  useEffect(() => {
    let cancelled = false;

    enqueuePermissionRequest(() => LocationManager.requestPermissions())
      .then(async (granted) => {
        if (granted) {
          await LocationManager.getCurrentPosition();
        }
        if (!cancelled) {
          setLocationPermission(granted);
          if (granted) {
            LocationManager.start();
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLocationPermission(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (locationPermission === null) {
    return (
      <View className="flex-1 justify-center items-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <View testID={testID} className="flex-1">
      <Map
        ref={mapRef}
        testID="map-view"
        mapStyle={mapStyle}
        style={{ flex: 1 }}
        compass={!locationPermission}
        attribution={false}
        logoPosition={LOGO_POSITION}
        onPress={handleMapPress}
        onDidFinishLoadingMap={() => setMapLoaded(true)}
        onRegionWillChange={(event) => {
          if (event.nativeEvent.userInteraction) {
            setCreditDismissed(true);
            moveToUserAbortRef.current?.abort();
          }
        }}
        onRegionIsChanging={(event) => {
          bearing.setValue(event.nativeEvent.bearing);
        }}
        onRegionDidChange={(event) => {
          bearing.setValue(event.nativeEvent.bearing);
          setMapCenter({
            lat: event.nativeEvent.center[1],
            lon: event.nativeEvent.center[0],
          });
        }}
      >
        {(locationPermission || initialPlace) && (
          <Camera
            ref={cameraRef}
            trackUserLocation={trackUserLocation}
            onTrackUserLocationChange={(event) => {
              setTrackUserLocation(
                (event.nativeEvent
                  .trackUserLocation as TrackUserLocation | null) ?? undefined,
              );
            }}
            initialViewState={
              initialPlace
                ? {
                    center: [initialPlace.longitude, initialPlace.latitude],
                    zoom: DEFAULT_ZOOM,
                  }
                : { zoom: DEFAULT_ZOOM }
            }
          />
        )}
        {locationPermission && <UserLocation animated accuracy />}

        {children}

        {selectedCoord && (
          <ViewAnnotation
            id="selected-place"
            lngLat={[selectedCoord.lon, selectedCoord.lat]}
            anchor="bottom"
          >
            <View className="items-center">
              <Ionicons
                name="location-sharp"
                size={36}
                className="text-map-selected-pin"
              />
            </View>
          </ViewAnnotation>
        )}
      </Map>

      <MapCredit
        ready={mapLoaded}
        dismissed={creditDismissed}
        style={CREDIT_POSITION}
      />

      <MapSearchBar
        mapCenter={mapCenter}
        onPlaceSelect={handlePlaceSelect}
        onClear={handleSheetClose}
        query={searchQuery}
        onQueryChange={setSearchQuery}
        leading={leading}
      />

      {(locationPermission || topControl) && (
        <MapControls
          cameraRef={cameraRef}
          mapRef={mapRef}
          bearing={bearing}
          animatedBottomOffset={controlsOffset}
          onMyLocation={handleMyLocation}
          onCompass={() => moveToUserAbortRef.current?.abort()}
          locationEnabled={locationPermission}
          topControl={topControl}
        />
      )}

      <PlaceDetailsSheet
        visible={sheetVisible}
        place={activePlace}
        isLoading={isLoading}
        isError={reverseError}
        onClose={handleSheetClose}
        onRetry={handleSheetRetry}
        renderActions={renderActions}
        renderPrimaryAction={renderPrimaryAction}
        opensExpanded={sheetOpensExpanded}
        animatedBottomOffset={animatedBottomOffset}
      />
    </View>
  );
}
