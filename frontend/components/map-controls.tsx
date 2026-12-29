import React from "react";
import type { Animated } from "react-native";
import type { CameraRef, MapRef } from "@maplibre/maplibre-react-native";
import Reanimated, {
  useAnimatedStyle,
  type DerivedValue,
} from "react-native-reanimated";
import { CompassButton } from "@/components/map/compass-button";
import { MyLocationButton } from "@/components/map/my-location-button";

interface MapControlsProps {
  cameraRef: React.RefObject<CameraRef | null>;
  mapRef: React.RefObject<MapRef | null>;
  bearing: Animated.Value;
  animatedBottomOffset?: DerivedValue<number>;
  onMyLocation: () => Promise<void>;
  onCompass: () => void;
  locationEnabled: boolean;
  topControl?: React.ReactNode;
}

export function MapControls({
  cameraRef,
  mapRef,
  bearing,
  animatedBottomOffset,
  onMyLocation,
  onCompass,
  locationEnabled,
  topControl,
}: MapControlsProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const bottomOffset = animatedBottomOffset?.value ?? 0;
    return {
      transform: [{ translateY: -bottomOffset }],
    };
  });

  return (
    <Reanimated.View
      className="absolute flex-col items-center gap-3 right-4"
      style={[{ bottom: 16 }, animatedStyle]}
    >
      {topControl}

      {locationEnabled && (
        <>
          <CompassButton
            cameraRef={cameraRef}
            mapRef={mapRef}
            bearing={bearing}
            onPress={onCompass}
            testID="map-compass"
          />

          <MyLocationButton onPress={onMyLocation} testID="map-my-location" />
        </>
      )}
    </Reanimated.View>
  );
}
